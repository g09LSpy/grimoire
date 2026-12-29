import type {Point} from '../model.ts'
import {illustration} from './artwork.ts'
import {suppress,type Desk} from './context.ts'
import {brand} from '../pictures.ts'
import {openMenu} from './menu.ts'
import {addVertex,clearDraft,finishDraft,plotting} from './plot.ts'
import {frameFor,transformed} from './transform.ts'

const fixed=['light','wall','window','door']

export function resetDrag(desk:Desk){
  desk.transform.removeAttribute('transform')
  desk.transform.querySelector('[data-ghost]')?.remove()
  desk.drag=undefined
}
export function drawHandles({frame,transform,px}:Desk){
  transform.replaceChildren()
  if(!frame)return
  const {cx,cy,rx,ry}=frame,u=px(),r=6*u,y=cy-ry-23*u
  transform.innerHTML=`<path d="M${cx-rx} ${cy-ry}h${rx*2}v${ry*2}h${-rx*2}ZM${cx} ${cy-ry}V${y}"
        stroke="#18505f" stroke-width="${u*1.5}" stroke-dasharray="${u*4} ${u*3}" fill="none"/>
      <g fill="#ffe4a3" stroke="#34261a" stroke-width="${u*1.5}" pointer-events="all">
        <circle data-transform="rotate" cx="${cx}" cy="${y}" r="${r}" cursor="grab"><title>Rotate · Shift snaps to 15°</title></circle>
        <rect data-transform="scale" x="${cx+rx-r}" y="${cy+ry-r}" width="${2*r}" height="${2*r}"
          cursor="nwse-resize"><title>Resize selection</title></rect>
      </g>`
}
// Follow a change of tool, selection or chart.
export function refresh(desk:Desk){
  const {c}=desk,kind=c.tool.value
  resetDrag(desk);desk.queue()
  if(desk.draft&&(desk.draft!==kind||desk.source!==c.chart()))clearDraft(desk)
  desk.frame=undefined
  if(c.stamp(kind))desk.lastStamp=kind
  if(kind==='select'&&c.selected.size){
    const items=c.chosen()
    if(items.length&&items.every(s=>!s.until&&!fixed.includes(s.kind)))desk.frame=frameFor(items)
  }
  drawHandles(desk)
}

// A single stamp is shown while it moves. Larger selections move as a frame.
function drawGhost({c,transform}:Desk){
  const items=c.chosen(),s=items[0]
  if(items.length!==1||!c.stamp(s.kind))return
  const [x,y]=s.points[0],k=(s.size??1)*(s.detail??1)
  const place=`translate(${x} ${y}) rotate(${s.angle??0}) scale(${s.flipX?-k:k} ${s.flipY?-k:k})`
  transform.insertAdjacentHTML('beforeend',`<g data-ghost="" opacity=".72" color="#b56341" transform="${place}">${
    illustration(s.kind,s.art?brand+s.art:s.asset??'',s.image??'')}</g>`)
}

function dragMode(desk:Desk,ev:PointerEvent){
  const {c}=desk
  if(ev.button===2)return 'pan'
  if(ev.button!==0||!desk.frame)return ''
  return (ev.target as SVGElement).dataset.transform||(c.onMap(ev)&&c.selected.has(c.pickAt(ev))?'move':'')
}
function start(desk:Desk,ev:PointerEvent){
  const {c,svg}=desk,{stage}=c
  if(ev.pointerType!=='mouse'||c.busy()||desk.holdSpace||ev.altKey||desk.drag)return
  if(ev.button===0&&plotting(desk)&&svg.contains(ev.target as Node)&&c.onMap(ev)){
    suppress(ev);stage.focus({preventScroll:true})
    return addVertex(desk,ev)
  }
  const mode=dragMode(desk,ev)
  if(!mode)return
  if(mode==='pan')desk.rightMoved=false
  // A move is also a normal stroke of the select tool, which commits it.
  if(mode!=='move'){
    suppress(ev);stage.focus({preventScroll:true});stage.setPointerCapture(ev.pointerId)
  }
  const p=mode==='move'?c.point(ev):c.rawPoint(ev.clientX,ev.clientY)
  desk.drag={mode,id:ev.pointerId,start:mode==='pan'?[ev.clientX,ev.clientY]:p,last:p,angle:0,scale:1}
  if(mode!=='pan')drawGhost(desk)
  desk.queue()
}

function update(desk:Desk,ev:PointerEvent){
  const {c,drag,frame,transform}=desk
  if(!drag||drag.id!==ev.pointerId)return
  const {mode,start:[x,y],last}=drag
  if(mode==='move'){
    const [a,b]=c.point(ev)
    transform.setAttribute('transform','translate('+(a-x)+' '+(b-y)+')')
    return
  }
  suppress(ev)
  const p=c.rawPoint(ev.clientX,ev.clientY)
  if(mode==='pan'){
    if(Math.hypot(ev.clientX-x,ev.clientY-y)>4)desk.rightMoved=true
    if(desk.rightMoved)c.panBy(last[0]-p[0],last[1]-p[1])
    return
  }
  if(!frame)return
  const {cx,cy,min,max}=frame
  if(mode==='rotate'){
    const a=(Math.atan2(p[1]-cy,p[0]-cx)-Math.atan2(y-cy,x-cx))*180/Math.PI
    drag.angle=ev.shiftKey?Math.round(a/15)*15:Math.round(a)
  }else{
    const k=Math.hypot(p[0]-cx,p[1]-cy)/Math.max(1e-10,Math.hypot(x-cx,y-cy))
    drag.scale=Math.max(min,Math.min(max,k))
  }
  transform.setAttribute('transform',
    `translate(${cx} ${cy}) rotate(${drag.angle}) scale(${drag.scale}) translate(${-cx} ${-cy})`)
  c.message(mode==='rotate'?'Rotate · '+drag.angle+'°':'Resize · '+Math.round(drag.scale*100)+'%')
}

function endPan(desk:Desk,ev:PointerEvent){
  // Chromium dispatches contextmenu on press on Linux and on release on
  // Windows. Always distinguish a click from a pan here, after the drag.
  if(!desk.rightMoved&&!desk.c.busy()){
    if(desk.draft)finishDraft(desk)
    else openMenu(desk.c,ev)
  }
  desk.rightMoved=false
}
const outside=([x,y]:Point)=>Math.abs(x)>1e5||Math.abs(y)>1e5
function end(desk:Desk,ev:PointerEvent){
  const {c,drag,frame}=desk
  if(!drag||drag.id!==ev.pointerId)return
  update(desk,ev)
  const {mode,angle,scale}=drag
  resetDrag(desk)
  if(mode==='pan')endPan(desk,ev)
  else if(frame&&!c.busy()&&(angle!==0||scale!==1)){
    const next=new Map(c.chosen().map(s=>[s.id,transformed(s,frame,angle,scale)]))
    if([...next.values()].some(s=>s.points.some(outside)))
      return c.message('Selection would exceed the map coordinate limit.')
    c.edit(s=>next.get(s.id)??s)
  }
  desk.queue()
}

export function installDrag(desk:Desk){
  const {c:{stage},svg}=desk
  stage.addEventListener('pointerdown',ev=>start(desk,ev),true)
  stage.addEventListener('pointermove',ev=>{
    if(ev.pointerType!=='mouse')return
    desk.modified=ev.shiftKey||ev.altKey
    desk.hover=svg.contains(ev.target as Node)&&desk.c.onMap(ev)||ev.buttons?ev:undefined
    if(desk.drag)update(desk,ev)
    desk.queue()
  },true)
  stage.addEventListener('pointerup',ev=>end(desk,ev),true)
  stage.addEventListener('pointercancel',()=>resetDrag(desk))
}
