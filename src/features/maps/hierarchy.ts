import {mapTold,tellers} from './city/plan.ts'
import {entry,revise} from '../../core/journal.ts'
import type {VaultRecord as Row} from '../../sync/vault.ts'
import {chartOf,migrateChart,type Chart} from './model.ts'
import type {Checkpoint} from './timeline.ts'
import type {SetMap} from './bundle.ts'

// Resolve only charts involved in the operation. An unreadable unrelated map
// must not prevent a DM from repairing a different branch of the journal.
function tree(records:Row[]){
  const maps=records.filter(r=>r.kind==='Atlas')
  const index=new Map(maps.map(m=>[m.id,m]))
  if(index.size!==maps.length)throw Error('Ambiguous map IDs. Reload the journal.')
  const cache=new Map<string,Chart>()
  function get(id:string){
    const row=index.get(id)
    if(!row)throw Error('Map no longer available. Reload the journal.')
    if(!cache.has(id))cache.set(id,chartOf(row,maps))
    return cache.get(id)!
  }
  function lineage(id:string){
    const seen=new Set<string>()
    let cursor:string|undefined=id
    while(cursor){
      if(seen.has(cursor))throw Error('Circular map parent.')
      seen.add(cursor)
      cursor=get(cursor).parent
    }
    return seen
  }
  return {maps,get,index,lineage}
}

// The maps directly below each map, read from the records as they are.
function childrenOf(maps:Row[]){
  const children=new Map<string,string[]>()
  for(const row of maps){
    const ref=row.fields.chart as Chart|undefined
    const parent=ref===undefined?maps.find(m=>m!==row&&m.title===row.fields.parent)?.id:ref?.parent
    if(!parent)continue
    if(!children.has(parent))children.set(parent,[])
    children.get(parent)!.push(row.id)
  }
  return children
}

// The map and everything below it, each after its parent.
function branch({maps,get,lineage}:ReturnType<typeof tree>,id:string){
  get(id);lineage(id)
  const children=childrenOf(maps)
  const seen=new Set<string>(),queue=[id]
  for(const key of queue){
    if(seen.has(key))throw Error('Circular map branch.')
    get(key);seen.add(key)
    queue.push(...children.get(key)??[])
  }
  return queue
}

// A link to a map from another file of the map folder that is not here yet. It leads nowhere until that map comes in.
const waiting='folder:'
/** Such a link, for the id that the map has in its own file. A drawn town takes links of up to 200 characters. */
export const waitFor=(id:string)=>(waiting+id).length>200?undefined:waiting+id
export const waitsFor=(link?:string)=>link?.startsWith(waiting)?link.slice(waiting.length):undefined

/** A map with all maps below it, to go into one file. */
export function setOf(records:Row[],id:string):SetMap[]{
  const all=tree(records)
  return branch(all,id).map(key=>({id:key,title:all.index.get(key)!.title,chart:all.get(key)}))
}
/** New records for the maps of a file, with ids of their own and the links between them intact. `ids` as in `duplicateTree`. */
export function adopt(maps:SetMap[],campaignId?:string,ids?:Map<string,string>):Row[]{
  const rows=maps.map(({id,title,chart})=>({...entry('Atlas',title,'',{chart}),id}))
  return duplicateTree(rows,maps[0].id,campaignId,ids).map((row,i)=>i?row:{...row,title:maps[0].title})
}

/** `known` gives the record of each map, for maps that are brought up to date in place. Their marks then keep the ids they
 * have, and a map that is not in it is left out. */
export function duplicateTree(records:Row[],id:string,campaignId?:string,known?:Map<string,string>):Row[]{
  const all=tree(records),{get,index}=all
  const queue=branch(all,id),ids=known??new Map(queue.map(key=>[key,crypto.randomUUID() as string]))
  const target=campaignId||get(id).campaignId
  return queue.filter(key=>ids.has(key)).map(key=>{
    const source=index.get(key)!,chart=get(key)
    // Keep references stable between a cloned scene and its cloned checkpoints.
    const marks=new Map<string,string>(),groups=new Map<string,string>(),layers=new Map<string,string>()
    function fresh(table:Map<string,string>,old:string){
      if(known)return old
      if(!table.has(old))table.set(old,crypto.randomUUID())
      return table.get(old)!
    }
    function copy(scene:Chart):Chart{
      const party=new Set(scene.shapes.filter(s=>s.kind==='party').map(s=>s.id))
      const shapes=scene.shapes.filter(s=>!party.has(s.id)).map(s=>({
        ...s,id:fresh(marks,s.id),link:ids.get(s.link??''),pinId:undefined,
        entityId:ids.get(s.entityId??'')??(target===chart.campaignId?s.entityId:undefined),
        group:s.group?fresh(groups,s.group):undefined,layer:s.layer?fresh(layers,s.layer):undefined,
        site:s.site&&!party.has(s.site)?fresh(marks,s.site):undefined,
        dm:s.site&&party.has(s.site)?true:s.dm
      }))
      const town=scene.city&&{city:mapTold(scene.city,o=>({link:ids.get(o.link??''),entityId:ids.get(o.entityId??'')??(target===chart.campaignId?o.entityId:undefined)}))}
      const sheets=scene.sheets?.map(l=>({...l,id:fresh(layers,l.id)}))
      return migrateChart({...scene,...town,campaignId:target,parent:key===id?undefined:ids.get(chart.parent!),shapes,sheets})
    }
    const fields=structuredClone(source.fields)
    delete fields.parent
    delete fields.lines
    fields.chart=copy(chart)
    if(Array.isArray(fields.checkpoints))fields.checkpoints=fields.checkpoints.map((c:Checkpoint)=>({
      ...c,chart:copy(migrateChart(c.chart))
    }))
    const next=entry('Atlas',source.title+(key===id?' (copy)':''),source.body,fields)
    return {...next,id:ids.get(key)!,ownerId:source.ownerId,role:source.role,
      notes:structuredClone(source.notes),tags:structuredClone(source.tags),review:structuredClone(source.review)}
  })
}

/** The ids of a map and everything below it. Also works for maps that cannot be opened, so that those can be deleted. */
export function below(records:Row[],id:string):Set<string>{
  const children=childrenOf(records.filter(r=>r.kind==='Atlas')),found=new Set([id])
  for(const key of found)for(const child of children.get(key)??[])found.add(child)
  return found
}
/** The entries that change when these maps go: marks no longer lead to them, and the party no longer stands on them. */
export function unlinked(records:Row[],gone:Set<string>):Row[]{
  const lost=(id?:string)=>!!id&&gone.has(id),out:Row[]=[]
  const sources=new Map(records.filter(r=>gone.has(r.id)).map(r=>[r.id,r.mapSource]))
  for(const row of records){
    if(gone.has(row.id))continue
    if(row.kind==='Campaign'&&lost(row.fields.partyMap as string)){
      // The marker writes the title of its map there. What the DM wrote stays.
      const title=records.find(r=>r.id===row.fields.partyMap)?.title??'',at=String(row.fields.Location??'')
      const written=at===title||at.startsWith(title+' · ')
      out.push(revise(row,{fields:{...row.fields,...(written?{Location:''}:{}),partyMap:''}}))
    }
    const chart=row.kind==='Atlas'?row.fields.chart as Chart|undefined:undefined
    if(!Array.isArray(chart?.shapes)||!chart.shapes.some(s=>lost(s?.link)||lost(s?.entityId))&&!tellers(chart.city).some(o=>lost(o.link)||lost(o.entityId)))continue
    // Between two files of the map folder the link waits, for when the map comes back.
    const left=(link?:string)=>{
      if(!lost(link))return link
      const to=sources.get(link!)
      return row.mapSource&&to&&to.file!==row.mapSource.file?waitFor(to.id):undefined
    }
    const shapes=chart.shapes.map(s=>lost(s?.link)||lost(s?.entityId)?
      {...s,link:left(s.link),entityId:lost(s.entityId)?undefined:s.entityId}:s)
    const town=chart.city&&{city:mapTold(chart.city,({link,entityId})=>({link:left(link),entityId:lost(entityId)?undefined:entityId}))}
    out.push(revise(row,{fields:{...row.fields,chart:{...chart,...town,shapes}}}))
  }
  return out
}

export function reparent(records:Row[],id:string,parent:string):Row[]{
  const {get,lineage}=tree(records)
  const chart=get(id)
  lineage(id)
  if(parent){
    if(lineage(parent).has(id))throw Error('A map cannot be moved below itself.')
    const destination=get(parent)
    if(destination.campaignId&&chart.campaignId&&destination.campaignId!==chart.campaignId)
      throw Error('Duplicate this branch into the destination campaign first.')
  }
  if((chart.parent??'')===parent)return records
  return records.map(row=>{
    if(row.kind!=='Atlas')return row
    if(row.id===id){
      const moved=migrateChart({...chart,parent:parent||undefined})
      return revise(row,{fields:{...row.fields,chart:moved}})
    }
    if(row.id!==chart.parent)return row
    const old=get(row.id)
    if(!old.shapes.some(s=>s.link===id)&&!tellers(old.city).some(o=>o.link===id))return row
    const town=old.city&&{city:mapTold(old.city,o=>({link:o.link===id?undefined:o.link,entityId:o.entityId}))}
    const shapes=old.shapes.map(s=>s.link===id?{...s,link:undefined}:s)
    return revise(row,{fields:{...row.fields,chart:{...old,...town,shapes}}})
  })
}
