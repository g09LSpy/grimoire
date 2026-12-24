import {render} from './render.ts'
import {ready as picturesReady} from './pictures.ts'
import {bounds,smoothPath} from './geometry.ts'
import {hasShore,inShore,shoreReach} from './shore.ts'
import type {Chart,Point,Shape} from './model.ts'

type Box=[number,number,number,number]
// Light and ripples around a coast reach further than the mark itself: `far` is the part of the map that it changes.
type Item={s:Shape,b:Box,far:Box,rank:number}
const widths:Record<string,number>={wall:.32,road:.25,street:.63,river:.18,border:.09,rampart:.52,corridor:1.18}
const brushes=['paint','erase','cutout','coast']
const areas=['land','biome','region']
const intersects=([l,t,r,b]:Box,[x,y,u,v]:Box)=>l<=u&&t<=v&&r>=x&&b>=y
const between=(n:number,v:number,t:number)=>n>=Math.min(0,v)-t&&n<=Math.max(0,v)+t

// Undo the shape's scale and rotation about its first point. Detail scales
// mark widths, but saved path vertices are already in world coordinates.
export function hitShape(s:Shape,p:Point,tolerance=0,ctx?:CanvasRenderingContext2D){
  const [a,b]=s.points[0],theta=(s.angle||0)*Math.PI/180,size=s.size??1,d=s.detail??1
  const dx=(p[0]-a)/size,dy=(p[1]-b)/size,t=tolerance/size
  const x=dx*Math.cos(theta)+dy*Math.sin(theta),y=dy*Math.cos(theta)-dx*Math.sin(theta)
  const [endX,endY]=s.points.at(-1)!,u=endX-a,v=endY-b,k=s.kind
  const brush=brushes.includes(k)
  if(s.label&&(k!=='label'||s.points.length===1)){
    const tx=k==='room'?u/2:0,ty=k==='room'?v/2+.17*d:k==='label'?0:.96*d
    const half=d*(.16+(s.tracking??0)/2)*s.label.length,shift=s.align==='start'?half:s.align==='end'?-half:0
    if(Math.abs(x-tx-shift)<=half+t&&Math.abs(y-ty+.16*d)<=.3*d+t)return true
  }
  if(k==='custom')return Math.abs(x)<=d*(s.imageWidth??1)/2+t&&Math.abs(y)<=d*(s.imageHeight??1)/2+t
  if(k==='room'||(['fog','reveal'].includes(k)&&s.points.length<=2))return between(x,u,t)&&between(y,v,t)
  if(k==='cube'){
    const edge=Math.max(Math.abs(u),Math.abs(v))||d
    return between(x,u<0?-edge:edge,t)&&between(y,v<0?-edge:edge,t)
  }
  if(k==='sphere')return Math.hypot(x,y)<=(Math.hypot(u,v)||d)+t
  if(s.points.length===1&&!brush)return Math.max(Math.abs(x),Math.abs(y))<=.54*d+t
  const radius=t+d*(brush?1:widths[k]??.1)*(s.weight??1)/2
  if(s.points.length===1)return (s.square?Math.max(Math.abs(x),Math.abs(y)):Math.hypot(x,y))<=radius
  if(s.square&&brush&&ctx){
    ctx.save()
    ctx.lineWidth=2*radius;ctx.lineCap='square';ctx.lineJoin='bevel'
    const hit=ctx.isPointInStroke(new Path2D('M'+s.points.join('L')),a+x,b+y)
    ctx.restore()
    return hit
  }
  const polygon=k==='cave'&&s.points.length>2||areas.includes(k)||['fog','reveal','cone'].includes(k)
  const points=k==='cone'?[[a,b],[endX-v/2,endY+u/2],[endX+v/2,endY-u/2]]:s.points
  if(ctx&&(k==='label'||s.smooth&&!brush&&s.points.length>2)){
    const control=points.length>2?points[Math.floor(points.length/2)]:[a+u/2,b+v/2-Math.hypot(u,v)*.14]
    const path=new Path2D(k==='label'?'M'+a+','+b+'Q'+control+' '+endX+','+endY:smoothPath(s.points,polygon))
    ctx.lineWidth=k==='label'?d+2*t:2*radius
    return (polygon&&ctx.isPointInPath(path,a+x,b+y))||ctx.isPointInStroke(path,a+x,b+y)
  }
  let inside=false
  for(let i=polygon?0:1;i<points.length;i++){
    const [X,Y]=points[(i+points.length-1)%points.length],[U,V]=points[i]
    const h=U-X,w=V-Y,r=x+a-X,z=y+b-Y
    const f=Math.min(1,Math.max(0,(r*h+z*w)/(h*h+w*w||1)))
    if((r-f*h)**2+(z-f*w)**2<=radius**2)return true
    if((Y>y+b)!==(V>y+b)&&r<h*z/w)inside=!inside
  }
  return inside
}

function prepare(chart:Chart,shore:boolean){
  const sheets=new Map((chart.sheets??[]).map((layer,i)=>[layer.id,{...layer,order:i+1}]))
  const brushed=chart.shapes.some(s=>brushes.includes(s.kind))
  const items:Item[]=[],reach=shore?shoreReach(chart):0
  for(const s of chart.shapes){
    const sheet=sheets.get(s.layer||'')
    if(sheet?.hidden||sheet?.opacity===0||s.opacity===0)continue
    const k=s.kind,band=(sheet?.order??0)*32+Math.max(0,Math.round(-Math.log2(s.detail||1)/3))
    const z=k==='coast'||k==='cutout'||k==='land'&&brushed?0:k==='paint'||k==='erase'?1:
      areas.includes(k)||k in widths&&k!=='corridor'?2:k==='room'||k==='corridor'?3:k==='label'?5:4
    const b=bounds(s)
    items.push({s,b,far:reach&&inShore(chart,s)?[b[0]-reach,b[1]-reach,b[2]+reach,b[3]+reach]:b,rank:k==='fog'?Infinity:band*8+z})
  }
  return items
}

const tile=512
type Tile={job:Promise<HTMLCanvasElement>,image?:HTMLCanvasElement,shapes:Shape[],generation:number}
type ReadyTile={x:number,y:number,image:HTMLCanvasElement}
// Only chart-wide pixels invalidate every tile. Marks, including private
// marks and ghosted floors, are checked by ordered identity per tile below.
function backdrop(c:Chart,background:string,step:number,shore:boolean){
  return JSON.stringify([background,c.cols,c.rows,c.background,c.grid,c.grid?step:0,c.gridColor,
    c.gridType,c.gridOpacity,c.styleId,c.swatches,c.effect,c.weather,c.weatherOpacity,c.grain,c.vignette,c.ambient,c.ambientAmount,c.ocean,shore,c.coastline,c.compass,c.rose,
    c.frame,c.mapHeading,c.scaleBar,c.scale,c.unit,c.tablePreview,c.ghost,c.floor,c.hideRoofs,
    c.sheets,c.legend,c.legendPoint,c.legendNames])
}
// Split hit testing spatially without changing reverse paint order. Large
// polygons may span many buckets, so cap the subdivision at 16 × 16.
function picker(items:Item[],chart:Chart){
  const sorted=items.slice().sort((a,b)=>a.rank-b.rank).reverse()
  if(sorted.length<256)return (_p:Point)=>sorted
  const side=Math.min(16,Math.ceil(Math.sqrt(items.length/20)))
  const buckets=Array.from({length:side*side},()=>[] as Item[])
  const cell=(x:number,span:number)=>Math.max(0,Math.min(side-1,Math.floor(side*x/span)))
  for(const item of sorted){
    const [l,t,r,b]=item.b
    // Include a neighbour for pointer tolerance near bucket boundaries.
    const x0=Math.max(0,cell(l,chart.cols)-1),x1=Math.min(side-1,cell(r,chart.cols)+1)
    const y0=Math.max(0,cell(t,chart.rows)-1),y1=Math.min(side-1,cell(b,chart.rows)+1)
    for(let y=y0;y<=y1;y++)for(let x=x0;x<=x1;x++)buckets[y*side+x].push(item)
  }
  return ([x,y]:Point)=>buckets[cell(y,chart.rows)*side+cell(x,chart.cols)]
}
// Cache pixels, not SVG documents. One extra pixel per side supplies the
// bilinear sampling footprint at fractional camera offsets.
async function raster(chart:Chart,background:string,step:number,x:number,y:number,scale:number,shore:boolean){
  const pictures=picturesReady(chart.shapes,shore?['sea','heath']:[])
  if(pictures)await pictures
  const edge=tile+2,view=[x*tile-1,y*tile-1,edge,edge].map(n=>n/scale)
  const svg=render(chart,true,background,step,false,shore?{box:[view[0],view[1],view[0]+view[2],view[1]+view[3]],step:2.5/scale}:undefined).replace(/width="[^"]+" height="[^"]+" viewBox="[^"]+"/,
    'width="'+edge+'" height="'+edge+'" viewBox="'+view.join(' ')+'"')
  const image=new Image(),url=URL.createObjectURL(new Blob([svg],{type:'image/svg+xml'}))
  try{
    image.src=url
    await image.decode()
    const result=document.createElement('canvas')
    result.width=result.height=edge
    result.getContext('2d')!.drawImage(image,0,0)
    return result
  }finally{URL.revokeObjectURL(url)}
}

export function surface(stage:HTMLElement){
  const canvas=document.createElement('canvas'),ctx=canvas.getContext('2d')!
  canvas.style.cssText='position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);pointer-events:none'
  canvas.setAttribute('aria-hidden','true')
  stage.prepend(canvas)
  const overlay=stage.querySelector('svg')
  if(overlay)overlay.style.position='relative'
  const cache=new Map<string,Tile>()
  let source:Shape[]|undefined,sheets:Chart['sheets']
  let selected=new Set<string>(),items:Item[]=[],order:(p:Point)=>Item[]=()=>[],epoch=0,revision='',tolerance=0
  let generation=0,lights:Item[]=[],viewKey='',rendered=0
  let last:{tiles:ReadyTile[],scale:number}|undefined
  let repaint=()=>{},resize=()=>{}
  const observer=new ResizeObserver(()=>{if(!stage.isConnected)observer.disconnect();else resize()})
  observer.observe(stage)
  function find(p:Point,allow:(s:Shape)=>boolean){
    const blocked=new Set<number>(),t=tolerance
    const box:Box=[p[0]-t,p[1]-t,p[0]+t,p[1]+t]
    for(const {s,b,rank} of order(p)){
      if(!intersects(b,box))continue
      const cut=s.kind==='cutout'||s.kind==='erase'
      if(blocked.has(rank)||!cut&&!allow(s))continue
      if(!hitShape(s,p,cut?0:t,ctx))continue
      if(cut){if((s.opacity??1)===1)blocked.add(rank);continue}
      return s
    }
  }
  // The chart may hold only the marks near the view, so whoever knows the whole map says whether it has a painted coast.
  function draw(chart:Chart,box:Box,background:string,step:number,key:string,immutable=false,shore=hasShore(chart)){
    const request=++epoch
    resize=()=>draw(chart,box,background,step,key,immutable,shore)
    const [l,t,r,b]=box,w=r-l,h=b-t
    const css=Math.min(stage.clientWidth/w,stage.clientHeight/h)
    if(!(css>0))return
    const px=Math.min(window.devicePixelRatio||1,4096/(w*css),4096/(h*css),Math.sqrt(6400000/(w*h))/css)
    const width=Math.round(w*css*px),height=Math.round(h*css*px)
    const scale=2**(Math.ceil(4*Math.log2(css*px))/4)
    canvas.style.width=w*css+'px';canvas.style.height=h*css+'px'
    const rev=backdrop(chart,background,step,shore)
    const reset=revision!==rev||!immutable&&(key!==viewKey||sheets!==chart.sheets)
    if(reset)cache.clear()
    if(reset||key!==viewKey){
      last=undefined
      repaint=()=>{}
      ctx.clearRect(0,0,canvas.width,canvas.height)
    }
    if(reset||source!==chart.shapes||sheets!==chart.sheets||key!==viewKey){
      revision=rev;viewKey=key
      generation++
      source=chart.shapes;sheets=chart.sheets
      items=prepare(chart,shore)
      order=picker(items,chart)
      lights=items.filter(o=>o.s.kind==='light'&&o.s.radius)
      canvas.dataset.count=String(items.length)
      canvas.dataset.kinds=[...new Set(items.map(({s})=>s.kind))].join(' ')
    }
    tolerance=3/css
    canvas.dataset.center=find([(l+r)/2,(t+b)/2],()=>true)?.kind??''
    canvas.dataset.ready='false'
    const jobs:Promise<ReadyTile>[]=[],ready:ReadyTile[]=[]
    const capacity=Math.max(16,Math.min(56,Math.ceil(width*height/(tile*tile))*3))
    for(let y=Math.floor(t*scale/tile);y<Math.ceil(b*scale/tile);y++){
      for(let x=Math.floor(l*scale/tile);x<Math.ceil(r*scale/tile);x++){
        const id=[scale,x,y].join(':')
        let cached=cache.get(id)
        if(!cached||cached.generation!==generation){
          const rect:Box=[(x*tile-2)/scale,(y*tile-2)/scale,((x+1)*tile+2)/scale,((y+1)*tile+2)/scale]
          const lit=lights.some(o=>intersects(o.b,rect))
          const shapes=items.filter(o=>intersects(o.far,rect)||lit&&['wall','door','room','window','cave'].includes(o.s.kind)).map(o=>o.s)
          // Compare ordered immutable marks. A newly exposed tile edge can
          // acquire objects which were absent from the previous overscan.
          const previous=cached?.shapes
          if(cached&&previous&&previous.length===shapes.length&&previous.every((s,i)=>s===shapes[i])){
            cached.generation=generation
          }else{
            const job=raster({...chart,shapes},background,step,x,y,scale,shore)
            rendered++
            const entry:Tile={job,shapes,generation}
            cached=entry
            job.then(image=>{entry.image=image},()=>{})
            job.catch(()=>{if(cache.get(id)?.job===job)cache.delete(id)})
          }
        }
        cache.delete(id);cache.set(id,cached)
        while(cache.size>capacity)cache.delete(cache.keys().next().value!)
        if(cached.image)ready.push({x,y,image:cached.image})
        else jobs.push(cached.job.then(image=>({x,y,image})))
      }
    }
    canvas.dataset.rasters=String(rendered)
    function present(tiles:ReadyTile[],density:number){
      if(canvas.width!==width)canvas.width=width
      if(canvas.height!==height)canvas.height=height
      const sx=width/w,sy=height/h
      repaint=()=>{
        ctx.clearRect(0,0,width,height)
        for(const {x,y,image} of tiles){
          const left=(x*tile/density-l)*sx,top=(y*tile/density-t)*sy
          const tw=tile*sx/density,th=tile*sy/density
          ctx.save();ctx.beginPath()
          ctx.rect(Math.round(left),Math.round(top),Math.round(left+tw)-Math.round(left),Math.round(top+th)-Math.round(top))
          ctx.clip()
          ctx.drawImage(image,left-sx/density,top-sy/density,tw+2*sx/density,th+2*sy/density)
          ctx.restore()
        }
        if(!selected.size)return
        ctx.save()
        for(const {s,b:[x,y,u,v]} of items){
          if(!selected.has(s.id))continue
          const rect=[(x-l)*sx,(y-t)*sy,(u-x)*sx,(v-y)*sy] as Box
          ctx.strokeStyle='#fff4c9';ctx.lineWidth=3*px;ctx.strokeRect(...rect)
          ctx.strokeStyle='#a53b17';ctx.lineWidth=1.5*px;ctx.strokeRect(...rect)
        }
        ctx.restore()
      }
      repaint()
    }
    // Keep the map under the cursor while an exposed strip decodes.
    // Never use stale tiles for a visibility, layer or revision change.
    if(jobs.length){
      if(last)present(last.tiles,last.scale)
      else if(ready.length)present(ready,scale)
    }
    const finish=(tiles:ReadyTile[])=>{
      if(request!==epoch)return
      last={tiles,scale}
      present(tiles,scale)
      canvas.dataset.ready='true'
    }
    if(!jobs.length)return finish(ready)
    Promise.all(jobs).then(tiles=>finish(ready.concat(tiles))).catch(error=>{
      if(request!==epoch)return
      canvas.dataset.ready='error'
      console.error('Atlas raster failed',error)
    })
  }
  return {draw,pick:(p:Point,allow:(s:Shape)=>boolean)=>find(p,allow)?.id??'',
    highlight(ids:Set<string>){
      if(selected.size===ids.size&&[...ids].every(id=>selected.has(id)))return
      selected=new Set(ids);repaint()
    }}
}
