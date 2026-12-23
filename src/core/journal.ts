import type {VaultRecord} from '../sync/vault.ts'

export function entry(kind:string,title:string,body='',fields:Record<string,unknown>={}):VaultRecord {
  return {id:crypto.randomUUID(),kind,title,body,fields,notes:[],review:[],tags:[],ownerId:'dm',role:'dm',updatedAt:new Date().toISOString(),revision:1}
}
export function revise(row:VaultRecord,patch:Partial<VaultRecord>):VaultRecord{
  const {history=[],...last}=row
  // Named map scenes only ever grow, and each holds a whole map. Versions do not repeat those the new one still has.
  const scenes=last.fields.checkpoints,kept=patch.fields?patch.fields.checkpoints:scenes
  const prior={...last}
  if(Array.isArray(scenes)&&Array.isArray(kept)&&scenes.every(s=>kept.includes(s))){
    const {checkpoints:_,...fields}=last.fields
    prior.fields=fields
  }
  return {...last,...patch,id:row.id,updatedAt:new Date().toISOString(),revision:row.revision+1,history:[prior,...history].slice(0,12)}
}

export function splitNotes(raw:string){
  const sections:VaultRecord[]=[]
  let current:VaultRecord|undefined
  const types:Record<string,string>={npc:'NPCs',person:'NPCs',location:'Places',place:'Places',session:'Sessions',quest:'Quests',arc:'Arcs',scene:'Scenes'}
  for(const line of raw.replaceAll('\r\n','\n').split('\n')){
    const m=/^\s*(#{1,6}\s+)?(session|person|npc|location|place|quest|arc|scene)\s*(?::|[-–—]|(?=\d))\s*(.+)$/i.exec(line)
    const heading=/^#{1,6}\s+(.+)$/.exec(line)
    if(m||heading){
      const kind=m?types[m[2].toLowerCase()]:'Notes'
      const name=m?(kind==='Sessions'&&/^\d/.test(m[3])?'Session ':'')+m[3]:heading![1]
      current=entry(kind,name.trim()); sections.push(current)
    }else if(line.trim()||current){
      if(!current){current=entry('Notes','Campaign notes');sections.push(current)}
      current.body+=line+'\n'
    }
  }
  return sections.map(r=>({...r,body:r.body.trim()}))
}

type Indexed={text:string,parts:unknown[]}
const indexed=new WeakMap<VaultRecord,Indexed>()
const hidden=(key:string,v:unknown)=>key==='lines'||key==='image'||key==='face'&&typeof v==='object'?undefined:v
// Records are replaced when they change, so their text is made once. The parts catch a row that was edited in place.
function searchText(r:VaultRecord){
  const parts=[r.title,r.kind,r.body,r.fields,r.tags,r.tags.length,r.notes,r.notes.length]
  const known=indexed.get(r)
  if(known&&known.parts.every((part,i)=>part===parts[i]))return known.text
  const text=[r.title,r.kind,r.body,...r.tags,...r.notes.map(n=>n.text),JSON.stringify(r.fields,hidden)].join(' ').toLowerCase()
  indexed.set(r,{text,parts})
  return text
}
export function buildIndex(rows:VaultRecord[]){
  const text=rows.map(searchText)
  return (query:string,limit=60)=>{
    const words=query.toLowerCase().trim().split(/\s+/)
    const hits:VaultRecord[]=[]
    for(let i=0;i<rows.length&&hits.length<limit;i++)if(words.every(w=>text[i].includes(w))) hits.push(rows[i])
    return hits
  }
}
export const display=(s:unknown):string=>typeof s==='object'&&s!==null?JSON.stringify(s):String(s??'')
export const escape=(s:unknown)=>display(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;').replaceAll("'","&#39;")
// Only generate a fixed set of tags. Never accept embedded HTML or external URLs.
function inline(text:string){
  return escape(text).replace(/^#{1,6} (.*)$/gm,'<h4>$1</h4>').replace(/^&gt; (.*)$/gm,'<blockquote>$1</blockquote>')
    .replace(/^[-*] \[([ xX])\] /gm,(_,c)=>c===' '?'☐ ':'☑ ').replace(/^[-*] /gm,'• ').replace(/\*\*([^*\n]+)\*\*/g,'<strong>$1</strong>').replace(/\*([^*\n]+)\*/g,'<em>$1</em>').replace(/(^|[^\w])_([^_\n]+)_(?!\w)/gm,'$1<em>$2</em>').replace(/`([^`\n]+)`/g,'<code>$1</code>')
    .replace(/\[\[([^\[\]<>\n]+)\]\]/g,'<button type="button" data-link="$1">$1</button>')
}

export function markdown(text:string){
  if(!text.includes('|'))return inline(text)
  const lines=text.split(/\r?\n/),out:string[]=[]
  for(let i=0;i<lines.length;i++){
    if(/^\s*\|.*\|\s*$/.test(lines[i])&&/^\s*\|(?:\s*:?-+:?\s*\|)+\s*$/.test(lines[i+1]||'')){
      const row=(s:string,t:string)=>'<tr>'+s.trim().slice(1,-1).split('|').map(v=>'<'+t+'>'+inline(v.trim())+'</'+t+'>').join('')+'</tr>'
      let table='<div class="scroll-table"><table><thead>'+row(lines[i++],'th')+'</thead><tbody>'
      while(i+1<lines.length&&/^\s*\|.*\|\s*$/.test(lines[i+1]))table+=row(lines[++i],'td')
      out.push(table+'</tbody></table></div>')
    }else out.push(inline(lines[i]))
  }
  return out.join('\n')
}
