// Turns a plan into a town for the painter. A plan holds places in the picture, the painter wants places on the ground.
// What the plan does not say about the painted look follows from its blocks, roads and edges.
import {dense,propKinds,round3} from '../paint.ts'
import {readHeights} from '../painting.ts'
import {boxOf,dice,grid,houseBox,lookOf,type Area,type Block,type House as Drawn,type Plan} from '../plan.ts'
import type {Point} from '../../model.ts'
import {landmark} from './landmarks.ts'
import {LEAN} from './mesh.ts'
import {groundAt,levelAt,type Bay,type Cover,type Field,type Ground,type House,type Thing,type ThingKind,type Town,type V2,type V3} from './town.ts'

/** Units of the painter in one foot. */
export const UNITS=3
/** More than this is drawn, whatever the plan says: a painted house takes about 160 kB of graphics memory. */
export const mostHouses=6000
// shortcut: of a wood with more trees than this only a part is painted; draw distant trees as one cover when a map needs all
const mostTrees=12000
const clamp=(v:number,a=0,b=1)=>Math.max(a,Math.min(b,v)),smooth=(v:number)=>{const t=clamp(v);return t*t*(3-2*t)}
const deg=Math.PI/180

/** The heights at both ends of what a sight line can meet. */
export type Relief={g:Ground,low:number,high:number}
export const relief=(g:Ground):Relief=>{let low=Infinity,high=-Infinity;for(let i=0;i<g.z.length;i++){const z=g.z[i];if(z<low)low=z;if(z>high)high=z}return {g,low,high}}
/** The place on the ground that shows at `x`, `yp` in the picture: the nearest one to the eye. */
export function lift({g,low,high}:Relief,x:number,yp:number):V3{
  const miss=(y:number)=>y-LEAN*levelAt(g,x,y)-yp
  let y=yp+LEAN*high+.01,over=miss(y)
  if(over>0)for(const end=yp+LEAN*low;y>end;){
    const next=Math.max(end,y-g.step),m=miss(next)
    // Between two rows of the grid the ground is even, or it is the face of a terrace.
    if(m<=0){y=next+(y-next)*(m===over?0:-m/(over-m));break}
    y=next;over=m
  }
  return [x,y,(y-yp)/LEAN]
}

const paved=new Set<string>(['cobble','flagstone','marble','planks','brick','gravel']),bare=new Set<string>(['dirt','mud','sand','rock','cave','lava','plain'])
const crop=(k:Area['k'],n:number):Field['crop']|undefined=>k==='water'||k==='sea'||k==='deep'?'water':k==='snow'||k==='ice'?'snow':k==='garden'?'greens':k==='field'?(['plough','corn','greens','meadow'] as const)[n%4]:undefined
const covers:Record<string,Cover>={tile:'clay',slate:'slate',shingle:'shingle',thatch:'shingle',copper:'copper',stone:'slate'}
const small:Record<typeof propKinds[number],[ThingKind,Partial<Thing>?]>={barrel:['barrel'],crate:['crate'],cart:['cart'],well:['well'],stall:['stall'],washing:['washing'],bench:['bench'],lantern:['lamp'],woodpile:['logs'],boat:['boat'],
  statue:['statue'],fountain:['well',{size:26}],haystack:['hay'],anvil:['anvil'],table:['table'],rubble:['rock',{size:9}],planter:['planter'],sacks:['sack'],signpost:['sign',{size:.6}],awning:['stall']}
/** The leaves of each kind of tree. */
const leaves:(V3|undefined)[]=[undefined,[.27,.38,.20],[.20,.35,.27],[.90,.68,.72],[.80,.47,.20],undefined,[.25,.41,.25],[.52,.60,.32]]
const colour=(hex:string):V3=>[1,3,5].map(i=>parseInt(hex.slice(i,i+2),16)/255) as V3

/** A house from its blocks. The front looks at the nearest street. */
function build(plan:Plan,h:Drawn,x:number,y:number,z:number,U:number,street?:V2):House{
  const {look,color,seed}=lookOf(plan,h),r=dice(seed),first=h.b[0],toward=(b:Block):V2=>{const a=b[4]*deg,s:V2=[-Math.sin(a),Math.cos(a)];return street?[s[0]*(street[0]-x)+s[1]*(street[1]-y),1]:[s[1],1]}
  const front=(b:Block)=>b[4]*deg+(toward(b)[0]<0?Math.PI:0),turn=front(first),c=Math.cos(turn),s=Math.sin(turn)
  const wall=(['plaster','plaster','stone','wood'] as const)[Math.floor(r()*4)]
  const out:House={id:h.id,x,y,z,turn,seed,cover:covers[look.cover],roof:colour(color),wall,moss:r()*.4,lit:.6,bays:[],towers:[]}
  h.b.forEach((b,i)=>{
    const u=(b[0]-first[0])*U,v=(b[1]-first[1])*U,px=u*c+v*s,py=v*c-u*s,w=b[3]*U,d=b[2]*U,high=b[5]*UNITS,round=Math.min(w,d)/2
    if(b[6]===2||b[6]===4||b[6]===7){out.towers!.push({x:px,y:py,r:round,h:high,cap:round*(b[6]===4?1.05:b[6]===7?3.4:1.7),square:b[6]===7});return}
    const bay:Bay={x:px,y:py,turn:front(b)-turn,w,d,h:Math.max(10,high*.85),pitch:b[6]===3?.07:b[6]===6?.34:b[6]===5?1:.72+r()*.16,hip:b[6]===1}
    if(b[5]<14)bay.wall='wood'
    else if(b[6]!==3){bay.chimneys=i?0:1;bay.dormers=i||w<70?0:Math.floor(r()*3)}
    if(!i)bay.door=(r()-.5)*Math.max(0,w-50)
    out.bays.push(bay)
  })
  return out
}

/** The soil: heights, paving and grass, from the land that the plan brings and from its roads, squares and edges. */
function survey(plan:Plan,U:number,W:number,H:number){
  const land=plan.painted?.land,edge=120,step=land?land.step*U:Math.max(4,Math.sqrt((W+2*edge)*(H+2*edge)/2e6))
  // Finer than this shows nothing more, and takes minutes.
  if(step<1)throw Error('The land of this town is too fine to paint')
  const cols=land?.cols??Math.ceil((W+2*edge)/step)+1,rows=land?.rows??Math.ceil((H+2*edge)/step)+1,N=cols*rows
  const g:Ground={x:land?land.x*U:-edge,y:land?land.y*U:-edge,step,cols,rows,z:land?readHeights(land):new Float32Array(N),paving:new Float32Array(N),grass:new Float32Array(N)}
  const least=new Float32Array(N).fill(Infinity),sides=new Float32Array(N),alongs=new Float32Array(N)
  /** Every place of the grid within `reach` of a line: its distance, the side (above 0 is the right hand), and how far along. */
  const beside=(p:V2[],reach:number,fn:(k:number,d:number,side:number,along:number)=>void)=>{
    const near:number[]=[];let from=0
    for(let i=1;i<p.length;i++){
      const [ax,ay]=p[i-1],dx=p[i][0]-ax,dy=p[i][1]-ay,l=Math.hypot(dx,dy);if(!l)continue
      const cell=(v:number,o:number,most:number)=>clamp((v-o)/step,0,most-1)
      const j1=cell(Math.max(ay,p[i][1])+reach,g.y,rows),q0=Math.ceil(cell(Math.min(ax,p[i][0])-reach,g.x,cols)),q1=cell(Math.max(ax,p[i][0])+reach,g.x,cols),far=reach*reach*1.001
      for(let j=Math.ceil(cell(Math.min(ay,p[i][1])-reach,g.y,rows));j<=j1;j++)for(let q=q0;q<=q1;q++){
        const u=g.x+q*step-ax,v=g.y+j*step-ay,t=clamp((u*dx+v*dy)/l/l),a=u-dx*t,b=v-dy*t,k=j*cols+q,about=a*a+b*b,old=least[k]
        // Most places are out of reach or nearer to another stretch. The exact distance is for the others.
        if(about>far||about>old*old*1.001)continue
        const d=Math.hypot(a,b)
        if(d>reach||d>=old)continue
        if(old===Infinity)near.push(k)
        least[k]=d;sides[k]=dx*v-dy*u;alongs[k]=from+t*l
      }
      from+=l
    }
    for(const k of near){fn(k,least[k],sides[k],alongs[k]);least[k]=Infinity}
    return from
  }
  // An edge that brings no heights of its own lets the land on its low side sink, and rise again further on.
  for(const o of plan.cliffs)if(!o.z){
    const p=o.p.map(([x,y]):V2=>[x*U,y*U]),drop=Math.min(150,o.w*U/LEAN),long=p.reduce((s,q,i)=>s+(i?Math.hypot(q[0]-p[i-1][0],q[1]-p[i-1][1]):0),0),ring=Math.hypot(p[0][0]-p.at(-1)![0],p[0][1]-p.at(-1)![1])<drop
    beside(p,drop*4,(k,d,side,along)=>{if(side>0)g.z[k]-=drop*(1-smooth(d/drop/4))*(ring?1:smooth(Math.min(along,long-along)/drop/1.5))})
  }
  return {g,beside}
}

/** `cols` and `rows` are the size of the map. */
export function townOf(plan:Plan,feet:number,cols:number,rows:number):Town{
  const U=feet*UNITS,{g,beside}=survey(plan,U,cols*U,rows*U),N=g.z.length;let hills=relief(g)
  const at=([x,y]:Point,z?:number):V3=>z===undefined?lift(hills,x*U,y*U):[x*U,y*U+LEAN*z,z]
  const way=(o:{p:Point[],z?:number[]},curved=true):V3[]=>{
    if(o.z)return o.p.map((q,i)=>at(q,o.z![i]))
    const line=dense(curved?round3(o.p):o.p,g.step*3/U).map(q=>at(q))
    // Where a line crosses the face of a terrace, one place may land on the wrong side of it.
    return line.map((q,i)=>{const near=line.slice(Math.max(0,i-2),i+3).map(v=>v[2]).sort((a,b)=>a-b),z=near[near.length>>1];return Math.abs(z-q[2])<6?q:[q[0],q[1]+LEAN*(z-q[2]),z]})
  }
  const flat=(p:V3[])=>p.map(([x,y]):V2=>[x,y])
  const town:Town={ground:g,houses:[],walls:[],stairs:[],treads:[],slabs:[],things:[],lights:[],fields:[],waters:[],cracks:[]}
  const far=new Float32Array(N).fill(1e6),path=new Float32Array(N).fill(1e6),inTown=new Float32Array(N),kinds=new Uint8Array(N)
  const roads=plan.roads.map(o=>({o,line:way(o)}))

  // Stairs first, because they shape the land. Each stretch between two heights is a flight of its own.
  for(const {o} of roads)if(o.k==='stairs'){
    const p=o.z?way(o):[at(o.p[0]),at(o.p.at(-1)!)],w=o.w*U/2
    for(let i=1;i<p.length;i++){
      const a=p[i-1],b=p[i],dx=b[0]-a[0],dy=b[1]-a[1],l=Math.hypot(dx,dy);if(l<6)continue
      beside(flat([a,b]),w,(k,d,_,along)=>{if(d<w)g.z[k]=a[2]+(b[2]-a[2])*along/l;far[k]=Math.min(far[k],d-w)})
      if(Math.abs(b[2]-a[2])>4||p.length===2)town.stairs.push({from:a,to:b,w,steps:[0,l]})
    }
  }
  if(town.stairs.length)hills=relief(g)
  for(const {o,line} of roads)if(o.k!=='stairs'){
    const w=Math.min(600,o.w*U/2)
    if(o.k==='bridge'){
      const a=line[0],b=line.at(-1)!,l=Math.hypot(b[0]-a[0],b[1]-a[1]),z=Math.max(a[2],b[2])
      if(l>20)town.houses.push({id:o.id,x:(a[0]+b[0])/2,y:(a[1]+b[1])/2,z,turn:Math.atan2(b[1]-a[1],b[0]-a[0]),seed:1,cover:'slate',wall:'stone',moss:0,lit:0,bays:[],arches:[{x:0,y:0,w:l,d:w*2,h:16,n:Math.max(1,Math.round(l/110)),foot:-10,hump:12,parapet:true}]})
      continue
    }
    const onto=o.k==='path'?path:far
    beside(flat(line),w+60,(k,d)=>{if(d-w<onto[k])onto[k]=d-w})
    if(o.k==='lane')town.treads.push({line,w:w*.86})
  }
  // Ground with an outline. What comes later in the plan lies on top.
  const rings=plan.areas.map(o=>flat(way(o,false))),fields=town.fields!
  const base=crop(plan.base,0),grassy=(k:Area['k'])=>!paved.has(k)&&!bare.has(k)
  if(base)fields.push({shape:[[g.x,g.y],[g.x+g.cols*g.step,g.y],[g.x+g.cols*g.step,g.y+g.rows*g.step],[g.x,g.y+g.rows*g.step]],turn:0,crop:base,seed:1})
  plan.areas.forEach((o,n)=>{
    const made=o.crop??crop(o.k,Math.round((o.p[0][0]+o.p[0][1])*97)>>>0),shape=rings[n]
    if(made)fields.push({shape,turn:(o.angle??0)*deg,crop:made,seed:n+1})
    else{if(fields.length)fields.push({shape,turn:0,crop:'none',seed:1});fill(g,shape,k=>{kinds[k]=paved.has(o.k)?1:bare.has(o.k)?2:3})}
  })
  for(const h of plan.houses)if(!h.paint?.landmark){
    const [x,y]=at([h.b[0][0],h.b[0][1]],h.paint?.z),b=houseBox(h),reach=Math.max(b[2]-b[0],b[3]-b[1])*U/2
    const R=reach+90,i0=Math.max(0,Math.ceil((x-R-g.x)/g.step)),i1=Math.min(g.cols-1,(x+R-g.x)/g.step),j1=Math.min(g.rows-1,(y+R-g.y)/g.step)
    for(let j=Math.max(0,Math.ceil((y-R-g.y)/g.step));j<=j1;j++)for(let i=i0;i<=i1;i++){
      const k=j*g.cols+i,a=g.x+i*g.step-x,b=g.y+j*g.step-y,near=R-70*inTown[k];if(a*a+b*b>near*near*1.001)continue
      const t=clamp((R-Math.hypot(a,b))/70);if(t>inTown[k])inTown[k]=t
    }
  }
  // Grass and stones, in patches that are the same for the same place.
  const roll=dice(7),lattice=Float32Array.from({length:4096},()=>roll()),patch=(x:number,y:number)=>{const i=Math.floor(x),j=Math.floor(y),u=smooth(x-i),v=smooth(y-j),a=i&63,b=i+1&63,c=(j&63)*64,d=(j+1&63)*64;return (lattice[a+c]*(1-u)+lattice[b+c]*u)*(1-v)+(lattice[a+d]*(1-u)+lattice[b+d]*u)*v-.5}
  const {paving,grass}=g,bald=!grassy(plan.base)
  for(let j=0,k=0;j<g.rows;j++)for(let i=0;i<g.cols;i++,k++){
    // Out of town there are no patches, so nothing has to be worked out for them.
    const near=inTown[k],x=g.x+i*g.step,y=g.y+j*g.step,no=near?patch(x/50,y/50)*4:0,d=kinds[k]===1?-20:far[k],soil=kinds[k]?kinds[k]!==3:bald
    paving[k]=Math.max(1-clamp((d-4)/20),d>0&&d<60&&no>.55?.72*near:.12*near)
    const wild=soil?.08:.95;grass[k]=clamp((soil||!near?wild:wild+(clamp(.40+.13*no+patch(x/200+9,y/200)*.4)-wild)*near)*smooth((path[k]+7)/16))
  }

  for(const o of plan.cliffs)town.walls.push({line:flat(way(o,!o.z)),rock:o.rock??(o.k==='rock'?1:.3)})
  for(const o of plan.walls){
    const p=way(o.closed?{...o,p:[...o.p,o.p[0]],...o.z&&{z:[...o.z,o.z[0]]}}:o,false),high=o.h*UNITS,w=o.w*U
    if(w<18){town.walls.push({line:flat(p),rise:high});continue}
    townWall(town,p,w,high,o.tower?o.tower*U:0,o.id,roads.filter(q=>q.o.k!=='path').map(q=>q.line))
  }

  const posts=grid(roads.flatMap(q=>q.o.k==='path'?[]:q.line),([x,y])=>[x,y,x,y],240)
  for(const h of plan.houses){
    const p=h.paint,[x,y,z]=at([h.b[0][0],h.b[0][1]],p?.z)
    if(p?.landmark){
      const extra=landmark(g,p.landmark,{x,y,turn:p.turn??h.b[0][4]*deg,seed:(p.seed??lookOf(plan,h).seed)>>>8,accent:p.accent})
      for(const o of extra.houses)town.houses.push({...o,id:h.id})
      for(const o of extra.fields)fields.push(o)
      for(const key of ['walls','slabs','things','waters','cracks'] as const)for(const o of extra[key])(town[key] as object[]).push({...o,of:h.id})
      continue
    }
    let street:V2|undefined,best=Infinity
    for(const q of posts([x-240,y-240,x+240,y+240])){const d=Math.hypot(q[0]-x,q[1]-y);if(d<best){best=d;street=[q[0],q[1]]}}
    const made=build(plan,h,x,y,z,U,street)
    if(!p){town.houses.push(made);continue}
    const {landmark:_,z:__,...own}=p
    // Parts of its own replace all that the blocks would give. A colour chosen by hand goes before a painted roof.
    town.houses.push({...made,...own.bays||own.towers?{bays:[],towers:[]}:{},...own.cover&&h.c===undefined?{roof:undefined}:{},...own})
  }
  for(const {z,...o} of plan.painted?.things??[]){const [x,y]=at([o.x,o.y],z);town.things.push({...o,x,y})}
  for(const {z,...o} of plan.painted?.slabs??[]){const [x,y]=at([o.x,o.y],z);town.slabs.push({...o,x,y})}
  const count=plan.trees.length/4,skip=Math.max(1,count/mostTrees)
  for(let n=0;n<count;n+=skip){
    const i=Math.floor(n)*4,kind=plan.trees[i+3],[x,y]=at([plan.trees[i],plan.trees[i+1]]),size=plan.trees[i+2]*U/2
    town.things.push(kind===5?{kind:'bush',x,y}:{kind:'tree',x,y,size:Math.min(120,size),...leaves[kind]&&{colors:[leaves[kind]!]}})
  }
  for(let i=0;i<plan.props.length;i+=4){
    const [kind,more]=small[propKinds[plan.props[i+3]]]??['crate'],[x,y]=at([plan.props[i],plan.props[i+1]])
    town.things.push({kind,x,y,turn:plan.props[i+2]*deg,...more})
  }
  return town
}
/** Calls `fn` for every place of the grid inside an outline. */
function fill(g:Ground,ring:V2[],fn:(k:number)=>void){
  const [,top,,bottom]=boxOf(ring)
  for(let j=Math.max(0,Math.ceil((top-g.y)/g.step));j<=Math.min(g.rows-1,(bottom-g.y)/g.step);j++){
    const y=g.y+j*g.step,cuts:number[]=[]
    ring.forEach((a,k)=>{const b=ring[(k+1)%ring.length];if(a[1]>y!==b[1]>y)cuts.push(a[0]+(b[0]-a[0])*(y-a[1])/(b[1]-a[1]))})
    cuts.sort((a,b)=>a-b)
    for(let k=0;k+1<cuts.length;k+=2)for(let i=Math.max(0,Math.ceil((cuts[k]-g.x)/g.step));i<=Math.min(g.cols-1,(cuts[k+1]-g.x)/g.step);i++)fn(j*g.cols+i)
  }
}
/** A wall as thick as a room: masonry with battlements, round towers, and a gate where a street goes through. */
function townWall(town:Town,p:V3[],w:number,high:number,tower:number,id:string,streets:V3[][]){
  const g=town.ground,rest=(x:number,y:number,more:Partial<House>):House=>({id,x,y,z:groundAt(g,x,y),turn:0,seed:7,cover:'slate',wall:'stone',moss:.2,lit:0,bays:[],...more})
  const line=dense(p.map(([x,y]):Point=>[x,y]),110),crosses=(a:Point,b:Point)=>streets.some(s=>s.some((q,i)=>{
    if(!i)return false
    const c=s[i-1],side=(u:Point|V3,v:Point|V3,t:Point|V3)=>(v[0]-u[0])*(t[1]-u[1])-(v[1]-u[1])*(t[0]-u[0])
    return side(a,b,c)*side(a,b,q)<0&&side(c,q,a)*side(c,q,b)<0
  }))
  for(let i=1;i<line.length;i++){
    const a=line[i-1],b=line[i],l=Math.hypot(b[0]-a[0],b[1]-a[1]);if(l<2)continue
    const za=groundAt(g,...a),zb=groundAt(g,...b),z=Math.min(za,zb),tall=high+Math.abs(za-zb),teeth=[]
    for(let u=-l/2+9;u<l/2;u+=18)teeth.push({x:u,y:w/2-3,w:9,d:5,h:tall+9})
    town.houses.push(rest((a[0]+b[0])/2,(a[1]+b[1])/2,{z,turn:Math.atan2(b[1]-a[1],b[0]-a[0])+(b[0]<a[0]?Math.PI:0),...l>70&&crosses(a,b)?{arches:[{x:0,y:0,w:l,d:w,h:tall,n:1}],piers:teeth.map(t=>({...t,h:tall+9}))}:{piers:[{x:0,y:0,w:l+2,d:w,h:tall},...teeth]}}))
  }
  if(tower)for(const [x,y] of dense(p.map(([x,y]):Point=>[x,y]),tower,true))town.houses.push(rest(x,y,{towers:[{x:0,y:0,r:w*1.1,h:high*1.45,cap:0,crown:true}]}))
}
