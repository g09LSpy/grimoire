import {blank,migrateChart,type Chart,type Shape,type Point} from './model.ts'
import {worldPoints} from './geometry.ts'
import {publicShapes,render} from './render.ts'
import {ready,withPictures} from './pictures.ts'
import {shoreGrounds} from './shore.ts'
import {catalogue} from './catalogue.ts'

type Box=[number,number,number,number]
const surfaces=new Set(['land','biome','region'])
const strokes=new Set(['paint','erase','cutout','coast','river','road','street','border'])

function extent(selected:Shape[],chart:Chart):Box{
  if(!selected.length)throw Error('Select a mark or region first.')
  let l=Infinity,r=-Infinity,t=Infinity,b=-Infinity
  for(const s of selected){
    const pad=s.points.length===1?(s.detail??1)*(s.size??1):0
    for(const [x,y] of worldPoints(s)){
      l=Math.min(l,x-pad);r=Math.max(r,x+pad);t=Math.min(t,y-pad);b=Math.max(b,y+pad)
    }
  }
  const side=Math.max(r-l,b-t,.01)
  const dx=Math.max(0,side/10-(r-l))/2,dy=Math.max(0,side/10-(b-t))/2
  const box:Box=[Math.max(0,l-dx),Math.max(0,t-dy),Math.min(chart.cols,r+dx),Math.min(chart.rows,b+dy)]
  if(box[2]<=box[0]||box[3]<=box[1])throw Error('The selection is outside the map.')
  return box
}

function clipArea(input:Point[],box:Box){
  let points=input
  for(let i=0;i<4&&points.length;i++){
    const k=i%2,side=i<2?1:-1,limit=box[i]
    let a=points.at(-1)!
    const next:Point[]=[]
    for(const b of points){
      const inside=(b[k]-limit)*side>=0
      if(inside!==((a[k]-limit)*side>=0)){
        const u=(limit-a[k])/(b[k]-a[k])
        next.push([a[0]+u*(b[0]-a[0]),a[1]+u*(b[1]-a[1])])
      }
      if(inside)next.push(b)
      a=b
    }
    points=next
  }
  return points.length>=3?[points]:[]
}

// Clip each polyline segment, breaking it wherever it leaves the crop so
// a returning road does not acquire a new straight shortcut.
function clipLine(points:Point[],box:Box){
  const [l,t,r,b]=box
  if(points.length===1){
    const [x,y]=points[0]
    return x>=l&&x<=r&&y>=t&&y<=b?[points]:[]
  }
  const runs:Point[][]=[]
  let current:Point[]|undefined
  for(let i=1;i<points.length;i++){
    const a=points[i-1],z=points[i]
    let start=0,end=1
    for(let k=0;k<2;k++){
      const d=z[k]-a[k]
      if(!d){
        if(a[k]<box[k]||a[k]>box[k+2])end=-1
        continue
      }
      const p=(box[k]-a[k])/d,q=(box[k+2]-a[k])/d
      start=Math.max(start,Math.min(p,q))
      end=Math.min(end,Math.max(p,q))
    }
    if(start>=end){current=undefined;continue}
    const at=(u:number):Point=>[a[0]+(z[0]-a[0])*u,a[1]+(z[1]-a[1])*u]
    if(!current||start>0){current=[at(start)];runs.push(current)}
    current.push(at(end))
    if(end<1)current=undefined
  }
  return runs
}

export function childFromSelection(chart:Chart,selected:Shape[],level:string,parent:string):Chart{
  const box=extent(selected,chart),[left,top,right,bottom]=box
  const width=right-left,height=bottom-top,factor=40/Math.max(width,height)
  const scene=blank(level,parent)
  scene.cols=Math.max(4,Math.round(width*factor))
  scene.rows=Math.max(4,Math.round(height*factor))
  scene.unit=chart.unit
  scene.scale=Math.max(.001,Math.min(1e6,chart.scale/factor))
  scene.styleId=chart.styleId;scene.background=chart.background;scene.ocean=chart.ocean;scene.coastline=chart.coastline
  const layers=new Map((chart.sheets??[]).map(l=>[l.id,crypto.randomUUID()]))
  scene.sheets=chart.sheets?.map(l=>({...l,id:layers.get(l.id)!}))
  const allowed=new Set(publicShapes(chart.shapes,chart.sheets).map(s=>s.id))
  const project=([x,y]:Point):Point=>[
    Math.min(scene.cols,Math.max(0,(x-left)*scene.cols/width)),
    Math.min(scene.rows,Math.max(0,(y-top)*scene.rows/height))
  ]
  const beyond=([x,y]:Point):Point=>[(x-left)*scene.cols/width,(y-top)*scene.rows/height]
  for(const s of chart.shapes){
    if((s.floor??0)!==(chart.floor??0)||!surfaces.has(s.kind)&&!strokes.has(s.kind))continue
    const points=worldPoints(s)
    // A ragged coast follows from the whole stroke. Cut short it would not match the parent, so it runs on past the edge.
    const whole=s.tip==='shore'&&points.every(p=>beyond(p).every(n=>Math.abs(n)<9e4))
    const runs=whole?clipLine(points,box).length?[points]:[]:surfaces.has(s.kind)?clipArea(points,box):clipLine(points,box)
    for(const run of runs){
      const {id,group,site,pinId,link,note,label,angle,size,layer,reveal,until,floor,...art}=s
      const detail=Math.max(.000001,Math.min(100,(s.detail??1)*(size??1)*factor))
      scene.shapes.push({...art,id:crypto.randomUUID(),detail,dm:!allowed.has(id),points:run.map(whole?beyond:project),layer:layers.get(layer??'')})
    }
  }
  return migrateChart(withPictures({...scene,pictures:chart.pictures}))
}

const major=new Set(['city','castle','tower','temple','region','label'])
const proxies:Record<string,string>={Forests:'tree',Mountains:'mountain',Architecture:'house',Districts:'house',Vessels:'ship'}
const proxyKind=new Map(catalogue.map(a=>[a.id,proxies[a.category]]))
// Geometry and history use immutable marks. Keep the low-detail representation
// stable across overscan refreshes and unrelated edits for dirty tile detection.
const previews=new WeakMap<Shape,Map<number,Shape>>()
export function simplifyView(shapes:Shape[],pixelsPerCell:number):Shape[]{
  return shapes.map(s=>{
    const px=(s.detail??1)*(s.size??1)*pixelsPerCell
    const hide=s.label&&px<(major.has(s.kind)||s.link||s.until?10:17)
    const simple=s.kind==='motif'&&!s.art&&px<13&&proxyKind.get(s.asset??'')
    if(!hide&&!simple&&(!s.shadow||px>=13))return s
    const key=(hide?1:0)+(px<13?2:0)
    let cache=previews.get(s)
    if(!cache){cache=new Map();previews.set(s,cache)}
    if(!cache.has(key))cache.set(key,{...s,kind:simple||s.kind,label:hide?undefined:s.label,shadow:px>=13&&s.shadow})
    return cache.get(key)!
  })
}

export async function parentLocator(root:HTMLElement,chart:Chart,childId:string){
  const linked=chart.shapes.filter(s=>s.link===childId)
  const shapes=publicShapes(chart.shapes,chart.sheets).filter(s=>(s.reveal??0)<=1&&(s.until??Infinity)>1)
  await ready(shapes,shoreGrounds(chart))
  const svg=render({...chart,shapes,grid:false,compass:false,scaleBar:false,mapHeading:'',frame:'None'},false)
  const caption=document.createElement('small'),image=document.createElement('img')
  let marks=''
  const r=Math.max(chart.rows,chart.cols)/38
  for(const s of linked){
    const [x,y]=s.points[0]
    marks+=`<circle cx="${x}" cy="${y}" r="${r}" fill="#b04328" stroke="#fff1b7" stroke-width="${r*.32}"/><circle cx="${x}" cy="${y}" r="${r*1.52}" fill="none" stroke="#622119" stroke-width="${r*.12}"/>`
  }
  caption.textContent=linked.length?'Location in parent map':'Parent map · no linked mark'
  image.alt=caption.textContent
  image.style.cssText='display:block;width:100%;height:auto;border:1px solid var(--gold);margin-block:.35rem'
  const url=URL.createObjectURL(new Blob([svg.replace('</svg>',marks+'</svg>')],{type:'image/svg+xml'}))
  image.onload=image.onerror=()=>URL.revokeObjectURL(url)
  image.src=url
  root.replaceChildren(image,caption)
}
