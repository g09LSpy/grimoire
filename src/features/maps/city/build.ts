// Builds a town: houses along streets, back buildings, yards, trees and what stands in the street. The same seed always
// gives the same town. Streets, squares and landmarks are drawn first; everything here keeps clear of them.
import type {Point} from '../model.ts'
import {dense,round3} from './paint.ts'
import {boxOf,corners,dice,grid,grow,inside,meets,type Block,type Box,type House,type Plan,type Road} from './plan.ts'

/** The habits of the builders of one district, in feet. */
export type Habit={look:string,
  /** Width along the street, and depth away from it. */
  wide:[number,number],deep:[number,number],
  /** The room between two houses. Nothing makes a row. */
  gap:[number,number],
  /** Between the street and the front door. */
  yard:[number,number],
  high:[number,number],
  /** How likely the ridge follows the street, that a house has a wing, and that it stands a little askew. */
  along:number,wing:number,askew:number,
  roofs:number[],
  /** How many of the places along a street get a house. */
  full:number,
  /** Back buildings, trees and small things, to an acre. */
  sheds?:number,trees?:number,treeKinds?:number[],gardens?:number,props?:number}

type Quad={p:Point[],b:Box}
const apart=(a:Point[],b:Point[])=>{
  for(const s of [a,b])for(let i=0;i<s.length;i++){
    const [x,y]=s[i],[u,v]=s[(i+1)%s.length],nx=v-y,ny=x-u
    let l=Infinity,r=-Infinity,t=Infinity,d=-Infinity
    for(const [p,q] of a){const n=p*nx+q*ny;l=Math.min(l,n);r=Math.max(r,n)}
    for(const [p,q] of b){const n=p*nx+q*ny;t=Math.min(t,n);d=Math.max(d,n)}
    if(r<=t+1e-9||d<=l+1e-9)return true
  }
  return false
}
const between=(r:()=>number,[a,b]:[number,number])=>a+(b-a)*r()
const side=(p:Point,a:Point,b:Point)=>{
  const u=b[0]-a[0],v=b[1]-a[1],t=Math.max(0,Math.min(1,((p[0]-a[0])*u+(p[1]-a[1])*v)/(u*u+v*v||1)))
  return Math.hypot(p[0]-a[0]-u*t,p[1]-a[1]-v*t)
}

/** Knows what ground is taken. */
export function ground(plan:Plan,feet:number,shut:Point[][]=[]){
  const ft=1/feet,cell=120*ft,taken=new Map<string,Quad[]>()
  const keys=(b:Box)=>{const out:string[]=[];for(let y=Math.floor(b[1]/cell);y<=Math.floor(b[3]/cell);y++)for(let x=Math.floor(b[0]/cell);x<=Math.floor(b[2]/cell);x++)out.push(x+','+y);return out}
  const add=(p:Point[])=>{const q={p,b:boxOf(p)};for(const k of keys(q.b)){const l=taken.get(k);if(l)l.push(q);else taken.set(k,[q])}}
  type Bar={a:Point,b:Point,w:number}
  const bars:Bar[]=[]
  const lines=(p:Point[],w:number,curved=true)=>{const l=curved?round3(p):p;for(let i=1;i<l.length;i++)bars.push({a:l[i-1],b:l[i],w})}
  for(const r of plan.roads)lines(r.p,r.w/2+(r.k==='path'?0:1.5*ft))
  for(const w of plan.walls)lines(w.closed?[...w.p,w.p[0]]:w.p,w.w/2+9*ft,false)
  for(const c of plan.cliffs)lines(c.p,c.w*1.05)
  const near=grid(bars,({a,b,w})=>grow(boxOf([a,b]),w),cell)
  const closed=[...shut,...plan.areas.filter(a=>['water','sea','deep','lava','swamp','cave','cobble','flagstone','marble','plain','planks','field'].includes(a.k)).map(a=>a.p)].map(p=>{const q=p.length>2?round3([...p,p[0]]):p;return {p:q,b:boxOf(q)}})
  for(const h of plan.houses)for(const b of h.b)add(corners(b))
  for(const s of plan.stamps)add(corners([s.x,s.y,s.w*.86,s.w*.86,s.a??0,0,0]))
  /** Whether this shape stands clear of everything, with some feet to spare. */
  function free(p:Point[],spare=0){
    const b=grow(boxOf(p),spare*ft)
    const c:Point=[(b[0]+b[2])/2,(b[1]+b[3])/2],k=spare?1+spare*2*ft/Math.min(b[2]-b[0],b[3]-b[1]):1
    const q=spare?p.map(([x,y])=>[c[0]+(x-c[0])*k,c[1]+(y-c[1])*k] as Point):p
    for(const key of keys(b))for(const t of taken.get(key)??[])if(meets(t.b,b)&&!apart(t.p,q))return false
    const test=[...p,...p.map((a,i)=>{const d=p[(i+1)%p.length];return [(a[0]+d[0])/2,(a[1]+d[1])/2] as Point}),c]
    for(const {a,b:e,w} of near(b)){
      if(test.some(t=>side(t,a,e)<w)||inside(a,p)||inside(e,p))return false
    }
    return !closed.some(o=>meets(o.b,b)&&(test.some(t=>inside(t,o.p))||o.p.some(t=>inside(t,p))))
  }
  const distance=(p:Point,reach:number)=>near([p[0]-reach,p[1]-reach,p[0]+reach,p[1]+reach]).reduce((n,{a,b,w})=>Math.min(n,side(p,a,b)-w),reach)
  return {add,free,distance}
}
type Ground=ReturnType<typeof ground>

/** Houses along both sides of a street, or one. `zone` is where they may stand. */
export function alongStreet(road:Road,habit:Habit,land:Ground,feet:number,{seed=road.id as string|number,zone,sides=[-1,1] as number[],skip=0}:{seed?:string|number,zone?:Point[],sides?:number[],skip?:number}={}):House[]{
  const ft=1/feet,r=dice(seed),out:House[]=[],line=dense(road.p,4*ft),n=line.length
  if(n<4)return out
  for(const s of sides){
    let at=Math.round(skip/4)+Math.floor(r()*3)
    while(at<n-2){
      const front=between(r,habit.wide),steps=front/4,mid=at+steps/2
      if(mid>=n-1)break
      const gap=between(r,habit.gap),i=Math.floor(mid),a=line[Math.max(0,i-3)],b=line[Math.min(n-1,i+3)]
      const turn=Math.atan2(b[1]-a[1],b[0]-a[0]),nx=-Math.sin(turn)*s,ny=Math.cos(turn)*s
      if(r()>habit.full){at+=steps*(.6+r());continue}
      let placed=false
      for(const shrink of [1,.8]){
        const deep=between(r,habit.deep)*shrink,off=road.w/2+(between(r,habit.yard)+2+deep/2)*ft,c:Point=[line[i][0]+nx*off,line[i][1]+ny*off]
        const along=r()<habit.along,angle=turn*180/Math.PI+(r()-.5)*2*habit.askew+(along?0:90)
        const w=(along?deep:front*shrink)*ft,l=(along?front*shrink:deep)*ft,high=between(r,habit.high),roof=habit.roofs[Math.floor(r()*habit.roofs.length)]
        const main:Block=[c[0],c[1],w,l,angle,high,roof],shape=corners(main)
        if(zone&&!shape.every(p=>inside(p,zone))||!land.free(shape,habit.gap[1]>3?1:0))continue
        const blocks=[main]
        land.add(shape)
        if(r()<habit.wing)wing(blocks,main,r,land,ft,[nx,ny],zone)
        out.push({id:seed+'-'+(s>0?'r':'l')+out.length,b:blocks.map(tidy),d:habit.look,c:Math.floor(r()*12),from:road.id})
        placed=true
        break
      }
      at+=placed?steps+gap/4:Math.max(1,steps*.25)
    }
  }
  return out
}
const tidy=(b:Block)=>b.map((v,i)=>+v.toFixed(i<4?4:i===4?1:0)) as Block
/** A lower part at the back or the side, with its ridge running into the main roof. */
function wing(blocks:Block[],[x,y,w,l,a,h,roof]:Block,r:()=>number,land:Ground,ft:number,back:Point,zone?:Point[]){
  const t=a*Math.PI/180,u:Point=[Math.cos(t),Math.sin(t)],v:Point=[-u[1],u[0]]
  // Out of the long side, to the back if the ridge follows the street.
  const s=v[0]*back[0]+v[1]*back[1]>=0?1:-1,width=Math.min(w*(.6+r()*.25),l*.62),long=(8+r()*16)*ft,shift=(r()<.5?-1:1)*(l-width)/2*(r()<.6?1:r())
  const from:Point=[x+u[0]*shift+v[0]*s*w/2,y+u[1]*shift+v[1]*s*w/2]
  const b:Block=[from[0]+v[0]*s*long/2,from[1]+v[1]*s*long/2,width,long,a+90*s,h*.8,roof===1||roof===5?0:roof,1]
  // A shade smaller, as the wing touches the house it belongs to.
  const test=corners([b[0]+v[0]*s*.6*ft,b[1]+v[1]*s*.6*ft,width,long,b[4],0,0])
  if(zone&&!test.every(p=>inside(p,zone))||!land.free(test))return
  land.add(test);blocks.push(b)
}

/** Fills what is left of a quarter: sheds, gardens and trees, with things in the streets. */
export function fillYards(plan:Plan,zone:Point[],habit:Habit,land:Ground,feet:number,seed:string){
  const ft=1/feet,r=dice(seed),[l,t,q,b]=boxOf(zone),acres=(q-l)*(b-t)*feet*feet/43560
  const pick=():Point=>[l+(q-l)*r(),t+(b-t)*r()]
  const nearest=(p:Point)=>{
    let best=Infinity,turn=0
    for(const o of plan.roads){
      const [x,y,u,v]=boxOf(o.p)
      if(p[0]<x-.0001-200*ft||p[0]>u+200*ft||p[1]<y-200*ft||p[1]>v+200*ft)continue
      for(let i=1;i<o.p.length;i++){const d=side(p,o.p[i-1],o.p[i]);if(d<best){best=d;turn=Math.atan2(o.p[i][1]-o.p[i-1][1],o.p[i][0]-o.p[i-1][0])}}
    }
    return turn*180/Math.PI
  }
  let count=0
  for(let n=Math.round(acres*(habit.sheds??0)*5);n>0;n--){
    const p=pick()
    if(!inside(p,zone))continue
    const w=(9+r()*7)*ft,k=(12+r()*12)*ft,main:Block=[p[0],p[1],w,k,nearest(p)+(r()<.5?90:0)+(r()-.5)*8,9+r()*6,r()<.7?0:6],shape=corners(main)
    if(!shape.every(c=>inside(c,zone))||!land.free(shape,2))continue
    land.add(shape)
    plan.houses.push({id:seed+'-y'+count++,b:[tidy(main)],d:habit.look,c:Math.floor(r()*12),from:seed})
  }
  let plots=0
  for(let n=Math.round(acres*(habit.gardens??0)*5);n>0;n--){
    const p=pick()
    if(!inside(p,zone))continue
    const a=nearest(p)+(r()-.5)*6,shape=corners([p[0],p[1],(14+r()*16)*ft,(18+r()*24)*ft,a,0,0]).map(c=>c.map(v=>+v.toFixed(4)) as Point)
    if(!shape.every(c=>inside(c,zone))||!land.free(shape,2))continue
    land.add(shape);plan.areas.push({id:seed+'-g'+plots++,k:'garden',p:shape,angle:Math.round(a+(r()<.5?90:0)),c:['#7f9450','#8a8a4c','#8c7a4e'][Math.floor(r()*3)]})
  }
  scatterTrees(plan,zone,Math.round(acres*(habit.trees??0)),habit.treeKinds??[0,0,5],land,feet,r)
  for(let n=Math.round(acres*(habit.props??0)*4);n>0;n--){
    const p=pick()
    if(!inside(p,zone))continue
    const d=land.distance(p,30*ft)*feet
    // Beside the street, or in a yard.
    if(d<1||d>12&&r()<.6)continue
    const c=r(),k=c<.2?0:c<.36?1:c<.42?2:c<.6?5:c<.68?6:c<.8?8:c<.9?16:17
    const spot=corners([p[0],p[1],k===5?3*ft:4*ft,k===5?22*ft:k===2?9*ft:5*ft,0,0,0])
    if(land.free(spot)){land.add(spot);plan.props.push(+p[0].toFixed(4),+p[1].toFixed(4),Math.round(k===5?nearest(p)+90:r()*360),k)}
  }
}
/** Trees, singly and in clumps, where nothing stands. */
export function scatterTrees(plan:Plan,zone:Point[],count:number,kinds:number[],land:Ground,feet:number,r:()=>number,size:[number,number]=[14,30],clump=.45){
  const ft=1/feet,[l,t,q,b]=boxOf(zone)
  let made=0
  for(let tries=count*14;tries>0&&made<count;tries--){
    let p:Point=[l+(q-l)*r(),t+(b-t)*r()]
    const many=r()<clump?2+Math.floor(r()*5):1,kind=kinds[Math.floor(r()*kinds.length)]
    for(let i=0;i<many&&made<count;i++){
      const w=between(r,size)*(kind===5?.5:1)*ft
      if(inside(p,zone)&&land.free(corners([p[0],p[1],w*.72,w*.72,0,0,0]))){
        land.add(corners([p[0],p[1],w*.6,w*.6,0,0,0]))
        plan.trees.push(+p[0].toFixed(3),+p[1].toFixed(3),+w.toFixed(3),kind);made++
      }
      const a=r()*6.283,d=w*(.7+r()*.6);p=[p[0]+Math.cos(a)*d,p[1]+Math.sin(a)*d]
    }
  }
}
