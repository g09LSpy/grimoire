import {entry} from '../../../core/journal.ts'
import type {VaultRecord as Row} from '../../../sync/vault.ts'
import {blank,chartOf,type Chart} from '../model.ts'

// What the vault holds when the editor opens. Nothing here changes afterwards.
export type Atlas={records:Row[],maps:Row[],index:Map<string,Row>,charts:Map<string,Chart>,row:Row,chart:Chart,readable:boolean}

export function openAtlas(records:Row[],id:string):Atlas{
  const maps=records.filter(r=>r.kind==='Atlas')
  const index=new Map(maps.map(r=>[r.id,r]))
  const row=index.get(id)??maps[0]??entry('Atlas','New world')
  const charts=new Map<string,Chart>()
  for(const m of maps){
    try{charts.set(m.id,chartOf(m,maps))}catch{/* Keep unreadable originals accessible in the journal. */}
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
export const childMaps=({maps,charts,row}:Atlas)=>maps.filter(m=>charts.get(m.id)?.parent===row.id)
