import type {Shape,Point} from './model.ts'
import {familyOf} from './pictures.ts'

export const brushes=['paint','erase','coast','cutout']
export const repeatable='tree pine rock camp statue barrel bed table rug chest roof house tower temple stall well bridge ship shrine ruin gate forest hill mountain city door stairs light custom'.split(' ')

// Resample by arc length so placement doesn't depend on pointer event frequency.
export function distribute(points:Point[],mode:string,spacing:number,limit=500):Point[]{
  if(!points.length||limit<1||!(spacing>0))return []
  const [x,y]=points[0],[u,v]=points.at(-1)!
  if(mode==='Single'||points.length===1||limit===1)return [points[0]]
  const out:Point[]=[]
  if(mode==='Area'){
    // Stagger the rows so adjacent crowns overlap instead of forming a grid.
    // At the batch cap, cover the whole rectangle with a coarser lattice.
    const w=Math.abs(u-x),h=Math.abs(v-y),pitch=Math.sqrt(.75)
    const cols=Math.floor(w/spacing)+1,rows=Math.floor(h/(pitch*spacing))+1
    const count=Math.min(limit,cols*rows)
    const n=count===cols*rows?rows:Math.min(count,Math.max(1,Math.round(Math.sqrt(count*rows/cols))))
    for(let j=0;j<n;j++){
      const m=Math.floor((j+1)*count/n)-out.length
      const b=Math.min(y,v)+h*(j+.5)/n
      for(let i=0;i<m;i++)out.push([Math.min(x,u)+w*(i+.5+(n===1||m===1?0:j%2?.25:-.25))/m,b])
    }
    return out
  }
  if(mode==='Line'){
    const steps=Math.min(limit-1,Math.round(Math.hypot(u-x,v-y)/spacing))
    if(!steps)return [points[0]]
    for(let i=0;i<=steps;i++)out.push([x+(u-x)*i/steps,y+(v-y)*i/steps])
    return out
  }
  let length=0
  for(let i=1;i<points.length;i++)length+=Math.hypot(points[i][0]-points[i-1][0],points[i][1]-points[i-1][1])
  spacing=Math.max(spacing,length/(limit-1))
  out.push(points[0])
  let next=spacing
  for(let i=1;i<points.length&&out.length<limit;i++){
    const [a,b]=points[i-1],[c,d]=points[i],len=Math.hypot(c-a,d-b)
    if(!len)continue
    for(;next<=len+spacing*1e-9&&out.length<limit;next+=spacing){
      const t=Math.min(1,next/len)
      out.push([a+(c-a)*t,b+(d-b)*t])
    }
    next-=len
  }
  return out
}

// Cover a swept disc with a staggered lattice. World-space sample keys mean
// doubling back on a trail doesn't pile duplicate stamps on the same spot.
export function swath(trace:Point[],spacing:number,radius:number,limit=500){
  if(!(spacing>0&&radius>0)||!trace.length||limit<1)return {points:[],scales:[]}
  let length=0
  for(let i=1;i<trace.length;i++)length+=Math.hypot(trace[i][0]-trace[i-1][0],trace[i][1]-trace[i-1][1])
  // Loosen the spacing for long strokes instead of clipping the far end.
  const pitch=Math.max(spacing,Math.sqrt((Math.PI*radius*radius+length*radius*2)/(.8*limit)),length/limit)
  if(pitch>radius*1.5)return {points:distribute(trace,'Trail',pitch,limit),scales:[]}
  const [ox,oy]=trace[0],grid=new Map<string,{p:Point,d:number}>()
  const path=distribute(trace,'Trail',Math.max(radius*.3,pitch*.45),limit*3)
  path.push(trace.at(-1)!)
  const step=pitch*.866
  for(const [x,y] of path){
    for(let row=Math.ceil((y-oy-radius)/step);row<=(y-oy+radius)/step;row++){
      const b=oy+row*step,shift=ox+(row&1)*pitch*.5
      for(let col=Math.ceil((x-shift-radius)/pitch);col<=(x-shift+radius)/pitch;col++){
        const a=shift+col*pitch,d=Math.hypot(a-x,b-y)/radius
        if(d>1)continue
        const key=row+'/'+col
        const hit=grid.get(key)
        if(!hit||hit.d>d)grid.set(key,{p:[a,b],d})
      }
    }
  }
  const marks=Array.from(grid.values())
  if(marks.length>limit){marks.sort((a,b)=>a.d-b.d);marks.length=limit}
  return {points:marks.map(m=>m.p),scales:marks.map(m=>1-.4*m.d*m.d)}
}

type ScatterOptions={spread?:number,sizeJitter?:number,upright?:boolean,variants?:string[],spacing?:number,scales?:number[]}
export function scatter(mark:Shape,points:Point[],variation:number,seed:string,uuid:()=>string,options:ScatterOptions={}):Shape[]{
  let n=17
  for(const c of seed)n=(Math.imul(n,31)+c.charCodeAt(0))>>>0
  const vary=()=>((n=(Math.imul(n,1664525)+1013904223)>>>0)/2147483648-1)
  const {spread=0,sizeJitter=variation*.35,upright=false,variants=[],spacing=1}=options
  const size=mark.size??1,width=(mark.detail??1)*size
  // Give a broad brush a broken edge. Keep line and trail jitter subtle.
  const r=width*Math.min(spacing,1)*.4*(options.scales?Math.sqrt(variation):variation)
  let previous=mark.asset
  return points.map(([x,y],i)=>{
    // A click places the exact stamp on the cursor. For trails spread
    // perpendicular to the local tangent, including bends and diagonals.
    if(points.length===1)return {...mark,id:uuid(),points:[[x,y]] as Point[]}
    const [a,b]=points[Math.max(0,i-1)],[c,d]=points[Math.min(points.length-1,i+1)]
    const offset=vary()*spread*width/(Math.hypot(c-a,d-b)||1)
    const p:Point=[x+vary()*r-(d-b)*offset,y+vary()*r+(c-a)*offset]
    const angle=(mark.angle??0)+vary()*(upright?0:22*variation)
    const item={...mark,id:uuid(),points:[p],angle,size:size*(1+vary()*sizeJitter)*(options.scales?.[i]??1)}
    if(variants.length){
      let k=Math.floor((vary()+1)*.5*variants.length)
      if(i&&variants[k]===previous)k=(k+1)%variants.length
      previous=item.asset=!i&&mark.asset&&variants.includes(mark.asset)?mark.asset:variants[k]
    }
    return item
  })
}

// Place large silhouettes according to their foot, not the centre of their crown.
export const depthOf=(s:Shape)=>s.points[0][1]+.38*(s.detail??1)*(s.size??1)

// Only interleave adjoining relief strokes. Stop at layer boundaries, unrelated
// objects or a manually rearranged stack, preserving the existing relative order.
export function stackRelief(previous:Shape[],items:Shape[]){
  const first=items[0]
  const eligible=(s:Shape)=>s.kind==='motif'&&(s.art?familyOf(s.art)?.view==='land':s.asset?.startsWith('relief-'))&&
    s.layer===first.layer&&(s.floor??0)===(first.floor??0)&&s.detail===first.detail
  if(!first||!items.every(eligible))return previous.concat(items)
  let start=previous.length
  while(start&&eligible(previous[start-1])){
    if(start<previous.length&&depthOf(previous[start-1])>depthOf(previous[start]))break
    start--
  }
  return previous.slice(0,start).concat(previous.slice(start).concat(items).sort((a,b)=>depthOf(a)-depthOf(b)))
}

// A site's children can appear before their parent after a stacking edit.
export function descendants(shapes:Shape[],selected:Set<string>){
  const tree=new Map<string,string[]>(),ids=new Set(selected)
  for(const {site,id} of shapes)if(site){
    if(!tree.has(site))tree.set(site,[])
    tree.get(site)!.push(id)
  }
  for(const id of ids)for(const child of tree.get(id)??[])ids.add(child)
  return ids
}
