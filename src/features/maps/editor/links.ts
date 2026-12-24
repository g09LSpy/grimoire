import {bounds} from '../geometry.ts'
import {layers,type Point,type Shape} from '../model.ts'
import {isLocked,isStamp,unavailable,type Session} from './session.ts'

const props=layers.Props.split(' ')
const area=(s:Shape)=>{const [l,t,r,b]=bounds(s);return (r-l)*(b-t)}
// A stamp that only dresses the map. One that says something or leads somewhere is there to be clicked itself.
const plain=(s:Shape)=>s.points.length===1&&(isStamp(s.kind)||props.includes(s.kind))&&!s.dm&&s.destinationFloor===undefined&&
  s.population===undefined&&!(s.label||s.note||s.description||s.link||s.entityId||s.pinId||s.encounters||s.until)

/** The mark at this place that opens another map. Small stamps on top of it, such as a barrel on a roof, do not stand in the
 *  way. While the map has unsaved changes no other map can open, so then a click is for the stamp. */
export function linkAt(ed:Session,p:Point){
  const {canvas,chart,children}=ed,free=(s:Shape)=>!unavailable(ed,s)&&!isLocked(ed,s)
  const leads=(s:Shape)=>!!s.link&&children.some(m=>m.id===s.link)
  if(!children.length)return
  const id=canvas.pick(p,s=>free(s)&&leads(s)),target=id&&chart.shapes.find(s=>s.id===id)
  if(!target)return
  // The canvas leaves out what cannot be read at this zoom, so ask the mark itself.
  const small=(s:Shape)=>!ed.dirty&&area(s)<area(target)/2&&plain(chart.shapes.find(m=>m.id===s.id)??s)
  return canvas.pick(p,s=>free(s)&&!small(s))===id?target:undefined
}
