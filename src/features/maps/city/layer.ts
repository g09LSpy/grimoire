// Shows a town at any zoom. The picture is cut into tiles of a fixed size, each scale twice as fine as the one before.
// While a tile is being painted, the nearest scale that is ready stands in for it, so the map is never blank and never waits.
import type {Chart,Point} from '../model.ts'
import {picture,ready} from '../pictures.ts'
import {projector} from '../geometry.ts'
import {around,paintStamps,paintTile,scene,round3,type Picture,type Scene} from './paint.ts'
import {boxOf,corners,feetPerCell,grow,houseBox,inside,meets,type Block,type Box,type House,type Name,type Plan,type Stamp} from './plan.ts'
import {isPainted,lightOf,lights,playLight,watchLight,type Light} from './painting.ts'
import type {View} from './painted/view.ts'
import {drawRibbon} from './painted/ribbon.ts'

const size=512
/** The painted look shows a place at height z this much of z further up: the same number as in painted/mesh.ts. */
const LEAN=.42
type Tile={id:string,level:number,x:number,y:number,image?:HTMLCanvasElement,stale?:boolean,used:number}
type Look={box:Box,css:number,px:number,width:number,height:number}
export type Hit={kind:'house',item:House}|{kind:'stamp',item:Stamp}

// Pictures are shared by every map that is opened.
const images=new Map<string,HTMLImageElement>()
async function fetchImage(id:string){
  if(images.has(id))return
  await ready([{skin:id}],[])
  const url=picture(id)
  if(!url)return
  const image=new Image()
  image.src=url
  await image.decode().catch(()=>{})
  if(image.width)images.set(id,image)
}
const groundsOf=(plan:Plan)=>[...new Set([plan.base,...plan.areas.map(a=>a.k),...plan.cliffs.length?['rock','flagstone']:[],
  ...plan.walls.length?['flagstone']:[],...plan.roads.length?['cobble','dirt','flagstone']:[],'grass'])].filter(k=>k!=='field'&&k!=='garden'&&k!=='plain') as string[]

/** Which names are worth reading at this many pixels to a foot, and how they are written. */
const lettering={
  city:{from:0,to:.5,size:34,font:'Fell',weight:400,ink:'#3a1f16',space:3,order:0,caps:false},
  district:{from:.075,to:1.5,size:19,font:'Fell',weight:400,ink:'#54201a',space:2.2,order:1,caps:true},
  water:{from:.075,to:9,size:17,font:'Fell',weight:400,ink:'#1d4a5c',space:3,order:2,caps:false},
  place:{from:.17,to:99,size:14.5,font:'Fell',weight:400,ink:'#2b1712',space:.4,order:3,caps:false},
  street:{from:.62,to:99,size:12.5,font:'Fell',weight:400,ink:'#5a4330',space:1.1,order:5,caps:false},
  small:{from:1.05,to:99,size:12.5,font:'Fell',weight:400,ink:'#33211a',space:.3,order:4,caps:false}
} as const

/** `paints` says whether the painted look may be used. Without a graphics card, or when that fails, every town is drawn. */
export function cityLayer(stage:HTMLElement,calm=false,paints=false){
  const tiles=document.createElement('canvas'),names=document.createElement('canvas')
  for(const c of [tiles,names]){
    c.style.cssText='position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);pointer-events:none'
    c.setAttribute('aria-hidden','true')
  }
  tiles.className='city-ground';names.className='city-names'
  stage.prepend(tiles)
  stage.append(names)
  const x=tiles.getContext('2d')!,n=names.getContext('2d')!,cache=new Map<string,Tile>()
  // A tile takes a megabyte. A phone gets fewer.
  const most=calm?72:200
  let plan:Plan|undefined,made:Scene|undefined,chart:Chart|undefined,look:Look|undefined,clock=0,raf=0,moved=-Infinity,arts='',chosen=new Set<string>(),gone=false,rough=false
  // The painted look: its painter comes in when it is first needed. `tried` keeps a failure from being repeated.
  let view:View|undefined,tried=false,asking=false,light:Light='day',mode:'drawn'|'waiting'|'painted'='drawn'
  const lamp=document.createElement('div')
  lamp.className='town-light';lamp.hidden=true;lamp.setAttribute('role','group');lamp.setAttribute('aria-label','Light')
  lamp.innerHTML=lights.map(l=>`<button type="button" data-light="${l}">${l[0].toUpperCase()+l.slice(1)}</button>`).join('')
  // The stage takes every press to draw or to drag.
  for(const name of ['pointerdown','pointermove','pointerup','wheel','dblclick','contextmenu','keydown'])lamp.addEventListener(name,ev=>{if((ev as KeyboardEvent).key!=='Escape')ev.stopPropagation()})
  lamp.onclick=ev=>{const l=(ev.target as Element).closest<HTMLElement>('[data-light]')?.dataset.light;if(l)playLight(l as Light);ev.stopPropagation()}
  stage.append(lamp)
  const stale=()=>{for(const t of cache.values())t.stale=true}
  /** From here on the map is drawn. */
  function giveUp(error:unknown){console.error('This town cannot be painted',error);view?.free();view=undefined;tried=true;mode='drawn';stale()}
  /** Which look the map has now. While the painter gets ready, a rough drawn map stands in. */
  function choose(){
    const wants=paints&&!!plan&&isPainted(plan),before=mode,shone=light
    if(wants&&!view&&!tried&&!asking){
      asking=true
      void import('./painted/view.ts').then(m=>{if(!gone)view=m.openView(()=>{mode='drawn';stale();if(look)show();wake()})}).catch(()=>{}).finally(()=>{tried=true;asking=false;if(!gone)wake()})
    }
    light=plan?lightOf(plan):'day'
    const state=!wants?'no':view?view.state(plan!,light):asking?'wait':'no'
    mode=state==='wait'?'waiting':state==='ready'?'painted':'drawn'
    if(mode==='painted')try{if(view!.load(plan!,feetPerCell(chart!),chart!.cols,chart!.rows))stale()}catch(error){giveUp(error)}
    // Another light keeps the town in view while its shaders are made.
    if(before==='painted'&&mode==='waiting'&&view?.live){mode='painted';light=shone;wake()}
    else if((mode==='painted')!==(before==='painted')||mode==='painted'&&light!==shone)stale()
    tiles.dataset.look=mode
    lamp.hidden=mode!=='painted'
    for(const b of lamp.querySelectorAll<HTMLElement>('button'))b.setAttribute('aria-pressed',String(b.dataset.light===(plan?lightOf(plan):'')))
  }
  const unwatch=watchLight(()=>{if(plan&&isPainted(plan))wake()})
  const levels=()=>{const span=Math.max(chart!.cols,chart!.rows);return {least:Math.floor(Math.log2(size*(calm?1.5:2)/span)),most:Math.ceil(Math.log2(9*feetPerCell(chart!)))}}

  function adopt(next:Chart){
    const fresh=next.city!,feet=feetPerCell(next),before=plan
    chart=next
    if(fresh===before&&made?.feet===feet)return
    plan=fresh
    made=scene(fresh,feet,id=>images.get(id) as Picture|undefined,id=>images.get(id) as Picture|undefined)
    if(!before||made.feet!==feet||isPainted(before)!==isPainted(fresh)||before.base!==fresh.base||before.tint!==fresh.tint||before.sun!==fresh.sun||before.looks!==fresh.looks)for(const t of cache.values())t.stale=true
    else for(const box of changes(before,fresh,feet))for(const t of cache.values())if(meets(cover(t),box))t.stale=true
    const wanted=[...groundsOf(fresh),...new Set(fresh.stamps.map(s=>s.art))].filter(id=>!images.has(id)),key=wanted.join()
    if(wanted.length&&key!==arts){
      arts=key
      void Promise.all(wanted.map(fetchImage)).then(()=>{for(const t of cache.values())t.stale=true;wake()})
    }
  }
  const cover=({level,x,y}:Tile):Box=>{const w=size/2**level;return [x*w,y*w,(x+1)*w,(y+1)*w]}

  function draw(next:Chart,box:Box,css:number,width:number,height:number,px:number){
    if(look&&(look.css!==css||String(look.box)!==String(box)))moved=performance.now()
    adopt(next);choose()
    look={box,css,px,width,height}
    for(const c of [tiles,names]){
      if(c.width!==width)c.width=width
      if(c.height!==height)c.height=height
      c.style.width=(box[2]-box[0])*css+'px';c.style.height=(box[3]-box[1])*css+'px'
    }
    show();wake()
  }
  /** The tiles this view wants, at the scale that suits it. */
  function wanted(margin=0){
    const {box,css,px}=look!,{least,most:finest}=levels()
    const level=Math.max(least,Math.min(finest,Math.ceil(Math.log2(css*px)-.06))),w=size/2**level,out:Tile[]=[]
    const l=Math.max(0,Math.floor(box[0]/w)-margin),t=Math.max(0,Math.floor(box[1]/w)-margin)
    const r=Math.min(Math.ceil(chart!.cols/w),Math.ceil(box[2]/w)+margin),b=Math.min(Math.ceil(chart!.rows/w),Math.ceil(box[3]/w)+margin)
    for(let y=t;y<b;y++)for(let u=l;u<r;u++)out.push(tile(level,u,y))
    return out
  }
  function tile(level:number,x:number,y:number){
    const id=level+'/'+x+'/'+y
    let t=cache.get(id)
    if(!t)cache.set(id,t={id,level,x,y,used:0})
    return t
  }
  function show(){
    if(!look||!chart)return
    const {box:[l,t,r,b],width,height}=look,sx=width/(r-l),sy=height/(b-t)
    clock++
    x.fillStyle='#8a8f68';x.clearRect(0,0,width,height)
    // Reducing a picture well takes time that a moving map does not have.
    rough=performance.now()-moved<120
    x.imageSmoothingQuality=rough?'low':'high'
    const put=(o:Tile,[u,v,p,q]:Box=cover(o))=>{
      const w=size/2**o.level,left=Math.round((u-l)*sx),top=Math.round((v-t)*sy),wide=Math.round((p-l)*sx)-left,high=Math.round((q-t)*sy)-top
      x.drawImage(o.image!,(u/w-o.x)*size,(v/w-o.y)*size,(p-u)/w*size,(q-v)/w*size,left,top,wide,high)
      o.used=clock
    }
    x.save();x.beginPath();{
      // Whole pixels inside the edge: half a pixel of town beside the fog would still tell something.
      const left=Math.ceil(-l*sx-.001),top=Math.ceil(-t*sy-.001)
      x.rect(left,top,Math.floor((chart.cols-l)*sx+.001)-left,Math.floor((chart.rows-t)*sy+.001)-top);x.clip()
    }
    let whole=mode!=='waiting'
    for(const o of wanted()){
      if(o.image){put(o);if(o.stale)whole=false;continue}
      whole=false
      // Coarser and larger first, then what a zoom out leaves behind.
      const mine=cover(o)
      let found=false
      for(let up=1;up<14&&!found;up++){
        const p=cache.get((o.level-up)+'/'+(o.x>>up)+'/'+(o.y>>up))
        if(p?.image){put(p,mine);found=true}
      }
      for(const [dx,dy] of [[0,0],[1,0],[0,1],[1,1]]){const c=cache.get((o.level+1)+'/'+(o.x*2+dx)+'/'+(o.y*2+dy));if(c?.image)put(c)}
    }
    x.restore()
    tiles.dataset.ready=String(whole)
    write()
  }

  // Painting happens between frames. A moving map gets a little of the time, a resting one gets most of it.
  function wake(){if(!raf&&!gone)raf=requestAnimationFrame(work)}
  function work(){
    raf=0
    if(!look||!chart||!stage.isConnected)return
    const was=mode
    choose()
    if(was!==mode)show()
    const moving=performance.now()-moved<(calm?140:70),{least}=levels(),start=performance.now()
    const missing=(list:Tile[])=>list.filter(t=>!t.image||t.stale)
    // The whole map at its smallest is what everything else falls back on.
    const ground:Tile[]=[],w=size/2**least
    for(let y=0;y*w<chart.rows;y++)for(let u=0;u*w<chart.cols;u++)ground.push(tile(least,u,y))
    let jobs=missing(ground)
    const {box}=look,mid:Point=[(box[0]+box[2])/2,(box[1]+box[3])/2],far=(t:Tile)=>{const b=cover(t);return Math.hypot((b[0]+b[2])/2-mid[0],(b[1]+b[3])/2-mid[1])}
    if(!jobs.length&&!(calm&&moving)&&mode!=='waiting')jobs=missing(wanted()).sort((a,b)=>Number(!!a.image)-Number(!!b.image)||far(a)-far(b))
    const visible=jobs.length
    if(!jobs.length&&!moving&&mode!=='waiting')jobs=missing(wanted(1)).sort((a,b)=>far(a)-far(b))
    let painted=0
    for(const t of jobs){
      paint(t);painted++
      // The graphics card works on after the call. More tiles than this would pile up there and hold the next frame.
      if(mode==='painted'&&painted>=(moving?1:3))break
      if(performance.now()-start>(moving?5:visible?26:10))break
    }
    // The rough map is there and the shaders are not. The town can be made meanwhile.
    if(!jobs.length&&mode==='waiting')try{view?.prepare(plan!,feetPerCell(chart),chart.cols,chart.rows)}catch(error){giveUp(error);wake()}
    if(painted&&visible||rough&&performance.now()-moved>=120)show()
    trim()
    if(painted<jobs.length||jobs.length&&visible||moving||rough||mode==='waiting')wake()
  }
  function paint(t:Tile){
    const c=t.image??document.createElement('canvas')
    c.width=c.height=size
    const g=c.getContext('2d')!,box=cover(t),scale=2**t.level
    // A graphics card can refuse a shader only now that it is used.
    if(mode==='painted')try{view!.paint(g,box,size,light)}catch(error){giveUp(error);show();wake()}
    if(mode==='painted'){
      if(plan!.stamps.length){g.setTransform(scale,0,0,scale,-box[0]*scale,-box[1]*scale);paintStamps(g,made!,box)}
    }else paintTile(g,made!,{box,scale})
    t.image=c;t.stale=false;t.used=clock
  }
  function trim(){
    const {least}=levels(),full=[...cache.values()].filter(t=>t.image&&t.level!==least)
    for(const [id,t] of cache)if(!t.image&&t.used<clock-2)cache.delete(id)
    if(full.length<=most)return
    full.sort((a,b)=>a.used-b.used)
    for(const t of full.slice(0,full.length-most)){t.image!.width=0;cache.delete(t.id)}
  }

  // Names keep their size on the screen. The important ones choose their place first, and none covers another.
  type Label={/** Only the DM sees it, so it does not look like the others. */dm?:boolean,t:string,k:keyof typeof lettering,p:Point[],below?:number,id:string}
  let labels:{of?:Plan,list:Label[]}={list:[]}
  function listed(){
    if(labels.of===plan)return labels.list
    const list:Label[]=plan!.names.map((o:Name)=>({t:o.t,k:o.k,p:o.p,id:o.id,dm:o.dm}))
    for(const h of plan!.houses)if(h.name){const b=houseBox(h);list.push({t:h.name,k:h.big?'place':'small',p:[[(b[0]+b[2])/2,b[3]]],below:1,id:h.id,dm:h.dm})}
    for(const s of plan!.stamps)if(s.name)list.push({t:s.name,k:s.big===false?'small':'place',p:[[s.x,s.y+s.w*.46]],below:1,id:s.id,dm:s.dm})
    for(const r of plan!.roads)if(r.name)list.push({t:r.name,k:'street',p:round3(r.p),id:r.id})
    labels={of:plan,list:list.sort((a,b)=>lettering[a.k].order-lettering[b.k].order)}
    return labels.list
  }
  function write(){
    const {box:[l,t,r,b],width,height,px,css}=look!,s=width/(r-l),f=css/made!.feet,taken:Box[]=[]
    // The name of the town goes when the whole of it is no longer in view.
    const whole=Math.min(width/px/chart!.cols,height/px/chart!.rows)/made!.feet
    n.clearRect(0,0,width,height)
    outline(s,l,t,px)
    const small=Math.min(1,Math.max(.8,width/px/900))
    n.lineJoin='round';n.textAlign='center';n.textBaseline='alphabetic'
    for(const o of listed()){
      const style=o.dm?{...lettering[o.k],ink:'#6a2a8c'}:lettering[o.k],last=o.k==='city'?whole*2.6:style.to
      if(f<style.from||f>last)continue
      // Names come and go softly at the ends of their range.
      const fade=Math.min(1,style.from?(f/style.from-1)*6+.3:1,last>90?1:(last/f-1)*4+.1)
      const q=style.size*px*small*(o.k==='district'?Math.min(1.5,Math.max(1,f/.16)):1),text=style.caps?o.t.toUpperCase():o.t
      n.font=(o.k==='water'||o.k==='street'?'italic ':'')+q+'px '+style.font+', Georgia, serif'
      const spaced=n as CanvasRenderingContext2D&{letterSpacing?:string}
      spaced.letterSpacing=style.space*px*small+'px'
      const wide=n.measureText(text).width
      n.globalAlpha=Math.max(0,fade)
      if(o.p.length>1){along(text,o.p.map(([u,v])=>[(u-l)*s,(v-t)*s] as Point),q,wide,style,taken,width,height);continue}
      let u=(o.p[0][0]-l)*s,v=(o.p[0][1]-t)*s+(o.below?q*1.15:0)
      const area:Box=[u-wide/2-3*px,v-q,u+wide/2+3*px,v+q*.35]
      if(area[2]<0||area[0]>width||area[3]<0||area[1]>height||taken.some(a=>meets(a,area)))continue
      taken.push(area)
      if(mode==='painted'&&!o.dm&&(o.k==='city'||o.k==='place'))taken.push(ribboned(drawRibbon(n,{text,x:u,y:v-q*.35,size:q*(o.k==='city'?.72:.92)})))
      else halo(text,u,v,q,style.ink)
    }
    n.globalAlpha=1
    veil(s,l,t)
  }
  // What the players have not seen. The marks draw their fog a moment later than a town can be there, and below its names,
  // so a town brings the same fog itself, in the same frame.
  const fog=document.createElement('canvas')
  function veil(s:number,l:number,t:number){
    const marks=chart!.tablePreview?chart!.shapes.filter(o=>o.kind==='fog'||o.kind==='reveal'):[]
    if(!marks.some(o=>o.kind==='fog'))return
    fog.width=names.width;fog.height=names.height
    const f=fog.getContext('2d')!
    f.beginPath();f.rect(-l*s,-t*s,chart!.cols*s,chart!.rows*s);f.clip()
    f.fillStyle='#261b21'
    for(const kind of ['fog','reveal'])for(const o of marks)if(o.kind===kind){
      const [a,b]=o.points[0],[c,d]=o.points.at(-1)!,ring=(o.points.length>2?o.points:[[a,b],[c,b],[c,d],[a,d]] as Point[]).map(projector(o))
      f.globalCompositeOperation=kind==='fog'?'source-over':'destination-out'
      f.beginPath();ring.forEach(([u,v],i)=>i?f.lineTo((u-l)*s,(v-t)*s):f.moveTo((u-l)*s,(v-t)*s));f.closePath();f.fill()
    }
    n.drawImage(fog,0,0)
  }
  const ribboned=([a,b,w,h]:[number,number,number,number]):Box=>[a,b,a+w,b+h]
  function halo(text:string,u:number,v:number,q:number,color:string){
    n.strokeStyle='rgba(252,241,208,.5)';n.lineWidth=q*.42;n.strokeText(text,u,v)
    n.strokeStyle='#faedc8';n.lineWidth=q*.24;n.strokeText(text,u,v)
    n.fillStyle=color;n.fillText(text,u,v)
  }
  /** Letters that follow a river or a street, on the straightest stretch of it that is in view. */
  function along(text:string,p:Point[],q:number,wide:number,style:{ink:string,space:number},taken:Box[],width:number,height:number){
    const at:number[]=[0]
    for(let i=1;i<p.length;i++)at.push(at[i-1]+Math.hypot(p[i][0]-p[i-1][0],p[i][1]-p[i-1][1]))
    const total=at.at(-1)!
    if(total<wide*1.15)return
    const spot=(d:number):[Point,number]=>{
      let i=1
      while(i<p.length-1&&at[i]<d)i++
      const k=(d-at[i-1])/(at[i]-at[i-1]||1),a=p[i-1],b=p[i]
      return [[a[0]+(b[0]-a[0])*k,a[1]+(b[1]-a[1])*k],Math.atan2(b[1]-a[1],b[0]-a[0])]
    }
    let best=-1,least=Infinity
    for(let d=wide*.55;d<=total-wide*.55;d+=Math.max(wide*.2,8)){
      const [m]=spot(d)
      if(m[0]<wide*.3||m[0]>width-wide*.3||m[1]<q*2||m[1]>height-q*2)continue
      const [,a]=spot(d-wide*.45),[,b]=spot(d),[,c]=spot(d+wide*.45),bend=(u:number,v:number)=>Math.abs(Math.atan2(Math.sin(u-v),Math.cos(u-v)))
      const cost=bend(a,b)+bend(b,c)+Math.hypot(m[0]-width/2,m[1]-height/2)/width*.5
      if(cost<least){least=cost;best=d}
    }
    if(best<0||least>1.5)return
    const [first]=spot(best-wide/2),[last]=spot(best+wide/2),back=last[0]<first[0],letters=[...text],boxes:Box[]=[],marks:[string,Point,number][]=[]
    let d=back?best+wide/2:best-wide/2
    for(const letter of letters){
      const w=n.measureText(letter).width,[m,turn]=spot(d+(back?-w/2:w/2)),angle=back?turn+Math.PI:turn
      marks.push([letter,m,angle]);boxes.push([m[0]-q*.5,m[1]-q*.5,m[0]+q*.5,m[1]+q*.5]);d+=back?-w:w
    }
    if(boxes.some(a=>taken.some(o=>meets(o,a))))return
    taken.push(...boxes)
    for(const pass of [0,1,2])for(const [letter,m,angle] of marks){
      n.save();n.translate(...m);n.rotate(angle)
      if(pass===2){n.fillStyle=style.ink;n.fillText(letter,0,q*.3)}
      else{n.strokeStyle=pass?'#faedc8':'rgba(252,241,208,.45)';n.lineWidth=q*(pass?.22:.4);n.strokeText(letter,0,q*.3)}
      n.restore()
    }
  }
  function outline(s:number,l:number,t:number,px:number){
    if(!chosen.size||!plan)return
    const trace=(ring:Point[])=>{
      n.beginPath();ring.forEach(([u,v],i)=>i?n.lineTo((u-l)*s,(v-t)*s):n.moveTo((u-l)*s,(v-t)*s));n.closePath()
      n.strokeStyle='#fff2c4';n.lineWidth=5*px;n.stroke();n.strokeStyle='#b0431e';n.lineWidth=2.2*px;n.stroke()
    }
    // A painted house stands up from its foot, so the line goes round its walls and roof too.
    const lift=(b:Block)=>b[5]*LEAN/made!.feet
    for(const h of plan.houses)if(chosen.has(h.id)){
      if(mode==='painted')trace(around(h.b.flatMap(b=>[...corners(b),...corners(b).map(([u,v]):Point=>[u,v-lift(b)])])))
      else for(const b of h.b)trace(corners(b))
    }
    for(const o of plan.stamps)if(chosen.has(o.id))trace(corners([o.x,o.y,o.w*.9,o.w*.9,o.a??0,0,0]))
    for(const o of [...plan.areas,...plan.districts])if(chosen.has(o.id))trace(round3([...o.p,o.p[0]]))
  }

  /** The house or landmark at this place. `slack` is in cells: a finger is less exact than a mouse. */
  function pick(p:Point,slack=0):Hit|undefined{
    if(!made)return
    const box:Box=[p[0]-slack,p[1]-slack,p[0]+slack,p[1]+slack]
    const stamp=made.stamps(box).filter(s=>Math.hypot(s.x-p[0],s.y-p[1])<s.w*.46+slack).at(-1)
    if(stamp)return {kind:'stamp',item:stamp}
    if(mode==='painted'&&view?.live){const item=view.pick(p,slack);return item&&{kind:'house',item}}
    const near=made.houses(box),exact=near.filter(h=>h.b.some(b=>inside(p,corners(b))))
    const house=exact.sort((a,b)=>Math.max(...b.b.map(o=>o[5]))-Math.max(...a.b.map(o=>o[5])))[0]??
      (slack?near.map(h=>{const b=houseBox(h);return {h,d:Math.hypot((b[0]+b[2])/2-p[0],(b[1]+b[3])/2-p[1])}}).sort((a,b)=>a.d-b.d)[0]?.h:undefined)
    return house&&{kind:'house',item:house}
  }
  // Letters are drawn before the font is there, and once more when it is.
  if(document.fonts)void document.fonts.load('16px Fell').then(()=>{if(look)show()}).catch(()=>{})
  return {draw,pick,select(ids:Iterable<string>){chosen=new Set(ids);if(look&&chart)show()},
    remove(){gone=true;cancelAnimationFrame(raf);unwatch();view?.free();view=undefined;tiles.remove();names.remove();lamp.remove();cache.clear()},
    get ready(){return tiles.dataset.ready==='true'}}
}

/** The places where two plans differ. Everything is replaced and never changed, so what is the same object looks the same. */
function changes(a:Plan,b:Plan,feet:number):Box[]{
  const out:Box[]=[],reach=100/feet
  const compare=<T extends {id:string}>(p:T[],q:T[],box:(o:T)=>Box,by=reach)=>{
    if(p===q)return
    const old=new Set(p),now=new Set(q)
    for(const o of p)if(!now.has(o))out.push(grow(box(o),by))
    for(const o of q)if(!old.has(o))out.push(grow(box(o),by))
  }
  compare(a.houses,b.houses,houseBox)
  compare(a.areas,b.areas,o=>grow(boxOf(o.p),o.soft??0));compare(a.roads,b.roads,o=>grow(boxOf(o.p),o.w))
  compare(a.cliffs,b.cliffs,o=>grow(boxOf(o.p),o.w*2));compare(a.walls,b.walls,o=>grow(boxOf(o.p),o.w*3));compare(a.stamps,b.stamps,o=>grow([o.x,o.y,o.x,o.y],o.w))
  for(const key of ['trees','props'] as const)if(a[key]!==b[key]){
    const name=(l:number[],i:number)=>l.slice(i,i+4).join(),list=(l:number[])=>{const m=new Map<string,Box>();for(let i=0;i<l.length;i+=4)m.set(name(l,i),grow([l[i],l[i+1],l[i],l[i+1]],reach*.6));return m}
    const p=list(a[key]),q=list(b[key])
    for(const [k,box] of p)if(!q.has(k))out.push(box)
    for(const [k,box] of q)if(!p.has(k))out.push(box)
  }
  return out
}
