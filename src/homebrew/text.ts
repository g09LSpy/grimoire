import {abilityKeys,abilityNames,descriptors,type Ability,type Brew,type Damage,type Extra,type Field,type Named} from './schema.ts'
import {average} from './calc.ts'

// Shared pieces of the Markdown that both the SRD files and Grimoire 0.7.0 homebrew use.
export const lines=(text:string)=>text.replace(/\r\n?/g,'\n').split('\n')
export const tidy=(text:string)=>text.replace(/\n{3,}/g,'\n\n').trim()
export const join=(blocks:(string|undefined|false)[])=>blocks.filter(Boolean).join('\n\n')
export const and=(list:string[],last=' and ')=>list.length<3?list.join(last):list.slice(0,-1).join(', ')+last+list.at(-1)
export const thousands=(n:number)=>String(n).replace(/\B(?=(\d{3})+$)/g,',')
export const digits=(s:string)=>Number(s.replaceAll(',',''))
/** Splits at commas that are not inside brackets. */
export const commas=(s:string)=>s.split(/,\s*(?![^()]*\))/).map(x=>x.trim()).filter(Boolean)
export const capital=(s:string)=>s.charAt(0).toUpperCase()+s.slice(1)
export function ability(name:string):Ability|undefined{
  const s=name.trim().toLowerCase().replace(/\.$/,'')
  return abilityKeys.find(k=>k.toLowerCase()===s||abilityNames[k].toLowerCase()===s)
}
/** Reads "Strength, Dexterity, or Charisma". Undefined when any name is unknown. */
export function abilityList(text:string){
  const found=text.split(/,\s*(?:and |or )?| and | or /).filter(Boolean).map(ability)
  return found.length&&found.every(Boolean)?found as Ability[]:undefined
}
export const named=(list:Ability[]|undefined,last:string)=>{
  const names=(list??[]).map(k=>abilityNames[k]??k)
  return names.length>2?names.slice(0,-1).join(', ')+','+last+names.at(-1):names.join(last)
}

export const bullet=(label:string,text:string)=>'- **'+label+'** '+text
/** Reads "- **Label** text" and "- **Label:** text". */
export function readBullet(line:string){
  if(line.length>4000)return
  const m=/^[-*] \*\*([^*]+?):?\*\*:?\s+(.*\S)\s*$/.exec(line)
  return m?{label:m[1].trim(),text:m[2]}:undefined
}
/** Short details become bullets, longer ones get a heading, so that both can be read back. */
export const inlineExtra=(x:Extra)=>!/\n|^\s*$/.test(x.text)&&!/[*\n]/.test(x.label)
export const extraBullets=(list:Extra[]|undefined,mark='')=>(list??[]).filter(inlineExtra).map(x=>bullet(x.label+mark,x.text))
export const extraSections=(list:Extra[]|undefined,level='####')=>
  (list??[]).filter(x=>!inlineExtra(x)).map(x=>level+' '+x.label+'\n\n'+x.text)

const opening=/^(?:_\*\*(.+?)\*\*_|\*\*\*(.+?)\*\*\*|\*\*_(.+?)_\*\*)[ \t]*(.*)$/
/** Splits text into its introduction and the entries that start with a bold italic name. */
export function readNamed(text:string){
  const found:{name:string,text:string}[]=[],intro:string[]=[]
  let current:string[]=intro
  const close=()=>{if(found.length)found[found.length-1].text=tidy(current.join('\n'))}
  for(const line of lines(text)){
    const m=opening.exec(line)
    if(m){
      close()
      found.push({name:(m[1]??m[2]??m[3]).trim().replace(/\.$/,''),text:''})
      current=[m[4]]
    }else current.push(line)
  }
  close()
  return {intro:tidy(intro.join('\n')),found}
}
export const heading=(name:string)=>'_**'+name+(/[.!?]$/.test(name)?'':'.')+'**_'
export const writeNamed=(list:Named[]|undefined)=>(list??[]).map(x=>
  (heading(x.name+(x.level?' (Level '+x.level+')':''))+' '+x.text).trim())
export function readTraits(text:string){
  const {intro,found}=readNamed(text)
  const list=found.map(({name,text}):Named=>{
    const m=/^(.+) \(Level (\d{1,2})\)$/.exec(name)
    return m?{name:m[1],text,level:Number(m[2])}:{name,text}
  })
  return {intro,list}
}

export function writeDamage(d:Damage){
  const mean=d.average??average(d.dice)
  return (/^\d+$/.test(d.dice)||mean===undefined?d.dice:mean+' ('+d.dice+')')+(d.type?' '+d.type:'')+' damage'
}
export function readDamage(printed:string,dice:string|undefined,type:string):Damage{
  if(!dice)return {dice:printed,type}
  return {dice,type,...(average(dice)===Number(printed)?{}:{average:Number(printed)})}
}

// ---- Markdown tables
export const cells=(line:string)=>line.trim().replace(/^\|/,'').replace(/(?<!\\)\|$/,'').split(/(?<!\\)\|/).map(s=>s.trim())
export const isRow=(line:string)=>/^\s*\|.*\|\s*$/.test(line)
export const isRule=(line:string|undefined)=>/^\s*\|(?:\s*:?-+:?\s*\|)+\s*$/.test(line??'')
export function writeTable(head:string[],rows:string[][]){
  const flat=(s:string)=>s.replace(/\s*\n\s*/g,' ').trim()
  const row=(list:string[])=>'| '+list.map(flat).join(' | ')+' |'
  return [row(head),'|'+head.map(()=>'---|').join(''),...rows.map(row)].join('\n')
}

/** Splits at headings of one level. The first part has no heading. */
export function sections(text:string,level:number){
  const mark='#'.repeat(level)+' ',parts:{heading:string,text:string}[]=[{heading:'',text:''}]
  for(const line of lines(text)){
    if(line.startsWith(mark))parts.push({heading:line.slice(mark.length).trim(),text:''})
    else parts[parts.length-1].text+=line+'\n'
  }
  return parts.map(p=>({...p,text:tidy(p.text)}))
}
/** True when every word and number of the source is still present. Punctuation and layout may differ. */
export function keeps(source:string,...targets:string[]){
  const words=(s:string)=>s.toLowerCase().match(/[\p{L}\p{N}]+/gu)??[]
  const count=new Map<string,number>()
  for(const w of targets.flatMap(words))count.set(w,(count.get(w)??0)+1)
  const take=(w:string)=>{
    const n=count.get(w)??0
    if(n)count.set(w,n-1)
    return n>0
  }
  const list=words(source)
  for(let i=0;i<list.length;i++){
    if(take(list[i]))continue
    // The SRD conversion broke some words in two, such as "Na ture" or "In sight".
    if(i+1<list.length&&take(list[i]+list[i+1])){i++;continue}
    if(i&&take(list[i-1]+list[i])){count.set(list[i-1],(count.get(list[i-1])??0)+1);continue}
    return false
  }
  return true
}
/** Drops undefined, blank text, and empty lists and groups. */
export function prune<T>(value:T):T{
  if(Array.isArray(value))return value.map(x=>prune(x)) as T
  if(!value||typeof value!=='object')return value
  const kept=Object.entries(value).map(([k,v])=>[k,prune(v)] as const).filter(([,v])=>
    v!==undefined&&v!==null&&v!==''&&!(Array.isArray(v)&&!v.length)&&!(typeof v==='object'&&!Array.isArray(v)&&!Object.keys(v).length))
  return Object.fromEntries(kept) as T
}
const written=['text','area','dice','ref','select']
function fill(fields:readonly Field[],value:any,row:boolean){
  for(const f of fields){
    if(f.control==='list')value[f.key]?.forEach((x:unknown)=>fill(f.fields!,x,true))
    else if(f.control==='group'){if(value[f.key])fill(f.fields!,value[f.key],false)}
    else if(row&&f.required&&value[f.key]===undefined){
      if(written.includes(f.control))value[f.key]=''
      else if(f.control==='tags')value[f.key]=[]
    }
  }
}
/** Prunes an entry, then gives every row of a list its required words, blank if need be, so that readers can rely on them. */
export function clean<T extends Brew>(brew:T):T{
  const next=prune(brew)
  fill(descriptors[brew.type].fields,next,false)
  return next
}
