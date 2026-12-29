import {groundKinds,render} from './render.ts'
import {ready as picturesReady} from './pictures.ts'
import {bounds,smoothPath} from './geometry.ts'
import {hasShore,inShore,shoreReach} from './shore.ts'
import type {Chart,Point,Shape} from './model.ts'
import {cityLayer,type Hit} from './city/layer.ts'

type Box=[number,number,number,number]
// Light and ripples around a coast reach further than the mark itself: `far` is the part of the map that it changes.
type Item={s:Shape,b:Box,far:Box,rank:number}
const widths:Record<string,number>={wall:.32,road:.25,street:.63,river:.18,border:.09,rampart:.52,corridor:1.18}
const brushes=['paint','erase','cutout','coast']
const areas=['land','biome','region']
/** Whether a map has painted land or cuts, which puts all of its land below everything else. */
export const isBrushed=(shapes:Shape[])=>shapes.some(s=>brushes.includes(s.kind))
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
  // An open line only encloses ground by accident. It is hit on the line, never inside it.
  return polygon&&inside
}

function prepare(chart:Chart,shore:boolean,brushed:boolean){
  const sheets=new Map((chart.sheets??[]).map((layer,i)=>[layer.id,{...layer,order:i+1}]))
  const items:Item[]=[],reach=shore?shoreReach(chart):0
  for(const s of chart.shapes){
    const sheet=sheets.get(s.layer||'')
    if(sheet?.hidden||sheet?.opacity===0||s.opacity===0)continue
    const k=s.kind,free=!!sheet?.free&&!groundKinds.has(s.kind),band=(sheet?.order??0)*32+(sheet?.free?0:Math.max(0,Math.round(-Math.log2(s.detail||1)/3)))
    const z=k==='coast'||k==='cutout'||k==='land'&&brushed?0:k==='paint'||k==='erase'?1:free?4:
      areas.includes(k)||k in widths&&k!=='corridor'?2:k==='room'||k==='corridor'?3:k==='label'?5:4
    const b=bounds(s)
    items.push({s,b,far:reach&&inShore(chart,s)?[b[0]-reach,b[1]-reach,b[2]+reach,b[3]+reach]:b,rank:k==='fog'?Infinity:band*8+z})
  }
  return items
}

const tile=512
// A tile knows the marks it shows, and the look of the map (see draw) that it was last seen to agree with.
type Tile={id:string,x:number,y:number,scale:number,step:number,shapes:Shape[],generation:number,look:string,busy?:boolean,image?:HTMLCanvasElement}
type View={chart:Chart,box:Box,background:string,step:number,shore:boolean,brushed:boolean,look:string,scale:number,width:number,height:number,px:number}
// Only chart-wide pixels invalidate every tile. Marks, including private
// marks and ghosted floors, are checked by ordered identity per tile below.
function backdrop(c:Chart,background:string,shore:boolean){
  return JSON.stringify([background,c.cols,c.rows,c.background,c.grid,c.gridColor,
    c.gridType,c.gridOpacity,c.styleId,c.swatches,c.effect,c.weather,c.weatherOpacity,c.grain,c.vignette,c.ambient,c.ambientAmount,c.ocean,shore,c.coastline,c.compass,c.rose,
    c.frame,c.mapHeading,c.scaleBar,c.scale,c.unit,c.tablePreview,c.ghost,c.floor,c.hideRoofs,
    c.sheets,c.legend,c.legendPoint,c.legendNames,!!town(c)])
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
const town=(chart:Chart)=>(chart.floor??0)?undefined:chart.city
// Cache pixels, not SVG documents. One extra pixel per side supplies the
// bilinear sampling footprint at fractional camera offsets.
// Tiles that are wanted together share one drawing, so that outlines are read, pictures decoded and coasts traced once.
async function sheet(tiles:Tile[],marks:Shape[],{chart,background,shore,brushed}:Pick<View,'chart'|'background'|'shore'|'brushed'>){
  const [{scale,step}]=tiles,bare=!marks.length&&!!town(chart)&&!chart.grid&&(chart.frame??'None')==='None'&&(chart.weather??'None')==='None'&&
    !(chart.compass||chart.scaleBar||chart.mapHeading||chart.legend||chart.ambient||chart.grain||chart.vignette)&&(chart.effect??'none')==='none'
  if(bare)return ()=>{const nothing=document.createElement('canvas');nothing.width=nothing.height=1;return nothing}
  const xs=tiles.map(t=>t.x),ys=tiles.map(t=>t.y),x=Math.min(...xs),y=Math.min(...ys)
  const w=(Math.max(...xs)-x+1)*tile+2,h=(Math.max(...ys)-y+1)*tile+2
  const view=[x*tile-1,y*tile-1,w,h].map(n=>n/scale),box:Box=[view[0],view[1],view[0]+view[2],view[1]+view[3]]
  // A drawn town has its own picture below this one.
  const svg=render({...chart,city:undefined,shapes:marks},true,background,step,!!town(chart),shore?{box,step:2.5/scale}:undefined,box,brushed).replace(/width="[^"]+" height="[^"]+" viewBox="[^"]+"/,
    'width="'+w+'" height="'+h+'" viewBox="'+view.join(' ')+'"')
  const image=new Image(),url=URL.createObjectURL(new Blob([svg],{type:'image/svg+xml'}))
  try{
    image.src=url
    // A browser that is short of memory for a moment refuses a drawing that it takes a little later.
    await image.decode().catch(async()=>{
      await new Promise(done=>setTimeout(done,150))
      image.src='';image.src=url
      await image.decode()
    })
  }finally{URL.revokeObjectURL(url)}
  return (t:Tile)=>{
    const result=document.createElement('canvas')
    result.width=result.height=tile+2
    result.getContext('2d')!.drawImage(image,(x-t.x)*tile,(y-t.y)*tile)
    return result
  }
}

/** With `calm`, for a phone, nothing is drawn afresh while the map moves: the picture that is there follows the fingers, and
 *  becomes sharp when they rest. Two pixels to a point are enough there, and half the work of three. `paints` says whether
 *  a drawn town may show its painted look. */
export function surface(stage:HTMLElement,calm=false,paints=!calm){
  const canvas=document.createElement('canvas'),ctx=canvas.getContext('2d')!
  canvas.style.cssText='position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);pointer-events:none'
  canvas.setAttribute('aria-hidden','true')
  stage.prepend(canvas)
  const overlay=stage.querySelector('svg')
  if(overlay)overlay.style.position='relative'
  const cache=new Map<string,Tile>()
  let source:Shape[]|undefined,sheets:Chart['sheets']
  let selected=new Set<string>(),items:Item[]=[],order:(p:Point)=>Item[]=()=>[],revision='',tolerance=0
  let generation=0,lights:Item[]=[],viewKey='',rendered=0
  // What is asked for now, the size and look that was last sharp, and a small picture of the whole map to fall back on.
  let view:View|undefined,sharp:{scale:number,look:string,tiles:Tile[]}|undefined,whole:{look:string,image:HTMLCanvasElement}|undefined
  let running=0,zoomed=-Infinity,waiting:ReturnType<typeof setTimeout>|undefined
  let repaint=()=>{},resize=()=>{},city:ReturnType<typeof cityLayer>|undefined
  const moving=()=>calm&&!!whole&&whole.look===view?.look&&performance.now()-zoomed<120
  const observer=new ResizeObserver(()=>{if(stage.isConnected)return resize();observer.disconnect();city?.remove();city=undefined})
  observer.observe(stage)
  // `reach` widens the search, in steps of the usual 3 pixels: a finger is less exact than a mouse.
  function find(p:Point,allow:(s:Shape)=>boolean,reach=1){
    const blocked=new Set<number>(),t=tolerance*reach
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
  // The key names everything that decides which marks are drawn. The look leaves out what follows from the zoom alone: while
  // it stays the same, tiles of another size may stand in until the right ones are there.
  function draw(chart:Chart,box:Box,background:string,step:number,key:string,immutable=false,shore=hasShore(chart),look=key,brushed=isBrushed(chart.shapes)){
    resize=()=>draw(chart,box,background,step,key,immutable,shore,look,brushed)
    const [l,t,r,b]=box,w=r-l,h=b-t
    const css=Math.min(stage.clientWidth/w,stage.clientHeight/h)
    if(!(css>0))return
    const px=Math.min(window.devicePixelRatio||1,calm?2:Infinity,4096/(w*css),4096/(h*css),Math.sqrt(6400000/(w*h))/css)
    const width=Math.round(w*css*px),height=Math.round(h*css*px)
    const scale=2**(Math.ceil(4*Math.log2(css*px))/4)
    canvas.style.width=w*css+'px';canvas.style.height=h*css+'px'
    if(town(chart))(city??=cityLayer(stage,calm,paints)).draw(chart,box,css,width,height,px)
    else if(city){city.remove();city=undefined}
    const rev=backdrop(chart,background,shore)
    const reset=revision!==rev||!immutable&&(key!==viewKey||sheets!==chart.sheets)
    if(reset){cache.clear();sharp=whole=undefined}
    if(reset||look!==view?.look){
      repaint=()=>{}
      ctx.clearRect(0,0,canvas.width,canvas.height)
    }
    if(reset||source!==chart.shapes||sheets!==chart.sheets||key!==viewKey){
      revision=rev;viewKey=key
      generation++
      source=chart.shapes;sheets=chart.sheets
      items=prepare(chart,shore,brushed)
      order=picker(items,chart)
      lights=items.filter(o=>o.s.kind==='light'&&o.s.radius)
      canvas.dataset.count=String(items.length)
      canvas.dataset.kinds=[...new Set(items.map(({s})=>s.kind))].join(' ')
    }
    if(view&&(view.scale!==scale||Math.abs(view.box[2]-view.box[0]-w)>w*1e-6||calm&&String(view.box)!==String(box)))zoomed=performance.now()
    view={chart,box,background,step:chart.grid?step:0,shore,brushed,look,scale,width,height,px}
    tolerance=3/css
    canvas.dataset.center=find([(l+r)/2,(t+b)/2],()=>true)?.kind??''
    advance()
  }
  /** The tiles of the view. Those with the same marks as before keep their pixels. */
  function collect({chart:{cols,rows},box,step,look,scale,width,height}:View){
    // A view can be larger than the map. There is nothing to draw beside it.
    const l=Math.max(0,box[0]),t=Math.max(0,box[1]),r=Math.min(cols,box[2]),b=Math.min(rows,box[3])
    const tiles:Tile[]=[],capacity=Math.max(16,Math.min(56,Math.ceil(width*height/(tile*tile))*3))
    for(let y=Math.floor(t*scale/tile);y<Math.ceil(b*scale/tile);y++){
      for(let x=Math.floor(l*scale/tile);x<Math.ceil(r*scale/tile);x++){
        const id=[scale,step,x,y].join(':')
        let cached=cache.get(id)
        if(!cached||cached.generation!==generation){
          const rect:Box=[(x*tile-2)/scale,(y*tile-2)/scale,((x+1)*tile+2)/scale,((y+1)*tile+2)/scale]
          const lit=lights.some(o=>intersects(o.b,rect))
          const shapes=items.filter(o=>intersects(o.far,rect)||lit&&['wall','door','room','window','cave'].includes(o.s.kind)).map(o=>o.s)
          // Compare ordered immutable marks. A newly exposed tile edge can
          // acquire objects which were absent from the previous overscan.
          const previous=cached?.shapes
          if(cached&&previous&&previous.length===shapes.length&&previous.every((s,i)=>s===shapes[i])){
            cached.generation=generation;cached.look=look
          }else cached={id,x,y,scale,step,shapes,generation,look}
        }
        cache.delete(id);cache.set(id,cached)
        tiles.push(cached)
      }
    }
    // Sizes that a zoom only passed have no picture, so they go before anything that can still be shown.
    const most=Math.max(capacity,tiles.length),now=new Set(tiles)
    for(const pictured of [false,true])for(const [id,t] of cache){
      if(cache.size<=most)break
      if(!t.busy&&!now.has(t)&&!!t.image===pictured)cache.delete(id)
    }
    return tiles
  }
  function present({chart,box:[l,t,r,b],width,height,px}:View,tiles:Tile[],below?:HTMLCanvasElement){
    if(canvas.width!==width)canvas.width=width
    if(canvas.height!==height)canvas.height=height
    const sx=width/(r-l),sy=height/(b-t)
    repaint=()=>{
      ctx.clearRect(0,0,width,height)
      // Beside the map there is no fog, so what sticks out over its edge would tell the players what the fog hides.
      const wide=l<0||t<0||r>chart.cols||b>chart.rows
      if(wide){ctx.save();ctx.beginPath();ctx.rect(-l*sx,-t*sy,chart.cols*sx,chart.rows*sy);ctx.clip()}
      if(below)ctx.drawImage(below,-l*sx,-t*sy,chart.cols*sx,chart.rows*sy)
      for(const {x,y,scale,image} of tiles){
        const left=(x*tile/scale-l)*sx,top=(y*tile/scale-t)*sy
        const tw=tile*sx/scale,th=tile*sy/scale
        if(!image||left>=width||top>=height||left+tw<=0||top+th<=0)continue
        ctx.save();ctx.beginPath()
        ctx.rect(Math.round(left),Math.round(top),Math.round(left+tw)-Math.round(left),Math.round(top+th)-Math.round(top))
        ctx.clip()
        ctx.drawImage(image,left-sx/scale,top-sy/scale,tw+2*sx/scale,th+2*sy/scale)
        ctx.restore()
      }
      if(wide)ctx.restore()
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
  // Keep a small picture of the whole map, so that zooming out never uncovers empty paper.
  function remember({chart:{cols,rows},box:[l,t,r,b],look}:View){
    if(whole?.look===look||l>0||t>0||r<cols||b<rows)return
    const image=document.createElement('canvas'),scale=1024/Math.max(cols,rows)
    image.width=Math.round(cols*scale);image.height=Math.round(rows*scale)
    const sx=canvas.width/(r-l),sy=canvas.height/(b-t)
    image.getContext('2d')!.drawImage(canvas,-l*sx,-t*sy,cols*sx,rows*sy,0,0,image.width,image.height)
    whole={look,image}
  }
  /** Draw the small picture of the whole map for a view that opens zoomed in. The chart holds all marks of zoom 1. */
  async function cover(chart:Chart,background:string,step:number,shore:boolean,look:string,brushed:boolean){
    const {cols,rows}=chart,scale=2*tile/Math.max(cols,rows),tiles:Tile[]=[]
    const marks=prepare(chart,shore,brushed).map(o=>o.s),wanted=()=>view?.look===look&&whole?.look!==look&&stage.isConnected
    for(let y=0;y*tile<rows*scale;y++)for(let x=0;x*tile<cols*scale;x++)tiles.push({id:'',x,y,scale,step:chart.grid?step:0,shapes:[],generation,look})
    await picturesReady(marks,shore?['sea','heath']:[])
    if(!wanted())return
    const cut=await sheet(tiles,marks,{chart,background,shore,brushed})
    if(!wanted())return
    const image=document.createElement('canvas'),onto=image.getContext('2d')!
    image.width=Math.round(cols*scale);image.height=Math.round(rows*scale)
    for(const t of tiles)onto.drawImage(cut(t),t.x*tile-1,t.y*tile-1)
    whole={look,image};advance()
  }
  /** Show the best there is for the view, and see to it that what is missing gets drawn. */
  function advance(){
    if(!view||stage.isConnected===false)return
    const now=view,{look,scale}=now,tiles=collect(now)
    canvas.dataset.rasters=String(rendered)
    clearTimeout(waiting)
    if(tiles.every(t=>t.image)){
      present(now,tiles)
      // The highlight of a selection does not belong in it.
      if(!selected.size)remember(now)
      sharp={scale,look,tiles}
      canvas.dataset.ready='true'
      return
    }
    canvas.dataset.ready='false'
    // Keep the map under the cursor while tiles are drawn, the coarsest at the bottom.
    // Never use stale tiles for a visibility, layer or revision change.
    const spare=[...new Set([...sharp?.tiles??[],...cache.values()])].filter(t=>t.image&&t.look===look&&!tiles.includes(t)).sort((a,b)=>a.scale-b.scale)
    if(spare.length||whole?.look===look||tiles.some(t=>t.image))
      present(now,[...spare,...tiles],whole?.look===look?whole.image:undefined)
    const missing=tiles.filter(t=>!t.image&&!t.busy)
    if(!missing.length)return
    // While the zoom is still moving, a size that is about to pass is not worth drawing. Do draw when the picture on
    // screen has been enlarged or reduced too far. The end of a drawing comes back here for what is wanted by then.
    const rest=zoomed+120-performance.now(),off=sharp?.look===look?Math.abs(Math.log2(scale/sharp.scale)):Infinity
    // Zooming out without a picture of the whole map uncovers bare paper, so that gets less time.
    if(rest>0&&(moving()||off<=(scale>=(sharp?.scale??0)||whole?.look===look?2:.5))){waiting=setTimeout(advance,rest);return}
    if(running>(off<Infinity&&off>0?0:1))return
    void work(missing,now)
  }
  // A tile of a size just passed still serves until the right one is there.
  const useful=(t:Tile)=>cache.get(t.id)===t&&view?.look===t.look&&Math.abs(Math.log2(view.scale/t.scale))<=1
  async function work(tiles:Tile[],from:View){
    const wanted=new Set(tiles.flatMap(t=>t.shapes)),marks=items.filter(o=>wanted.has(o.s)).map(o=>o.s)
    running++
    for(const t of tiles)t.busy=true
    let failed=false
    try{
      const pictures=picturesReady(marks,from.shore?['sea','heath']:[])
      if(pictures)await pictures
      const still=async()=>{while(moving()&&stage.isConnected)await new Promise(done=>setTimeout(done,60))}
      if(calm)await still()
      if(tiles.some(useful)){
        rendered+=tiles.length
        canvas.dataset.rasters=String(rendered)
        const cut=await sheet(tiles,marks,from)
        let since=performance.now()
        for(const t of tiles){
          if(calm)await still()
          if(!useful(t))continue
          t.image=cut(t)
          // Leave room for the frames of a pan or zoom between two tiles.
          if(performance.now()-since>8){await new Promise(done=>setTimeout(done));since=performance.now()}
        }
        const [{scale,look}]=tiles
        if(scale!==view?.scale&&look===view?.look&&tiles.every(t=>t.image))sharp={scale,look,tiles}
      }
    }catch(error){
      failed=tiles.some(useful)
      if(failed){
        canvas.dataset.ready='error'
        console.error('Atlas raster failed',error)
      }
    }
    running--
    for(const t of tiles)t.busy=false
    if(!failed&&canvas.dataset.ready==='false')advance()
  }
  return {draw,cover,paints,place:(p:Point,reach=0):Hit|undefined=>city?.pick(p,tolerance*reach),choose:(ids:Iterable<string>)=>city?.select(ids),pick:(p:Point,allow:(s:Shape)=>boolean,reach?:number)=>find(p,allow,reach)?.id??'',
    highlight(ids:Set<string>){
      if(selected.size===ids.size&&[...ids].every(id=>selected.has(id)))return
      selected=new Set(ids);repaint()
    }}
}
