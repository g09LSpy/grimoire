import {catalogue} from '../catalogue.ts'
import {bounds} from '../geometry.ts'
import {layers,type Point,type Shape} from '../model.ts'
import {familyOf} from '../pictures.ts'
import {isLocked,isStamp,unavailable,type Session} from './session.ts'

const props=layers.Props.split(' ')
const area=(s:Shape)=>{const [l,t,r,b]=bounds(s);return (r-l)*(b-t)}
// A stamp that only dresses the map. One that says something or leads somewhere is there to be clicked itself.
const plain=(s:Shape)=>s.points.length===1&&(isStamp(s.kind)||props.includes(s.kind))&&!s.dm&&s.destinationFloor===undefined&&
  s.population===undefined&&!(s.label||s.note||s.description||s.link||s.entityId||s.pinId||s.encounters||s.until)

const buildings='roof house tower temple shrine tavern castle windmill lighthouse ruin custom'.split(' ')
const engraved='cottage manor inn village chapel temple castle keep spire windmill lighthouse ruin pyramid farm hall mill smithy bakery guildhall citadel monastery mint barracks jail warehouse fortress dwelling'.split(' ')
const groups=['Buildings','Architecture','Districts','Illustrations']
// An own picture can be anything, and roofs are what they are mostly used for.
function isBuilding(s:Shape){
  if(s.kind!=='motif')return buildings.includes(s.kind)
  const art=s.art?familyOf(s.art):undefined
  const {category='',family=''}=art?{category:art.group,family:art.name}:catalogue.find(c=>c.id===s.asset)??{}
  return groups.includes(category)&&engraved.includes(family)
}

/** The id of the map that a plain click opens, with `hit` the mark under the pointer. A small stamp on a linked building, such
 *  as a barrel on the roof, does not stand in the way, unless it is selected. While the map has unsaved changes no other map can
 *  open, so then a click is for the stamp. */
export function linkAt(ed:Session,hit:string,p:Point){
  const {canvas,chart,children,selected}=ed,find=(id:string)=>chart.shapes.find(s=>s.id===id)
  const leads=(s?:Shape)=>!!s?.link&&children.some(m=>m.id===s.link)
  const mark=hit&&children.length?find(hit):undefined
  if(!mark||mark.destinationFloor!==undefined)return
  if(leads(mark))return mark.link
  if(ed.dirty||selected.has(hit)||!plain(mark))return
  const free=(s:Shape)=>!unavailable(ed,s)&&!isLocked(ed,s)
  const target=find(canvas.pick(p,s=>free(s)&&leads(s))||'')
  if(!target||!isBuilding(target))return
  // The canvas leaves out what cannot be read at this zoom, so ask the mark itself.
  const small=(s:Shape)=>area(s)<area(target)/2&&plain(find(s.id)??s)
  return canvas.pick(p,s=>free(s)&&!small(s))===target.id?target.link:undefined
}
