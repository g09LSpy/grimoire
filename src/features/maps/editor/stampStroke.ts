import {catalogue} from '../catalogue.ts'
import {previewStamps} from '../interactions/artwork.ts'
import type {Shape} from '../model.ts'
import {depthOf,distribute,scatter,swath} from '../studio.ts'
import {isStamp,pen,type Session} from './session.ts'

function variantsFor(ed:Session,kind:string){
  if(kind!=='motif'||!ed.mix.size&&!ed.el('mix').checked)return []
  if(ed.mix.size)return [...ed.mix]
  const current=catalogue.find(c=>c.id===ed.asset)
  return catalogue.filter(c=>c.family===current?.family&&c.category===current?.category).map(c=>c.id)
}

// Leave out stamps that would touch the chart or an earlier stamp of the stroke.
function withoutOverlap(ed:Session,batch:Shape[],detail:number){
  const kept:Shape[]=[]
  for(const item of batch){
    const [x,y]=item.points[0],r=detail*(item.size??1)*.45
    const close=(m:Shape)=>isStamp(m.kind)&&
      Math.hypot(m.points[0][0]-x,m.points[0][1]-y)<r+(m.detail??1)*(m.size??1)*.45
    if(!kept.some(close)&&!ed.culling.query([x-r,y-r,x+r,y+r],ed.zoom).some(close))kept.push(item)
  }
  return kept
}

// The stamps along the current stroke. The preview and the result share it.
export function stampBatch(ed:Session,mark:Shape,makeId:()=>string){
  const {el,num}=ed,{trace}=ed.stroke
  const mode=el('placement').value,spacing=num('spacing',.1,20)
  const {kind,detail=1,size=1}=mark
  const width=detail*size,cap=kind==='custom'?32:500
  const band=mode==='Brush'?swath(trace,spacing*width,num('spread',.1,5)*width,cap):undefined
  const points=band?.points??distribute(trace,mode,spacing*width,cap)
  const batch=scatter(mark,points,num('jitter',0,100)/100,el('seed').value+kind+String(trace[0]),makeId,{
    spacing,variants:variantsFor(ed,kind),upright:el('upright').checked,sizeJitter:num('sizeJitter',0,75)/100,
    spread:mode==='Area'||band?0:num('spread',0,5),scales:band?.scales
  })
  if(el('depth').checked)batch.sort((a,b)=>depthOf(a)-depthOf(b))
  return el('noOverlap').checked?withoutOverlap(ed,batch,detail):batch
}

// Show the stroke as it is drawn. Returns a redraw, limited to one per frame.
export function startStampPreview(ed:Session){
  const {num,tool}=ed
  const target=document.createElementNS('http://www.w3.org/2000/svg','g')
  target.id='trace';target.setAttribute('pointer-events','none')
  ed.stage.querySelector('svg')!.append(target)
  const draw=previewStamps(target)
  let pending=false
  const update=()=>{
    if(pending)return
    pending=true
    requestAnimationFrame(()=>{
      pending=false
      if(!target.isConnected)return
      const kind=tool.value
      draw(stampBatch(ed,{id:'',kind,points:[],detail:pen(ed),size:num('diameter',.1,30),angle:num('rotation',-360,360),
        opacity:num('alpha',1,100)/100,asset:kind==='motif'?ed.asset:undefined,image:kind==='custom'?ed.image:undefined},()=>''))
    })
  }
  update()
  return update
}
