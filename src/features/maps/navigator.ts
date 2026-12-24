import {hasShore,shoreGrounds} from './shore.ts'
import type {Chart} from './model.ts'
import {ready} from './pictures.ts'
import {tell} from './readout.ts'
import {publicShapes,render} from './render.ts'

type Box=[number,number,number,number]

// Keep a single overview raster per immutable scene. Camera movement only
// recomposites the viewport frame. Site interiors never replace the world view.
export function navigatorMap(root:HTMLElement,go:(x:number,y:number)=>void){
  const map=document.createElement('canvas'),readout=document.createElement('small')
  const ctx=map.getContext('2d')!,cache=document.createElement('canvas')
  const width=map.width=cache.width=432,height=map.height=cache.height=252
  map.tabIndex=0
  map.setAttribute('aria-label','Overview. Tap, drag or use the arrow keys to pan.')
  map.title='Move the viewing frame · arrows to pan'
  map.style.cssText='display:block;width:100%;height:auto;touch-action:none;cursor:crosshair;outline-offset:3px;box-shadow:0 0 0 1px var(--gold),0 0 0 3px var(--leather);margin:.35rem 0'
  readout.style.cssText='font-variant-numeric:tabular-nums;text-align:center;color:var(--muted);padding-block:.15rem'
  root.replaceChildren(map,readout)
  let chart:Chart,box:Box,scale=1,left=0,top=0,drag=-1,epoch=0
  function draw(){
    // A view can be larger than the map.
    const x=Math.max(0,box[0]),y=Math.max(0,box[1]),u=Math.min(chart.cols,box[2]),v=Math.min(chart.rows,box[3])
    const a=left+x*scale,b=top+y*scale,w=(u-x)*scale,h=(v-y)*scale
    ctx.drawImage(cache,0,0)
    ctx.fillStyle='rgba(25,17,14,.36)'
    ctx.beginPath()
    ctx.rect(left,top,chart.cols*scale,chart.rows*scale)
    ctx.rect(a,b,w,h)
    ctx.fill('evenodd')
    ctx.strokeStyle='#4b261d'
    ctx.lineWidth=6
    ctx.strokeRect(a,b,w,h)
    ctx.strokeStyle='#ffe29e'
    ctx.lineWidth=3
    ctx.strokeRect(a,b,w,h)
    if(Math.min(w,h)<10){
      ctx.beginPath()
      ctx.arc(a+w/2,b+h/2,9,0,2*Math.PI)
      ctx.stroke()
    }
    const digits=w<4?4:2
    tell(readout,'X '+((x+u)/2).toFixed(digits)+'   ·   Y '+((y+v)/2).toFixed(digits)+' cells')
  }
  async function refresh(scene:Chart,id:number){
    const background=cache.getContext('2d')!
    background.fillStyle='#37241d'
    background.fillRect(0,0,width,height)
    background.fillStyle=scene.background||'#ead49f'
    background.fillRect(left,top,scene.cols*scale,scene.rows*scale)
    // Apply ancestor privacy before dropping detail. Do not retain a stale
    // raster while a newly hidden layer or changed map is decoding.
    const shapes=publicShapes(scene.shapes,scene.sheets).filter(s=>(s.reveal??0)<=1&&(s.until??Infinity)>1)
    await ready(shapes,shoreGrounds(scene))
    if(id!==epoch)return
    const art=render({...scene,grid:false,shapes},false,undefined,1,false,
      hasShore(scene)?{box:[0,0,scene.cols,scene.rows],step:1.5/scale}:undefined).replace(/width="[^"]+" height="[^"]+"/,
      'width="'+Math.ceil(scene.cols*scale)+'" height="'+Math.ceil(scene.rows*scale)+'"')
    const image=new Image(),url=URL.createObjectURL(new Blob([art],{type:'image/svg+xml'}))
    try{
      image.src=url
      await image.decode()
      if(id!==epoch)return
      background.drawImage(image,left,top,scene.cols*scale,scene.rows*scale)
      draw()
    }finally{URL.revokeObjectURL(url)}
  }
  function pan(event:PointerEvent){
    const r=map.getBoundingClientRect()
    if(!r.width||!r.height)return
    const x=((event.clientX-r.left)*width/r.width-left)/scale
    const y=((event.clientY-r.top)*height/r.height-top)/scale
    go(Math.max(0,Math.min(chart.cols,x)),Math.max(0,Math.min(chart.rows,y)))
  }
  map.onpointerdown=event=>{
    if(event.button!==0||drag!==-1||!chart)return
    map.setPointerCapture(event.pointerId)
    drag=event.pointerId
    pan(event)
  }
  map.onpointermove=event=>{if(event.pointerId===drag)pan(event)}
  map.onpointerup=map.onpointercancel=map.onlostpointercapture=event=>{
    if(event.pointerId===drag)drag=-1
  }
  map.onkeydown=event=>{
    if(!box)return
    const dx=Number(event.key==='ArrowRight')-Number(event.key==='ArrowLeft')
    const dy=Number(event.key==='ArrowDown')-Number(event.key==='ArrowUp')
    if(!dx&&!dy)return
    event.preventDefault()
    event.stopPropagation()
    const [x,y,u,v]=box
    go((x+u)/2+dx*(u-x)/4,(y+v)/2+dy*(v-y)/4)
  }
  return (next:Chart,view:Box)=>{
    box=view
    if(chart!==next){
      chart=next
      scale=Math.min((width-12)/next.cols,(height-12)/next.rows)
      left=(width-next.cols*scale)/2
      top=(height-next.rows*scale)/2
      const id=++epoch
      refresh(next,id).catch(()=>{if(id===epoch)readout.textContent='Overview unavailable · pan still active'})
    }
    draw()
  }
}
