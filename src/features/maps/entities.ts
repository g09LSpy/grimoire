import {isPicture} from '../library/pictures.ts'
import {escape as e} from '../../core/journal.ts'
import type {VaultRecord as Row} from '../../sync/vault.ts'
import {category,type Item} from '../library/data.ts'
import type {Chart,Point,Shape} from './model.ts'

type API={
  chart:()=>Chart,chosen:()=>Shape[],edit:(fn:(s:Shape)=>Shape)=>void,
  add:(items:Shape[])=>void,center:()=>Point,show:(r:Row)=>void,message:(s:string)=>void
}
const footprints={Tiny:.5,Small:1,Medium:1,Large:2,Huge:3,Gargantuan:4}
const sizes=Object.keys(footprints) as (keyof typeof footprints)[]
function sizeOf(r:Row,override=''){
  const raw=override||String(r.fields.Size??r.fields.size??r.fields['Creature size']??r.body)
  return sizes.find(name=>new RegExp('\\b'+name+'\\b','i').test(raw))??'Medium'
}

type Foe={id:string,name:string,count:number,size?:string}
export const foesOf=(row:Row):Foe[]=>Array.isArray(row.fields.foes)?row.fields.foes.filter(f=>
  f&&typeof f.id==='string'&&typeof f.name==='string'&&Number.isSafeInteger(f.count)&&f.count>0):[]

// The encounter tracker keeps copies of its creatures. SRD ones, and homebrew deleted since, have no record of their own.
function trackerRoster(foes:Foe[],creatures:Row[],official:Item[]){
  const list:Row[]=[]
  for(const f of foes){
    if(list.length+f.count>500)throw Error('Use 1–500 creatures per drop.')
    const known=creatures.find(c=>c.id===f.id)
    const size=f.size??official.find(x=>x.id===f.id)?.size??'Medium'
    const row=known??{id:f.id,kind:'Monsters',title:f.name,body:'',fields:{size}} as unknown as Row
    for(let i=0;i<f.count;i++)list.push(row)
  }
  return list
}

// Structured encounters reference records by ID. Prep notes can also contain
// one exact creature title per line, optionally preceded by a quantity.
export function roster(row:Row,records:Row[],official:Item[]=[]){
  const creatures=records.filter(r=>['Monster','Monsters','NPCs','Characters'].includes(r.kind))
  const foes=foesOf(row)
  if(foes.length)return trackerRoster(foes,creatures,official)
  const source=row.fields.roster??row.fields.monsters??row.fields.Monsters??row.fields.members??row.body
  const lines=Array.isArray(source)?source:String(source).split(/[\n,;]/)
  const list:Row[]=[]
  for(const item of lines){
    const raw=typeof item==='object'&&item?item:{}
    const ref=String(raw.entityId??raw.monsterId??raw.id??raw.name??item).trim().replace(/^[-*]\s+/,'')
    const match=/^(\d+)\s*(?:[x×]\s*|\s+)(.+)$/i.exec(ref)
    const name=match?.[2]??ref
    const r=creatures.find(c=>c.id===name)??creatures.find(c=>c.title.toLowerCase()===name.toLowerCase())
    if(!r)continue
    const n=Number(raw.count??raw.quantity??match?.[1]??1)
    if(!Number.isSafeInteger(n)||n<1||list.length+n>500)throw Error('Use 1–500 creatures per drop.')
    for(let i=0;i<n;i++)list.push(r)
  }
  return list
}

export function tokens(rows:Row[],chart:Chart,center:Point,override=''):Shape[]{
  if(!rows.length)return []
  const existing=chart.shapes.filter(s=>s.kind==='token'&&(s.floor??0)===(chart.floor??0))
  const out:Shape[]=[]
  // Try the closest cell first. Large creatures occupy a complete square footprint.
  const cells:Point[]=[]
  for(let y=0;y<chart.rows;y++)for(let x=0;x<chart.cols;x++)cells.push([x,y])
  const [a,b]=center
  const dist=([x,y]:Point)=>(x+.5-a)**2+(y+.5-b)**2
  cells.sort((p,q)=>dist(p)-dist(q))
  for(const row of rows){
    const tokenSize=sizeOf(row,override),size=footprints[tokenSize],half=size/2
    const start=cells.find(([x,y])=>x+size<=chart.cols&&y+size<=chart.rows&&!existing.some(s=>{
      const [u,v]=s.points[0],margin=half+(s.size??1)*(s.detail??1)/2
      return Math.abs(x+half-u)<margin&&Math.abs(y+half-v)<margin
    }))
    if(!start)throw Error('No room for the whole encounter. Clear more cells or enlarge the map.')
    const s:Shape={kind:'token',id:crypto.randomUUID(),entityId:row.id,label:row.title,dm:true,
      size,tokenSize,points:[[start[0]+half,start[1]+half]],floor:chart.floor??0}
    out.push(s);existing.push(s)
  }
  return out
}

const button=(key:string,name:string)=>`<button type="button" data-entity="${key}">${name}</button>`
export function entities(root:HTMLElement,records:Row[],api:API):()=>void{
  const byId=new Map(records.map(r=>[r.id,r]))
  const catalogue=records.filter(r=>r.kind!=='Atlas'&&!isPicture(r)).sort((a,b)=>a.title.localeCompare(b.title))
  const one=()=>{const picked=api.chosen();return picked.length===1?picked[0]:undefined}
  let sort='name',reverse=false
  root.innerHTML=`<label>Find a record<input type="search" placeholder="Name or chapter"></label>
    <select aria-label="Campaign record"></select>
    <div class="atlas-pair">${button('link','Link mark')}${button('unlink','Unlink')}${button('pin','Place pin')}${button('open','Open record')}</div>
    <label>Token size<select aria-label="Token size"><option value="">From record</option>${sizes.map(s=>'<option>'+s+'</option>').join('')}</select></label>
    <div class="atlas-pair">${button('token','Drop token')}${button('roster','Encounter')}</div>
    <small>Encounter reads the encounter builder, a roster or one creature per line, e.g. 3 × Wolf. Drops start private. Missing sizes default to Medium.</small>
    <div data-card></div><div data-mark></div><div data-register></div>`
  const search=root.querySelector('input')!,[choices,size]=Array.from(root.querySelectorAll('select'))
  const card=root.querySelector<HTMLElement>('[data-card]')!,mark=root.querySelector<HTMLElement>('[data-mark]')!
  const register=root.querySelector<HTMLElement>('[data-register]')!
  function filter(id=choices.value){
    const q=search.value.toLowerCase().trim()
    const list=catalogue.filter(r=>(r.kind+' '+r.title).toLowerCase().includes(q))
    choices.innerHTML=list.map(r=>`<option value="${e(r.id)}">${e(r.kind)} · ${e(r.title)}</option>`).join('')
    if(list.some(r=>r.id===id))choices.value=id
  }
  function table(){
    const towns=api.chart().shapes.filter(s=>['region','city','castle','house','tavern','temple'].includes(s.kind)||s.population!==undefined)
    if(!towns.length){register.innerHTML='';return}
    const name=(s:Shape)=>s.label||s.kind
    towns.sort((a,b)=>(reverse?-1:1)*(sort==='population'?(a.population??-1)-(b.population??-1):
      sort==='faction'?(a.faction??'').localeCompare(b.faction??''):name(a).localeCompare(name(b))))
    register.innerHTML=`<details><summary>Places · ${towns.length}</summary><div style="overflow:auto;max-height:18rem">
      <table><thead><tr>${['name','population','faction'].map(key=>'<th>'+button(key,key+(sort===key?(reverse?' ↓':' ↑'):''))+'</th>').join('')}</tr></thead>
      <tbody>${towns.map(s=>`<tr><td>${e(name(s))}</td><td>${s.population??'–'}</td><td>${e(s.faction??'')}</td></tr>`).join('')}</tbody></table>
      </div></details>`
  }
  function refresh(){
    const s=one(),r=byId.get(s?.entityId??s?.pinId??'')
    if(r){
      search.value='';filter(r.id)
      const panel=root.closest('details')
      if(panel)panel.open=true
    }
    card.innerHTML=r?`<article><small>DM only · ${e(r.kind)}</small><strong>${e(r.title)}</strong>
      <p style="white-space:pre-wrap;overflow-wrap:anywhere">${e(r.body.slice(0,320))}</p>
      <small>${e(r.tags.join(' · '))}</small></article>`:s?.entityId?'<small>'+
      (s.entityId.startsWith('monsters/')?'SRD creature. Open it from Monsters.':'Linked record unavailable.')+'</small>':''
    mark.innerHTML=s?`<label>Public description<textarea data-field="description">${e(s.description??'')}</textarea></label>
      <label>DM notes<textarea data-field="note">${e(s.note??'')}</textarea></label>
      <label>First session<input data-field="sessionTag" value="${e(s.sessionTag??'')}"></label>
      ${['pin','token'].includes(s.kind)?button('reveal',!s.dm&&(s.revealed||s.kind==='token')?'Hide from view':'Reveal mark'):''}
      <details><summary>Region & settlement</summary>
      <label>Population<input type="number" min="0" max="1000000000000" step="1" data-field="population" value="${s.population??''}"></label>
      ${['ruler','faction','regionTags'].map(k=>`<label>${k==='regionTags'?'Tags':k}<input data-field="${k}" value="${e(s[k as keyof Shape]??'')}"></label>`).join('')}
      ${s.kind==='region'?'<label>Private encounter table · one outcome per line<textarea data-field="encounters">'+e(s.encounters??'')+'</textarea></label>'+button('rollZone','Roll encounter'):''}
      </details>`:'<small>Select one mark to edit its record, notes and region details.</small>'
    table()
  }
  search.oninput=()=>filter()
  mark.onchange=event=>{
    const field=event.target as HTMLInputElement
    const key=field.dataset.field
    if(!key||!one()||!field.reportValidity())return
    const value=field.value===''?undefined:key==='population'?Number(field.value):field.value
    const expanded=mark.querySelector('details')?.open
    api.edit(s=>({...s,[key]:value}))
    if(expanded)mark.querySelector('details')!.open=true
  }
  root.onclick=event=>{
    const op=(event.target as Element).closest<HTMLButtonElement>('[data-entity]')?.dataset.entity
    if(!op)return
    if(op==='rollZone'){
      const outcomes=(one()?.encounters??'').split(/\r?\n/).map(x=>x.trim()).filter(Boolean)
      if(!outcomes.length)return api.message('Add an encounter on each line first.')
      const roll=Math.floor(Math.random()*outcomes.length)
      return api.message('Encounter '+(roll+1)+' of '+outcomes.length+' · '+outcomes[roll])
    }
    const r=byId.get(choices.value)
    if(['name','population','faction'].includes(op)){
      reverse=op===sort?!reverse:false;sort=op;table();register.querySelector('details')!.open=true;return
    }
    if(['link','unlink','reveal'].includes(op)&&!one())return api.message('Choose one map mark first.')
    if(op==='unlink')return api.edit(s=>({...s,entityId:undefined,pinId:undefined}))
    if(op==='reveal')return api.edit(s=>{
      const reveal=!!s.dm||s.kind==='pin'&&!s.revealed
      return {...s,dm:!reveal,revealed:reveal}
    })
    if(!r)return api.message('Choose a campaign record first.')
    if(op==='link')return api.edit(s=>({...s,entityId:r.id}))
    if(op==='open')return api.show(r)
    if(op==='pin')return api.add([{kind:'pin',id:crypto.randomUUID(),points:[api.center()],label:r.title,entityId:r.id,dm:true}])
    if(op==='roster')void dropRoster(r)
    else place([r])
  }
  function place(rows:Row[]){
    try{api.add(tokens(rows,api.chart(),api.center(),size.value))}catch(error){api.message(String(error))}
  }
  // Older encounters hold no sizes, so SRD creatures are looked up first.
  async function dropRoster(r:Row){
    try{
      const known=foesOf(r).every(f=>f.size||!f.id.startsWith('monsters/'))
      const rows=roster(r,records,known?[]:await category('monsters'))
      if(!root.isConnected)return
      if(!rows.length)return api.message('No matching creatures. Check each record title in the roster.')
      place(rows)
    }catch(error){api.message(error instanceof Error?error.message:String(error))}
  }
  filter();refresh()
  return refresh
}
