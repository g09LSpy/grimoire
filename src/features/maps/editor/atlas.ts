import {entry} from '../../../core/journal.ts'
import type {VaultRecord as Row} from '../../../sync/vault.ts'
import {tellers} from '../city/plan.ts'
import {blank,chartOf,checkParents,levels,type Chart} from '../model.ts'

// What the vault holds when the editor opens. Nothing here changes afterwards.
export type Atlas={records:Row[],maps:Row[],index:Map<string,Row>,charts:Map<string,Chart>,row:Row,chart:Chart,readable:boolean}

// Reading a map checks every mark in it. A map that has not changed since is not read again, so going from one map of a large
// set to the next stays quick. The editor never changes a chart, it makes a new one.
const read=new WeakMap<object,Chart>()
function chartFor(m:Row,maps:Row[]){
  const source=m.fields.chart
  if(!source||typeof source!=='object')return chartOf(m,maps)
  // Its place in the tree depends on the other maps, so that is always looked at.
  const known=read.get(source),chart=known??chartOf(m,maps)
  if(known)checkParents(m.id,known,maps)
  else read.set(source,chart)
  return chart
}

export function openAtlas(records:Row[],id:string):Atlas{
  const maps=records.filter(r=>r.kind==='Atlas')
  const index=new Map(maps.map(r=>[r.id,r]))
  const row=index.get(id)??maps[0]??entry('Atlas','New world')
  const charts=new Map<string,Chart>()
  for(const m of maps){
    try{charts.set(m.id,chartFor(m,maps))}catch{/* Keep unreadable originals accessible in the journal. */}
  }
  return {records,maps,index,charts,row,chart:charts.get(row.id)??blank(),readable:!index.has(row.id)||charts.has(row.id)}
}

// The map and its ancestors, outermost first. Tolerates a damaged parent loop.
export function lineage({index,charts}:Atlas,r:Row){
  const seen=new Set<Row>()
  let next:Row|undefined=r
  while(next&&!seen.has(next)){seen.add(next);next=index.get(charts.get(next.id)?.parent??'')}
  return [...seen].reverse()
}
/** The way back up, outermost first. The first map of a file has no parent, so a larger map with a place that leads to it stands
 *  above it here. That is only for finding the way: nothing about it is saved. */
export function wayUp(atlas:Atlas,r:Row){
  const {maps,charts}=atlas,path=lineage(atlas,r),size=(m:Row)=>levels.indexOf(charts.get(m.id)?.level??'')
  for(;;){
    const [top]=path
    const above=maps.filter(m=>{
      const c=charts.get(m.id)
      return c&&!path.includes(m)&&size(m)<size(top)&&[...c.shapes,...tellers(c.city)].some(s=>s.link===top.id)
    }).sort((a,b)=>size(b)-size(a))[0]
    if(!above)return path
    path.unshift(...lineage(atlas,above).filter(m=>!path.includes(m)))
  }
}
export const childMaps=({maps,charts,row}:Atlas)=>maps.filter(m=>charts.get(m.id)?.parent===row.id)
