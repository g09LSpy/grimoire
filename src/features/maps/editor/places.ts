// Every place with a name on every map, the way to it, and what is wrong with the links and stamps of all maps.
import type {VaultRecord as Row} from '../../../sync/vault.ts'
import {houseBox,tellers} from '../city/plan.ts'
import {waitsFor} from '../hierarchy.ts'
import type {Chart,Point,Shape} from '../model.ts'
import {sourceOf} from '../pictures.ts'
import type {Atlas} from './atlas.ts'

export type Place={map:Row,/** The mark, house, landmark or name on that map. */ id:string,name:string}
/** Lettering is left out where a mark or a house has the same name. */
export function placesOf({maps,charts}:Pick<Atlas,'maps'|'charts'>):Place[]{
  return maps.flatMap(map=>{
    const {shapes=[],city}=charts.get(map.id)??{},seen=new Set<string>()
    const add=(id:string,name?:string)=>name?(seen.add(name),[{map,id,name}]):[]
    return [...shapes.flatMap(s=>add(s.id,s.label)),...[...city?.houses??[],...city?.stamps??[]].flatMap(o=>add(o.id,o.name)),
      ...city?.names.flatMap(n=>seen.has(n.t)?[]:add(n.id,n.t))??[]]
  })
}

/** What the camera needs to show a place: the mark itself, or a frame with some room around a house or a name. */
export function frameOf({shapes,city,cols,rows}:Chart,id:string):Shape|undefined{
  const mark=shapes.find(s=>s.id===id)
  if(mark||!city)return mark
  const house=city.houses.find(h=>h.id===id),stamp=city.stamps.find(s=>s.id===id),name=city.names.find(n=>n.id===id)
  const frame=([l,t,r,b]:number[],room:number):Shape=>({id,kind:'room',points:[[l-room,t-room],[r+room,b+room]] as Point[]})
  if(house){const b=houseBox(house);return frame(b,2*Math.max(b[2]-b[0],b[3]-b[1]))}
  if(stamp)return frame([stamp.x,stamp.y,stamp.x,stamp.y],2*stamp.w)
  if(name){
    const xs=name.p.map(p=>p[0]),ys=name.p.map(p=>p[1])
    return frame([Math.min(...xs),Math.min(...ys),Math.max(...xs),Math.max(...ys)],Math.max(cols,rows)/12)
  }
}

// The place to show when its map opens.
let arriving:{map:string,id:string}|undefined
export function headFor(map:string,id:string){arriving={map,id}}
export function arrival(map:string){
  const to=arriving
  arriving=undefined
  return to?.map===map?to.id:undefined
}

export type Fault={map:Row,/** Where on the map, when there is one place to go to. */ id?:string,text:string}
/** Links that lead nowhere, and stamps that this version or this map has no picture for. A missing picture is told once for each map. */
export function faultsOf({maps,charts,index}:Pick<Atlas,'maps'|'charts'|'index'>):Fault[]{
  return maps.flatMap(map=>{
    const chart=charts.get(map.id),out:Fault[]=[]
    if(!chart)return [{map,text:'This map cannot be read. It is kept as it was.'}]
    const {shapes,city}=chart,floors=chart.floors??[0],lost=new Map<string,string>()
    for(const o of [...shapes,...tellers(city)] as Shape[]){
      const who='“'+(o.label||(o as {name?:string}).name||o.kind||'House')+'”'
      if(o.link&&!index.has(o.link))out.push({map,id:o.id,text:who+(waitsFor(o.link)?' waits for a map that is not in the map folder: '+waitsFor(o.link):' leads to a map that is gone')})
      if(o.destinationFloor!==undefined&&!floors.includes(o.destinationFloor))out.push({map,id:o.id,text:who+' leads to floor '+o.destinationFloor+', which is not there'})
    }
    for(const o of [...shapes,...city?.stamps??[]] as Shape[])for(const picture of [o.art,o.skin])
      if(picture&&!lost.has(picture)&&!sourceOf(picture))lost.set(picture,o.id)
    for(const [picture,id] of lost)out.push({map,id,text:'No picture for the stamp '+picture})
    return out
  })
}
