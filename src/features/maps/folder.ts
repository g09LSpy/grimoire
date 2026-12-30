// Maps from the linked map folder: which entry belongs to which map of a file, and what changes when the file does.
// Nothing here saves. The caller gets every new and changed entry at once, for one save.
import {revise} from '../../core/journal.ts'
import type {VaultRecord as Row} from '../../sync/vault.ts'
import type {SetMap} from './bundle.ts'
import {mapTold,tellers} from './city/plan.ts'
import {adopt,waitFor,waitsFor} from './hierarchy.ts'
import type {Chart} from './model.ts'
import {readSet} from './open-maps.ts'

export type Incoming={file:string,maps:(SetMap&{read:string})[],/** The maps that an earlier check brought in. */ known:string[]}
/** Keep the DM's own map, take the one from the file, or keep both. */
export type Answer='mine'|'new'|'both'

export async function digest(data:BufferSource){
  return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',data)),b=>b.toString(16).padStart(2,'0')).join('')
}
/** Tells two versions of a map apart. How the DM looks at it is no part of that, nor is what the vault adds: the campaign,
 * and for the first map of a file its place in the tree. */
function hash(title:string,chart:Chart,top:boolean){
  const {campaignId,floor,ghost,hideRoofs,schemaVersion,...rest}=chart,own:Record<string,unknown>=rest
  if(top)delete own.parent
  return digest(new TextEncoder().encode(JSON.stringify([title,Object.keys(own).filter(k=>own[k]!==undefined).sort().map(k=>[k,own[k]])])))
}
const chartIn=(row:Row)=>row.fields.chart as Chart
const wrote=(row:Row,top:boolean)=>hash(row.title,chartIn(row),top)
const changedByDM=async(row:Row)=>await wrote(row,row.mapSource!.top)!==row.mapSource!.wrote

export async function readMaps(file:File,known:string[]):Promise<Incoming>{
  const maps:Incoming['maps']=[]
  for(const m of await readSet(file))maps.push({...m,read:await hash(m.title,m.chart,m.chart.parent===undefined)})
  return {file:file.name,maps,known}
}

const look=({floor,ghost,hideRoofs}:Chart,next:Chart)=>({
  ...(ghost===undefined?{}:{ghost}),...(hideRoofs===undefined?{}:{hideRoofs}),
  ...(floor!==undefined&&(next.floors??[0]).includes(floor)?{floor}:{})
})
const leadsTo=({chart}:SetMap,ids:Set<string>)=>!!ids.size&&[...chart.shapes,...tellers(chart.city)].some(s=>s.link&&ids.has(s.link))

/** Gives up on the parents from the file where those, with what the DM moved by hand, would make a circle. */
function uncircle(records:Row[],changed:Map<string,Row>,before:Map<string,Row>){
  const parents=new Map(records.map(r=>[r.id,(r.fields.chart as Chart|undefined)?.parent]))
  for(const [id,row] of changed)parents.set(id,chartIn(row).parent)
  const circles=(id:string)=>{
    const seen=new Set<string>()
    for(let at=parents.get(id);at&&!seen.has(at);at=parents.get(at)){if(at===id)return true;seen.add(at)}
    return false
  }
  for(const [id,row] of changed)if(before.has(id)&&circles(id)){
    const {parent}=chartIn(before.get(id)!)
    parents.set(id,parent)
    changed.set(id,{...row,fields:{...row.fields,chart:{...chartIn(row),parent}}})
  }
}

/** Links between files of the folder: each one that waits leads to its map as soon as that is here. When more files have a map
 * with that id, the first file by name has it. */
async function joinFiles(records:Row[],plan:Update){
  const rows=[...records.map(r=>plan.changed.get(r.id)??r),...plan.added].filter(r=>r.kind==='Atlas'),spots=new Map<string,Row[]>()
  for(const r of rows)if(r.mapSource)spots.set(r.mapSource.id,[...spots.get(r.mapSource.id)??[],r])
  for(const list of spots.values())list.sort((a,b)=>a.mapSource!.file<b.mapSource!.file?-1:+(a.mapSource!.file>b.mapSource!.file))
  for(const row of rows){
    const chart=row.fields.chart as Chart|undefined
    const lead=(link?:string)=>spots.get(waitsFor(link)??'')?.find(r=>r.mapSource!.file!==row.mapSource?.file&&r.campaignId===row.campaignId)?.id??link
    if(!Array.isArray(chart?.shapes)||![...chart.shapes,...tellers(chart.city)].some(s=>lead(s?.link)!==s?.link))continue
    const town=chart.city&&{city:mapTold(chart.city,({link,entityId})=>({link:lead(link),entityId}))}
    const fields={...row.fields,chart:{...chart,...town,shapes:chart.shapes.map(s=>s?.link?{...s,link:lead(s.link)}:s)}}
    if(plan.changed.has(row.id)||plan.added.includes(row)){row.fields=fields;continue}
    // This is no edit by the DM, and it does not hide one.
    const mapSource=row.mapSource&&!await changedByDM(row)?{...row.mapSource,wrote:''}:row.mapSource
    plan.changed.set(row.id,{...row,revision:row.revision+1,fields,...mapSource&&{mapSource}})
  }
}

export type Update={/** Changed by the DM and in the file, without an answer. While there are any, nothing else is filled in. */ asks:Row[],
  changed:Map<string,Row>,added:Row[],titles:string[],/** Every map each file has brought in so far. */ known:Map<string,string[]>}

export async function planUpdate(records:Row[],files:Incoming[],campaignId:string|undefined,answers=new Map<string,Answer>()):Promise<Update>{
  const plan:Update={asks:[],changed:new Map(),added:[],titles:[],known:new Map()},before=new Map(records.map(r=>[r.id,r]))
  const steps=[]
  for(const {file,maps,known} of files){
    const rows=new Map<string,Row>(),past=new Set(known),index=new Map(maps.map(m=>[m.id,m]))
    // A copy that was made elsewhere can claim the same map. The first one is the linked one.
    for(const r of records)if(r.kind==='Atlas'&&r.mapSource?.file===file&&!rows.has(r.mapSource.id))rows.set(r.mapSource.id,r)
    // What the DM deleted stays away, with everything that is new below it.
    const gone=(m?:SetMap):boolean=>!!m&&!rows.has(m.id)&&(past.has(m.id)||gone(index.get(m.chart.parent!)))
    const here=maps.filter(m=>!gone(m)),fresh=new Set(here.filter(m=>!rows.has(m.id)).map(m=>m.id)),todo:{m:Incoming['maps'][0],row?:Row,edited:boolean}[]=[]
    for(const m of here){
      const row=rows.get(m.id),changed=row&&m.read!==row.mapSource!.read
      if(row&&!changed&&!leadsTo(m,fresh))continue
      const edited=!!row&&await changedByDM(row)
      if(edited&&!changed)continue
      if(edited&&!answers.has(row.id))plan.asks.push(row)
      todo.push({m,row,edited})
    }
    plan.known.set(file,[...new Set([...known,...maps.map(m=>m.id)])])
    steps.push({file,maps,rows,here,todo})
  }
  if(plan.asks.length)return plan

  for(const {file,maps,rows,here,todo} of steps){
    if(!todo.length)continue
    const ids=new Map(here.map(m=>[m.id,rows.get(m.id)?.id??crypto.randomUUID() as string]))
    const campaign=[...rows.values()][0]?.campaignId??campaignId
    const own=new Set(maps.map(m=>m.id))
    for(const {m} of todo)for(const {link} of [...m.chart.shapes,...tellers(m.chart.city)]){
      const wait=link&&!own.has(link)&&waitFor(link)
      if(wait)ids.set(link,wait)
    }
    const made=new Map(adopt(maps,campaign,ids).map(r=>[r.id,r]))
    for(const {m,row,edited} of todo){
      const next=made.get(ids.get(m.id)!)!,top=m.chart.parent===undefined,source={file,id:m.id,top,read:m.read,wrote:''}
      if(!row){plan.added.push({...next,campaignId:campaign,mapSource:source});plan.titles.push(m.title);continue}
      const answer=edited&&answers.get(row.id),now=chartIn(row),old=row.mapSource!
      if(answer==='mine'){plan.changed.set(row.id,{...row,revision:row.revision+1,mapSource:{...old,read:m.read}});continue}
      if(answer==='both'){
        const {history,mapSource,...mine}=structuredClone(row)
        plan.added.push({...mine,id:crypto.randomUUID(),title:row.title+' (mine)',revision:1,updatedAt:next.updatedAt})
      }
      // The first map of a file can stand below a map of the DM. The file knows nothing about that.
      const parent=top?old.top?now.parent:undefined:chartIn(next).parent??now.parent
      const chart={...chartIn(next),...look(now,chartIn(next)),campaignId:now.campaignId,parent}
      const patch={title:m.title,fields:{...row.fields,chart},mapSource:source}
      // Only what the DM worked on goes into the history. A whole city for every update would fill the vault.
      plan.changed.set(row.id,answer==='new'?revise(row,patch):{...row,...patch,revision:row.revision+1,updatedAt:next.updatedAt})
      plan.titles.push(m.title)
    }
  }
  uncircle([...records,...plan.added],plan.changed,before)
  await joinFiles(records,plan)
  for(const row of [...plan.changed.values(),...plan.added])
    if(row.mapSource&&!row.mapSource.wrote)row.mapSource.wrote=await wrote(row,row.mapSource.top)
  return plan
}

/** Deleting a map takes the links to it out of other maps. That is no change by the DM to those. */
export async function stillInStep(opened:Row[],changed:Row[]):Promise<Row[]>{
  const old=new Map(opened.map(r=>[r.id,r])),out:Row[]=[]
  for(const row of changed){
    const from=old.get(row.id)
    out.push(row.mapSource&&from?.mapSource&&!await changedByDM(from)?{...row,mapSource:{...row.mapSource,wrote:await wrote(row,row.mapSource.top)}}:row)
  }
  return out
}
