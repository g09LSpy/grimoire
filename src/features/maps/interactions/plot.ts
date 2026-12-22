import {smoothPath} from '../geometry.ts'
import type {Desk} from './context.ts'
import {angleSnap} from './transform.ts'

const lines=['road','street','river','border','rampart','region','corridor','wall','land','biome']
const polygons=['region','land','biome']

export function clearDraft(desk:Desk){desk.draft='';desk.knots=[];desk.path.replaceChildren()}

// The "Click nodes" switch, next to the path smoothing field.
export function installPlotSwitch(desk:Desk){
  const {plot,field,c}=desk,label=document.createElement('label')
  plot.id='plotPath';plot.type='checkbox'
  label.append(plot,'Click nodes')
  label.title='Click each vertex · Enter or double-click to finish · Backspace to remove a vertex'
  field('curves').closest('label')!.after(label)
  plot.onchange=()=>{clearDraft(desk);c.stage.focus({preventScroll:true})}
}

function vertex({c,knots}:Desk,ev:PointerEvent){
  const p=c.point(ev)
  return ev.ctrlKey&&knots.length?angleSnap(knots.at(-1)!,p):p
}
export const plotting=({c,plot}:Desk)=>plot.checked&&lines.includes(c.tool.value)
export function addVertex(desk:Desk,ev:PointerEvent){
  const {c,knots}=desk
  desk.draft=c.tool.value;desk.source=c.chart()
  const p=vertex(desk,ev),last=knots.at(-1)
  if(!last||Math.hypot(last[0]-p[0],last[1]-p[1])>desk.px())knots.push(p)
  c.message(knots.length+' nodes · Enter or double-click to finish · Ctrl snaps angles · Esc cancels')
  desk.queue()
}

export function finishDraft(desk:Desk){
  const {c,draft,knots}=desk,area=polygons.includes(draft)
  if(knots.length<(area?3:2))return c.message(area?'Place at least three vertices.':'Place at least two vertices.')
  clearDraft(desk)
  c.addPath(knots,draft)
}

export function drawDraft(desk:Desk){
  const {draft,field,hover,knots,path}=desk
  if(!knots.length)return
  const pts=hover&&!desk.drag&&!desk.holdSpace?[...knots,vertex(desk,hover)]:knots
  const area=polygons.includes(draft),u=desk.px()
  const d=field('curves').checked?smoothPath(pts,area):'M'+pts.join('L')+(area?'Z':'')
  const dots=knots.map(([x,y])=>'M'+x+' '+y+'h'+u*.01).join('')
  path.innerHTML=`<path d="${d}" stroke="#422b1f" stroke-width="${4*u}" fill="${area?'#f7d67a':'none'}" fill-opacity=".26"/>
      <path d="${d}" fill="none" stroke="#ffe0a2" stroke-width="${2*u}" stroke-dasharray="${5*u} ${3*u}"/>
      <path d="${dots}" stroke="#1b6172" stroke-width="${9*u}" stroke-linecap="round"/>
      <path d="${dots}" stroke="#fff4d6" stroke-width="${5*u}" stroke-linecap="round"/>`
}
