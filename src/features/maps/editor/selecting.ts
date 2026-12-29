import {worldPoints} from '../geometry.ts'
import {distanceLog} from '../journey.ts'
import {highlight,rawPoint} from './camera.ts'
import {special,type Drawn} from './drawing.ts'
import {edit,move,pick,visitFloor} from './edits.ts'
import {inspect} from './inspector.ts'
import {linkAt} from './links.ts'
import {navigate} from './save.ts'
import {isHidden,isLocked,unavailable,type Box,type Session} from './session.ts'

function editNodes(ed:Session,{q,moved,hit}:Drawn){
  const {selected}=ed,{dragNode}=ed.stroke
  if(dragNode>=0&&selected.size===1){
    ed.activeNode=dragNode
    if(!moved){highlight(ed);return}
    return edit(ed,s=>{
      const pts=worldPoints(s);pts[dragNode]=q
      return {...s,points:pts,size:1,angle:0}
    })
  }
  selected.clear();ed.activeNode=-1;if(hit)selected.add(hit);highlight(ed);inspect(ed)
}

function selectBox(ed:Session,{p,q}:Drawn){
  const {selected}=ed
  const box:Box=[Math.min(p[0],q[0]),Math.min(p[1],q[1]),Math.max(p[0],q[0]),Math.max(p[1],q[1])]
  for(const s of ed.culling.query(box,ed.zoom)){
    const [a,b]=s.points[0],inside=a>=box[0]&&a<=box[2]&&b>=box[1]&&b<=box[3]
    if(!inside||unavailable(ed,s)||isLocked(ed,s)||isHidden(ed,s)||['cutout','erase'].includes(s.kind))continue
    if(!s.group)selected.add(s.id);else if(!selected.has(s.id))pick(ed,s.id)
  }
}

function select(ed:Session,drawn:Drawn){
  const {selected}=ed,{p,q,hit,ev}=drawn
  const extend=ev.shiftKey||ed.el('multi').checked
  const mark=ed.chart.shapes.find(s=>s.id===hit)
  // Snapping can hide a drag or make one of a tremble, so the way over the screen decides.
  const dragged=ed.stroke.far,moved=drawn.moved&&dragged
  if(!extend&&!dragged){
    if(mark?.destinationFloor!==undefined)return visitFloor(ed,mark.destinationFloor)
    // A stamp that is already selected stays so. Shift, a right click and a drag also reach a stamp on a linked building.
    const link=linkAt(ed,hit,rawPoint(ed,ev.clientX,ev.clientY))
    if(link)return navigate(ed,link)
  }
  if(!extend&&!selected.has(hit))selected.clear()
  if(hit){
    pick(ed,hit,extend&&selected.has(hit)&&!dragged)
    if(moved)return move(ed,q[0]-p[0],q[1]-p[1])
  }else if(moved)selectBox(ed,drawn)
  highlight(ed);inspect(ed)
}

const travelFactor=({el}:Session)=>+el('Terrain').value*+el('Mount').value*+el('Weather').value
export const travel=(ed:Session)=>({pace:+ed.el('pace').value,factor:travelFactor(ed)})
export function estimate(ed:Session){
  const {chart,el}=ed
  if(!['pace','Terrain','Mount','Weather'].every(k=>+el(k).value>0))return ed.message('Use positive speeds and multipliers.')
  const {pace,factor}=travel(ed),{distance,hours,area,days}=distanceLog(ed.measured,chart,pace,factor)
  const text=Number.isFinite(hours)&&hours>=0?[
    distance.toFixed(2)+' '+chart.unit,(hours*60).toFixed(1)+' min ('+hours.toFixed(2)+' h)',
    days.toFixed(2)+' days',area.toFixed(2)+' '+chart.unit+'²'
  ].join(' · '):'Enter positive speeds.'
  el('estimate').textContent=text;ed.message(text)
}
function measure(ed:Session,{p,q,trace}:Drawn){
  ed.measured=trace.length>2&&!ed.el('snap').checked?trace:[p,q];estimate(ed)
}

// What each tool does when the pointer is released. Others add one mark.
export const finishers={...special,nodes:editNodes,select,ruler:measure}
