import {simplifyView} from '../detail.ts'
import {isBrushed} from '../canvas.ts'
import {bounds,makeIndex,worldPoints} from '../geometry.ts'
import type {Point,Shape} from '../model.ts'
import {tell} from '../readout.ts'
import {feetPerCell} from '../city/plan.ts'
import {publicShapes} from '../render.ts'
import {hasShore,shoreReach} from '../shore.ts'
import {legendArt} from '../table.ts'
import {chosen,isLocked,isolated,nodeMode,onFloor,step,unavailable,type Box,type Session} from './session.ts'

// Where each map was left, kept while the app is open.
export const cameras=new Map<string,[number,number,number]>()
const overlay=(ed:Session)=>ed.stage.querySelector('svg')!

// How much of the map is in view, in cells. The view has the shape of its room and not that of the map, so that no part of the
// room stays empty while there is more map to see. At zoom 1 the whole map is in view.
function span({chart:{cols,rows},stage:{clientWidth:width,clientHeight:height},zoom}:Session):Point{
  if(!width||!height)return [cols/zoom,rows/zoom]
  const shape=width/height
  return cols/rows>shape?[cols/zoom,cols/shape/zoom]:[rows*shape/zoom,rows/zoom]
}
function view(ed:Session):Box{
  const {cx,cy}=ed,[w,h]=span(ed)
  return [cx-w/2,cy-h/2,cx+w/2,cy+h/2]
}

function reindex({culling,floorView}:Session){
  const shapes=floorView.shapes
  if(culling.indexed===shapes)return
  culling.indexed=shapes;culling.query=makeIndex(shapes);culling.box=undefined
  culling.thresholds=[...new Set(shapes.flatMap(s=>[s.reveal||0,s.until||Infinity]))].sort((a,b)=>a-b)
  culling.brushed=isBrushed(shapes)
  culling.background=shapes.some(s=>s.kind==='land'||s.kind==='coast')?'#98b6b0':
    shapes.some(s=>s.kind==='room'&&!s.site)?'#9c8565':'#e7d199'
}

// What decides how the map looks, apart from the place and size of the view.
const lookOf=(ed:Session)=>[ed.revision,...ed.hidden,'/',...ed.locked,'/',soloed(ed)].join('|')
// The one layer that is shown, when there is one.
const soloed=(ed:Session)=>ed.solo.checked?ed.active??'':'all'

// Pick the marks to draw, with a margin so that a short pan needs no new pick.
function cull(ed:Session,box:Box){
  const {chart,culling,hidden,stage,zoom}=ed
  const [w,h]=span(ed),last=culling.box
  const pixels=Math.min(stage.clientWidth/w,stage.clientHeight/h)
  const key=[Math.floor(Math.log2(Math.max(.01,pixels))*4),chart.cols,chart.rows,chart.grid?step(ed):0,
    culling.thresholds.findIndex(z=>z>zoom),...hidden,'/',...ed.locked,'/',soloed(ed)].join('|')
  if(culling.previous!==key||!last||box[0]<last[0]||box[1]<last[1]||box[2]>last[2]||box[3]>last[3]){
    culling.box=[box[0]-w*.38,box[1]-h*.38,box[2]+w*.38,box[3]+h*.38]
    // The light around a coast can be in view while the mark is not.
    const far=hasShore(ed.floorView)?shoreReach(chart):0,[l,t,r,b]=culling.box
    const shapes=culling.query([l-far,t-far,r+far,b+far],zoom).filter(s=>!isolated(ed,s)&&!hidden.has(s.kind)&&!(hidden.has('pin')&&s.dm))
    ed.scene={...chart,legend:false,shapes:simplifyView(shapes,pixels)}
    culling.previous=key
  }
  return key
}

function drawLegend(ed:Session,svg:SVGSVGElement,key:string){
  const {chart,revision,zoom}=ed
  if(svg.dataset.legend===revision+'-'+key)return
  svg.dataset.legend=revision+'-'+key
  svg.querySelector('.atlas-key')?.remove()
  if(!chart.legend)return
  const shapes=publicShapes(chart.shapes,chart.sheets)
    .filter(s=>onFloor(ed,s)&&zoom>=(s.reveal??0)&&zoom<(s.until??Infinity))
  svg.insertAdjacentHTML('beforeend','<g pointer-events="none" class="atlas-key">'+legendArt({...ed.floorView,shapes})+'</g>')
}

export function showCursor(ed:Session){
  overlay(ed).style.cursor=ed.overLink||ed.overHouse?'pointer':ed.tool.value==='pan'?'grab':'crosshair'
}
function frame(ed:Session){
  reindex(ed)
  const {chart,el,stage,zoom}=ed,box=view(ed),[w,h]=span(ed),key=cull(ed,box),svg=overlay(ed)
  svg.setAttribute('viewBox',[box[0],box[1],w,h].join(' '))
  svg.style.aspectRatio=stage.clientWidth+'/'+stage.clientHeight
  showCursor(ed)
  drawLegend(ed,svg,key)
  ed.overview(ed.floorView,box)
  ed.canvas.draw(ed.scene,box,chart.background||ed.culling.background,step(ed),ed.revision+'|'+key,true,hasShore(ed.floorView),
    lookOf(ed),ed.culling.brushed)
  tell(el('zoom'),zoom>=100?Math.round(zoom)+'×':Math.round(zoom*100)+'%')
  tell(el('resolution'),'Grid · '+Number((chart.scale*step(ed)).toPrecision(4))+' '+chart.unit)
  if(nodeMode(ed)&&ed.stage.querySelector('#handles'))highlight(ed)
}

/** Have a picture of the whole map ready below a view that opens zoomed in, so that moving it uncovers no bare paper. */
export function coverWhole(ed:Session){
  const {chart,culling,stage}=ed,{cols,rows}=chart
  const shapes=simplifyView(culling.query([0,0,cols,rows],1),Math.min(stage.clientWidth/cols,stage.clientHeight/rows))
  return ed.canvas.cover({...chart,legend:false,shapes},chart.background||culling.background,1,hasShore(ed.floorView),lookOf(ed),culling.brushed)
}

/** A drawn town ends where a door is as wide as a thumb. Other maps can hold a map within a map, so they go on. */
export function closest({chart,stage}:Session){
  if(!chart.city||chart.shapes.some(s=>s.until))return 65536
  return Math.max(8,9*feetPerCell(chart)/Math.max(.01,Math.min(stage.clientWidth/chart.cols,stage.clientHeight/chart.rows)))
}
export function moveCamera(ed:Session,x:number,y:number,z:number,now=false){
  const {chart,culling}=ed,zoom=ed.zoom=Math.max(1,Math.min(closest(ed),z))
  ed.glide=undefined
  const [w,h]=span(ed),clamp=(n:number,size:number,part:number)=>part>=size?size/2:Math.max(part/2,Math.min(size-part/2,n))
  ed.cx=clamp(x,chart.cols,w);ed.cy=clamp(y,chart.rows,h)
  if(now){cancelAnimationFrame(culling.raf);culling.raf=0;frame(ed)}
  else if(!culling.raf)culling.raf=requestAnimationFrame(()=>{culling.raf=0;frame(ed)})
}
export const panBy=(ed:Session,dx:number,dy:number)=>moveCamera(ed,ed.cx+dx,ed.cy+dy,ed.zoom)

// Screen position to map position, without snapping.
export function rawPoint(ed:Session,x:number,y:number):Point{
  const {cx,cy}=ed,[w,h]=span(ed),b=overlay(ed).getBoundingClientRect()
  return [cx+(x-b.left-b.width/2)*w/b.width,cy+(y-b.top-b.height/2)*h/b.height]
}
/** Whether the pointer is on the map and not beside it. Nothing is drawn or picked there. */
export function onMap(ed:Session,ev:MouseEvent){
  const [x,y]=rawPoint(ed,ev.clientX,ev.clientY),{cols,rows}=ed.chart
  return x>=0&&y>=0&&x<=cols&&y<=rows
}
/** Draw again when the room of the map changes, around the same place. */
export function followRoom(ed:Session){
  const {stage}=ed,resize=new ResizeObserver(()=>{
    if(!stage.isConnected)resize.disconnect()
    else if(stage.clientWidth&&stage.clientHeight)moveCamera(ed,ed.cx,ed.cy,ed.zoom,true)
  })
  resize.observe(stage)
}
// Keep the map under a pointer that moved between two screen positions.
export function dragCamera(ed:Session,from:Point,to:Point){
  const [x,y]=rawPoint(ed,...from),[u,v]=rawPoint(ed,...to)
  moveCamera(ed,ed.cx+x-u,ed.cy+y-v,ed.zoom)
}
export function magnify(ed:Session,x:number,y:number,factor:number){
  const {cx,cy,zoom}=ed,[u,v]=rawPoint(ed,x,y),z=Math.min(closest(ed),Math.max(1,zoom*factor))
  moveCamera(ed,u+(cx-u)*zoom/z,v+(cy-v)*zoom/z,z)
}
/** Zoom towards a place on the screen in a flowing move. Every turn of the wheel adds to the move that is going on. */
export function glide(ed:Session,x:number,y:number,factor:number,rest=()=>{}){
  if(matchMedia('(prefers-reduced-motion: reduce)').matches){magnify(ed,x,y,factor);return rest()}
  const goal=Math.min(closest(ed),Math.max(1,(ed.glide?.goal??ed.zoom)*factor)),running=!!ed.glide
  const move={goal,x,y}
  ed.glide=move
  if(running)return
  let last=performance.now()
  const step=(now:number)=>{
    const g=ed.glide
    if(!g||!ed.stage.isConnected)return
    const left=Math.log(g.goal/ed.zoom),part=1-Math.exp(-Math.min(64,Math.max(4,now-last))/85)
    last=now
    const done=Math.abs(left)<.004
    magnify(ed,g.x,g.y,Math.exp(done?left:left*part))
    // Moving the camera in any other way ends the glide.
    ed.glide=done?undefined:g
    if(done)rest();else requestAnimationFrame(step)
  }
  requestAnimationFrame(step)
}
export function focusOn(ed:Session,s:Shape){
  const {chart}=ed,[x,y]=s.points[0]
  if(s.until)return moveCamera(ed,x,y,Math.min(65536,s.until*3.3),true)
  const b=bounds(s)
  const fit=Math.max(s.reveal||1,Math.min(chart.cols/(b[2]-b[0]),chart.rows/(b[3]-b[1]))*.7)
  moveCamera(ed,(b[0]+b[2])/2,(b[1]+b[3])/2,fit,true)
}

export const pickAt=(ed:Session,ev:MouseEvent)=>
  ed.canvas.pick(rawPoint(ed,ev.clientX,ev.clientY),s=>!unavailable(ed,s)&&!isLocked(ed,s))

// Outline the selection, and show the vertices while editing nodes.
export function highlight(ed:Session){
  const {activeNode,selected,stage}=ed
  ed.canvas.highlight(selected)
  ed.gestures?.refresh()
  stage.querySelector('#handles')?.remove()
  if(!nodeMode(ed)||selected.size!==1)return
  const s=chosen(ed)[0]
  if(!s||s.points.length<2)return
  const pts=worldPoints(s),r=span(ed)[0]*8/Math.max(150,overlay(ed).getBoundingClientRect().width)
  overlay(ed).insertAdjacentHTML('beforeend','<g id="handles" stroke-width="'+r*.24+'"><polyline points="'+pts.join(' ')+
    '" fill="none" stroke="#1b7180" pointer-events="none"/>'+pts.map(([x,y],i)=>
    '<circle data-node="'+i+'" r="'+r+'" fill="'+(activeNode===i?'#e98b39':'#fff3c9')+
      '" stroke="#2b4856" cx="'+x+'" cy="'+y+'"/>').join('')+'</g>')
}
