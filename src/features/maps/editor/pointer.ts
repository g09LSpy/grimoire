import {smartJoin} from '../floors.ts'
import {simplify,worldPoints} from '../geometry.ts'
import type {Point} from '../model.ts'
import {brushes} from '../studio.ts'
import {brush} from '../terrain.ts'
import {dress,ready as picturesReady} from '../pictures.ts'
import {dragCamera,glide,highlight,magnify,onMap,pickAt,rawPoint} from './camera.ts'
import {addMark,isPrimitive,outline} from './drawing.ts'
import {adjust,brushFinish} from './pens.ts'
import {finishers} from './selecting.ts'
import {brushing,isStamp,pen,step,switchedOff,unavailable,type Session} from './session.ts'
import {startStampPreview} from './stampStroke.ts'

function nearestNode(ed:Session,[x,y]:Point){
  let best=ed.chart.cols/ed.zoom/80,target:Point|undefined
  for(const s of ed.culling.query([x-best,y-best,x+best,y+best],ed.zoom)){
    if(unavailable(ed,s)||ed.hidden.has(s.kind)||ed.selected.has(s.id))continue
    for(const p of worldPoints(s)){
      const d=Math.hypot(x-p[0],y-p[1])
      if(d<best){best=d;target=p}
    }
  }
  return target
}
// The nearest centre of two interleaved lattices.
function staggered([x,y]:Point,h:number,hex:boolean):Point{
  const w=h*(hex?Math.sqrt(3):2)
  const near=(offset:number):Point=>[(Math.round(x/w-offset)+offset)*w,(Math.round(y/h-offset)+offset)*h]
  const a=near(0),b=near(.5)
  return Math.hypot(a[0]-x,a[1]-y)<Math.hypot(b[0]-x,b[1]-y)?a:b
}
// Map position under the pointer, after joining and snapping. Ctrl bypasses it.
export function snapPoint(ed:Session,ev:PointerEvent):Point{
  const {chart,el,tool}=ed,[x,y]=rawPoint(ed,ev.clientX,ev.clientY)
  if(ev.ctrlKey)return [x,y]
  const snap=el('snap').checked
  if(['window','door','wall'].includes(tool.value)&&snap){
    const joined=smartJoin([x,y],ed.floorView,.35*step(ed))
    if(joined[0]!==x||joined[1]!==y)return joined
  }
  const node=el('magnet').checked?nearestNode(ed,[x,y]):undefined
  if(node)return node
  // Hidden grid lines must not force stamps onto one-cell stair steps.
  if(brushing(ed)||isStamp(tool.value)&&(!chart.grid||!snap))return [x,y]
  if(chart.grid&&snap&&chart.gridType&&chart.gridType!=='square')return staggered([x,y],step(ed),chart.gridType==='hex')
  const grid=snap?step(ed):step(ed)/1000
  return [Math.round(x/grid)*grid,Math.round(y/grid)*grid]
}

// Average the pen pressure over the stroke.
function sample({el,stroke}:Session,brush:boolean,ev:PointerEvent){
  if(ev.pointerType==='pen'&&ev.pressure>0&&brush&&el('pressure').checked){
    stroke.pressure+=(.3+.7*ev.pressure-stroke.pressure)/++stroke.samples
  }
}
const brushWidth=(ed:Session)=>ed.num('diameter',.1,30)*pen(ed)

function startLinePreview(ed:Session){
  const {el}=ed,preview=document.createElementNS('http://www.w3.org/2000/svg','polyline')
  const set=(name:string,value:string)=>preview.setAttribute(name,value)
  set('id','trace');set('fill','none')
  set('stroke','#9c351a');set('stroke-width',String(.1/ed.zoom))
  if(brushing(ed)){
    set('stroke-linecap','round')
    set('stroke-linejoin','round')
    set('stroke',el('ink').value)
    set('stroke-width',String(brushWidth(ed)))
    set('opacity','.65')
  }
  set('pointer-events','none')
  ed.stage.querySelector('svg')!.append(preview)
}

// Show the stroke in its own tip and texture while it is drawn. Returns a redraw, limited to one per frame.
function startBrushPreview(ed:Session){
  const kind=ed.tool.value,cut=kind==='erase'||kind==='cutout',{stroke}=ed
  const target=document.createElementNS('http://www.w3.org/2000/svg','g'),finish=brushFinish(ed),width=brushWidth(ed)
  for(const [name,value] of Object.entries({id:'trace','pointer-events':'none','stroke-linecap':'round','stroke-linejoin':'round',
    opacity:String(cut?.45:Math.max(.25,finish.opacity??1))}))target.setAttribute(name,value)
  ed.stage.querySelector('svg')!.append(target)
  let pending=false
  const update=()=>{
    if(pending)return
    pending=true
    requestAnimationFrame(()=>{
      pending=false
      if(!target.isConnected)return
      const defs=new Map<string,string>()
      const art=brush(dress({...finish,id:'trace',seed:stroke.seed,kind,square:ed.el('squareBrush').checked,points:simplify(stroke.trace,.025/ed.zoom),weight:width*stroke.pressure}),defs,cut)
      // The names of patterns must not meet those of the brush samples beside the map.
      target.innerHTML=('<defs>'+[...defs.values()].join('')+'</defs>'+art).replace(/(id="|url\(#)/g,'$1live-')
    })
  }
  update()
  picturesReady([dress({id:'',kind,points:[],...finish})])?.then(update)
  return update
}

// Extend a stamp stroke. Coalesced events keep a fast trail smooth.
function extendStamps(ed:Session,ev:PointerEvent,p:Point){
  const {trace}=ed.stroke,mode=ed.el('placement').value
  if(mode==='Single')return false
  if(mode==='Trail'||mode==='Brush'){
    for(const sample of ev.getCoalescedEvents?.()??[]){
      if(sample.clientX===ev.clientX&&sample.clientY===ev.clientY)continue
      const a=snapPoint(ed,sample),b=trace.at(-1)!
      if(a[0]!==b[0]||a[1]!==b[1])trace.push(a)
    }
    trace.push(p)
  }else trace[1]=p
  return true
}
function extendLine(ed:Session,ev:PointerEvent,p:Point){
  const {stroke,tool}=ed,{trace,dragNode}=stroke,last=trace.at(-1)!
  if(Math.hypot(p[0]-last[0],p[1]-last[1])<.08/ed.zoom)return
  if(dragNode>=0){
    const handle=ed.stage.querySelector('[data-node="'+dragNode+'"]')
    handle?.setAttribute('cx',String(p[0]));handle?.setAttribute('cy',String(p[1]))
  }
  sample(ed,brushing(ed),ev)
  if(stroke.samples)ed.el('trace')?.setAttribute('stroke-width',String(brushWidth(ed)*stroke.pressure))
  trace.push(p)
  const box=tool.value==='select'&&!stroke.hit
  ed.el('trace')?.setAttribute('points',(isPrimitive(tool.value)?outline(tool.value,trace[0],p):
    box?outline('rectangle',trace[0],p):trace).join(' '))
}

const midpoint=(a:Point,b:Point):Point=>[(a[0]+b[0])/2,(a[1]+b[1])/2]
const angle=(a:Point,b:Point)=>Math.atan2(b[1]-a[1],b[0]-a[0])
const span=([a,b]:Point[])=>Math.hypot(a[0]-b[0],a[1]-b[1])

// Two fingers move, zoom and, with a stamp in hand, rotate.
function touchGesture(ed:Session){
  const touches=new Map<number,Point>()
  let pinch=0,center:Point=[0,0],twist=0
  function turnStamp(a:Point,b:Point){
    const turn=angle(a,b)-twist
    if(Math.abs(turn)<=.08)return
    adjust(ed,'rotation',Math.round(Math.atan2(Math.sin(turn),Math.cos(turn))*180/Math.PI));twist=angle(a,b)
  }
  return {
    // Both report whether the touch belongs to a gesture.
    down(ev:PointerEvent){
      touches.set(ev.pointerId,[ev.clientX,ev.clientY])
      if(touches.size<2)return false
      const points=[...touches.values()],[a,b]=points
      ed.stroke.pointer=-1;ed.stroke.pan=undefined
      pinch=span(points);center=midpoint(a,b);twist=angle(a,b);ed.el('trace')?.remove()
      return true
    },
    move(ev:PointerEvent){
      if(!touches.has(ev.pointerId))return false
      touches.set(ev.pointerId,[ev.clientX,ev.clientY])
      if(touches.size<2)return false
      const points=[...touches.values()],[a,b]=points,next=span(points)
      if(pinch&&next){
        const mid=midpoint(a,b)
        dragCamera(ed,center,mid)
        magnify(ed,...mid,next/pinch)
        center=mid
        if(isStamp(ed.tool.value))turnStamp(a,b)
      }
      pinch=next
      return true
    },
    up:(ev:PointerEvent)=>touches.delete(ev.pointerId)
  }
}

export function installWheel(ed:Session){
  ed.stage.onwheel=ev=>{
    ev.preventDefault()
    if(ed.stroke.pointer!==-1)return
    if(ev.shiftKey)return adjust(ed,'diameter',ev.deltaY<0?.2:-.2)
    if(ev.ctrlKey)return adjust(ed,'rotation',(ev.deltaY<0?1:-1)*(ev.altKey?1:15))
    glide(ed,ev.clientX,ev.clientY,Math.exp(Math.max(-1,Math.min(1,-ev.deltaY*(ev.deltaMode?0.04:.0025)))))
  }
}

// A finger trembles more than a mouse.
function follow({stroke}:Session,ev:PointerEvent){
  const [x,y]=stroke.from
  if(Math.hypot(ev.clientX-x,ev.clientY-y)>(ev.pointerType==='touch'?10:4))stroke.far=true
}

export function installPointer(ed:Session){
  const {stage,stroke,tool}=ed,touch=touchGesture(ed)
  let space=false,updateStamps=()=>{},updateBrush=()=>{}
  stage.onkeydown=ev=>{if(ev.code==='Space'){space=true;ev.preventDefault()}}
  stage.onkeyup=ev=>{if(ev.code==='Space')space=false}
  stage.onblur=()=>{space=false}
  stage.onpointerdown=ev=>{
    if(ev.button>1)return
    stage.focus({preventScroll:true})
    stage.setPointerCapture(ev.pointerId)
    if(ev.pointerType==='touch'&&touch.down(ev))return
    if(space||tool.value==='pan'||ev.button===1||ev.altKey){
      stroke.pan={id:ev.pointerId,x:ev.clientX,y:ev.clientY};return
    }
    if(stroke.pointer!==-1||!(ev.target as Element).closest('svg'))return
    stroke.hit=''
    // A vertex on the edge can be taken from beside the map.
    if(!onMap(ed,ev)&&!(ev.target as Element).closest('[data-node]'))return
    stroke.dragNode=Number((ev.target as SVGElement).dataset.node??-1)
    stroke.hit=pickAt(ed,ev)||''
    stroke.pressure=1;stroke.samples=0;stroke.seed=Math.floor(Math.random()*2**31);sample(ed,brushing(ed),ev)
    stroke.from=[ev.clientX,ev.clientY];stroke.far=false
    stroke.pointer=ev.pointerId;stroke.trace=[snapPoint(ed,ev)]
    if(isStamp(tool.value))updateStamps=startStampPreview(ed)
    else if(brushes.includes(tool.value))updateBrush=startBrushPreview(ed)
    else startLinePreview(ed)
  }
  stage.onpointermove=ev=>{
    if(touch.move(ev))return
    const {pan}=stroke
    if(pan?.id===ev.pointerId){
      dragCamera(ed,[pan.x,pan.y],[ev.clientX,ev.clientY]);pan.x=ev.clientX;pan.y=ev.clientY;return
    }
    if(ev.pointerId!==stroke.pointer)return
    follow(ed,ev)
    const p=snapPoint(ed,ev)
    if(isStamp(tool.value)&&ed.el('trace')?.tagName==='g'){
      if(extendStamps(ed,ev,p))updateStamps()
    }else{
      extendLine(ed,ev,p)
      if(brushes.includes(tool.value))updateBrush()
    }
  }
  stage.onpointercancel=ev=>{
    touch.up(ev);stroke.pan=undefined;stroke.pointer=-1;ed.el('trace')?.remove();highlight(ed)
  }
  stage.onpointerup=ev=>{
    touch.up(ev)
    if(stroke.pan?.id===ev.pointerId){stroke.pan=undefined;return}
    if(stroke.pointer!==ev.pointerId)return
    follow(ed,ev)
    stroke.pointer=-1;ed.el('trace')?.remove()
    const {trace,hit}=stroke,kind=tool.value,p=trace[0],q=snapPoint(ed,ev)
    if(String(q)!==String(trace.at(-1)))trace.push(q)
    if(switchedOff(ed,kind))return ed.message('Show and unlock this layer before drawing.')
    const moved=q[0]!==p[0]||q[1]!==p[1]
    const finish=Object.hasOwn(finishers,kind)?finishers[kind as keyof typeof finishers]:addMark
    finish(ed,{kind,p,q,moved,trace,hit,ev})
  }
}
