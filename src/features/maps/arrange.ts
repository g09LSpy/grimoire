import {familyOf} from './pictures.ts'
import type {Chart,Point,Shape} from './model.ts'
import {worldPoints} from './geometry.ts'

export const arrangements=['Align left','Align right','Align top','Align bottom','Centre X','Centre Y','Distribute X','Distribute Y','Array','Radial','Path array']
const move=(s:Shape,dx:number,dy:number):Shape=>({...s,points:s.points.map(([x,y])=>[x+dx,y+dy] as Point)})
function extent(s:Shape){
  const marks=worldPoints(s)
  let l=Infinity,r=-Infinity,t=Infinity,b=-Infinity
  const pad=marks.length===1?(s.size??1)*(s.detail??1)/2:0
  for(const [x,y] of marks){
    l=Math.min(l,x-pad);r=Math.max(r,x+pad);t=Math.min(t,y-pad);b=Math.max(b,y+pad)
  }
  return {l,r,t,b,x:(l+r)/2,y:(t+b)/2}
}

export function arrange(items:Shape[],mode:string,gap:number,count:number):Shape[]{
  if(!items.length||!arrangements.includes(mode))return items
  const rects=items.map(extent)
  const left=Math.min(...rects.map(v=>v.l)),right=Math.max(...rects.map(v=>v.r))
  const top=Math.min(...rects.map(v=>v.t)),bottom=Math.max(...rects.map(v=>v.b))
  const cx=(left+right)/2,cy=(top+bottom)/2
  if(mode.startsWith('Align')||mode.startsWith('Centre')){
    return items.map((s,i)=>{
      const {l,r,t,b,x,y}=rects[i]
      const dx=mode==='Align left'?left-l:mode==='Align right'?right-r:mode==='Centre X'?cx-x:0
      const dy=mode==='Align top'?top-t:mode==='Align bottom'?bottom-b:mode==='Centre Y'?cy-y:0
      return move(s,dx,dy)
    })
  }
  if(mode.startsWith('Distribute')){
    if(items.length<3)return items
    const axis=mode.endsWith('X')?'x':'y'
    const order=items.map((_,i)=>i).sort((a,b)=>rects[a][axis]-rects[b][axis])
    const start=rects[order[0]][axis],step=(rects[order.at(-1)!][axis]-start)/(order.length-1)
    const out=items.slice()
    order.forEach((index,i)=>{
      const d=start+step*i-rects[index][axis]
      out[index]=move(items[index],axis==='x'?d:0,axis==='y'?d:0)
    })
    return out
  }
  if(!Number.isFinite(count)||!Number.isFinite(gap))return items
  const guide=mode==='Path array'?items.find(s=>s.points.length>1):undefined
  if(mode==='Path array'&&!guide)return items
  const source=items.filter(s=>s.kind!=='party'&&(!guide||s.points.length===1))
  if(!source.length)return items
  const points=guide?worldPoints(guide):[],lengths=[0]
  for(let i=1;i<points.length;i++){
    const [x,y]=points[i-1],[u,v]=points[i]
    lengths.push(lengths[i-1]+Math.hypot(u-x,v-y))
  }
  if(guide&&!lengths.at(-1))return items
  const copies=Math.min(500,Math.floor(count),Math.floor(5000/source.length))
  const parents=new Set(source.map(s=>s.site))
  const out=items.slice()
  let segment=1
  for(let i=1;i<=copies;i++){
    let dx=i*gap,dy=0
    if(mode==='Radial'){
      const a=i*2*Math.PI/(copies+1)
      dx=gap*(Math.cos(a)-1);dy=gap*Math.sin(a)
    }else if(guide){
      const at=lengths.at(-1)!*i/copies
      while(segment<lengths.length-1&&lengths[segment]<at)segment++
      const f=(at-lengths[segment-1])/(lengths[segment]-lengths[segment-1]||1)
      const [x,y]=points[segment-1],[u,v]=points[segment],[a,b]=source[0].points[0]
      dx=x+f*(u-x)-a;dy=y+f*(v-y)-b
    }
    const ids=new Map(source.map(s=>[s.id,crypto.randomUUID()]))
    const groups=new Map(source.filter(s=>s.group).map(s=>[s.group,crypto.randomUUID()]))
    for(const s of source){
      const {link,pinId,note,site,group,until,...copy}=move(s,dx,dy)
      out.push({...copy,id:ids.get(s.id)!,site:ids.get(site??''),group:groups.get(group),until:parents.has(s.id)?until:undefined,
        dm:!!s.dm||!!site&&!ids.has(site)})
    }
  }
  return out
}

function biomeAt(s:Shape,x:number,y:number){
  const pts=worldPoints(s)
  let inside=false
  for(let i=0;i<pts.length;i++){
    const [a,b]=pts[i],[u,v]=pts[(i+1)%pts.length]
    if(s.kind==='biome'||s.kind==='land'){
      if((b>y)!==(v>y)&&x<(u-a)*(y-b)/(v-b)+a)inside=!inside
    }else{
      const dx=u-a,dy=v-b
      const t=Math.max(0,Math.min(1,((x-a)*dx+(y-b)*dy)/(dx*dx+dy*dy||1)))
      if(Math.hypot(x-a-dx*t,y-b-dy*t)<=(s.weight??1)*(s.detail??1)*(s.size??1)/2)return true
    }
  }
  return inside
}

// Spacing and radius are world distances. Use the same geometry for a tap or a
// continuous stroke, accepting candidates only when both footprints fit.
export function grove(chart:Chart,trace:Point[],family:'Forests'|'Mountains',radius:number,spacing:number,detail:number,seed:string):Shape[]{
  if(!trace.length||![radius,spacing,detail].every(n=>Number.isFinite(n)&&n>0))return []
  let state=17
  for(const c of seed+family)state=Math.imul(state,31)+c.charCodeAt(0)
  const random=()=>((state=(Math.imul(state,1664525)+1013904223)>>>0)/4294967296)
  const hidden=new Set(chart.sheets?.filter(l=>l.hidden).map(l=>l.id))
  const marks=chart.shapes.filter(s=>!s.dm&&!hidden.has(s.layer??''))
  const biomes=marks.filter(s=>s.texture&&['biome','land','paint','coast'].includes(s.kind)).reverse()
  const forest=family==='Forests',out:Shape[]=[]
  const size=(s:Shape)=>(s.detail??1)*(s.size??1)*.52
  const taken=marks.filter(s=>s.points.length===1&&!['paint','coast','erase','cutout'].includes(s.kind))
  const step=Math.max(spacing,detail),tries=Math.min(4000,Math.ceil(5*(radius/step)**2)+3)
  let budget=18000
  function scatter(x:number,y:number){
    for(let i=0;i<tries&&budget>0&&out.length<500;i++,budget--){
      const angle=random()*2*Math.PI,r=Math.sqrt(random())*radius
      const a=x+Math.cos(angle)*r,b=y+Math.sin(angle)*r,z=.72+random()*.46,pad=z*detail*.52
      if(a<pad||a>chart.cols-pad||b<pad||b>chart.rows-pad)continue
      if(taken.some(s=>{
        const [u,v]=s.points[0],distance=Math.max(spacing,pad+size(s))
        return (u-a)**2+(v-b)**2<distance*distance
      }))continue
      const biome=biomes.find(s=>biomeAt(s,a,b))?.texture??''
      if(/water|ocean|lava|astral/i.test(biome))continue
      const cold=/ice|snow|glacier|tundra/i.test(biome),arid=/desert|sand|badland/i.test(biome)
      const names=forest?(cold?['fir','cedar']:arid?['cedar']:['oak','birch','cedar','fir']):
        (cold?['peak','ridge']:arid?['mesa','crag']:['peak','ridge','crag'])
      const asset=names[Math.floor(random()*names.length)]+'-'+String(1+Math.floor(random()*48)).padStart(2,'0')
      const scenery=forest?(cold?['snowpine']:arid?['palm','cypress']:['oak','oak','pine','cypress']):
        (cold?['snowpeak']:arid?['mesa','crags']:['peak','peak','crags'])
      const family=scenery[Math.floor(random()*scenery.length)]
      const art=family+'-'+(1+Math.floor(random()*familyOf(family+'-1')!.count))
      const s:Shape={id:crypto.randomUUID(),kind:'motif',asset,art,detail,size:z,points:[[a,b]],
        reveal:Math.max(1,.25/detail),flipX:random()>.5}
      taken.push(s);out.push(s)
    }
  }
  scatter(...trace[0])
  for(let i=1;i<trace.length&&budget>0&&out.length<500;i++){
    const [x,y]=trace[i-1],[u,v]=trace[i]
    const n=Math.max(1,Math.ceil(Math.hypot(u-x,v-y)/Math.max(radius*.65,step*.5)))
    for(let j=1;j<=n&&budget>0&&out.length<500;j++)scatter(x+(u-x)*j/n,y+(v-y)*j/n)
  }
  return out.sort((a,b)=>a.points[0][1]-b.points[0][1])
}
