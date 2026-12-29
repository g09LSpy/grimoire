// Founds a whole town from a few choices. Everything it makes is ordinary: streets, houses and trees that can be changed.
import type {Point} from '../model.ts'
import {alongStreet,fillYards,ground,scatterTrees,type Habit} from './build.ts'
import {boxOf,corners,dice,emptyPlan,inside,type Block,type House,type Look,type Plan,type Road} from './plan.ts'
import {round3} from './paint.ts'

type Style=Omit<Habit,'look'>&{name:string,look:Look}
const base={gap:[0,2],yard:[0,2],along:.4,wing:.35,askew:2,roofs:[0,0,0,1],full:.95,sheds:3,trees:5,treeKinds:[0,0,5,1],gardens:2,props:18} satisfies Partial<Habit>
/** Ways of building that a quarter can follow. */
export const styles:Record<string,Style>={
  market:{...base,name:'Merchants · tiled rows',wide:[20,36],deep:[28,44],high:[28,42],look:{roofs:['#a9553b','#b4634a','#9c4a38','#a35f42','#8c4636'],cover:'tile',ridge:'#d9b48c'}},
  noble:{...base,name:'Nobles · villas and gardens',wide:[32,52],deep:[30,42],gap:[8,26],yard:[5,14],high:[24,34],along:.7,wing:.6,roofs:[1,1,0],trees:12,treeKinds:[6,3,0,5],gardens:3,props:6,look:{roofs:['#7c9a8e','#8aa79a','#6d8d82','#b4a98f','#c2b69a'],cover:'slate',ridge:'#e8dfc4'}},
  scholar:{...base,name:'Scholars · blue slate',wide:[22,36],deep:[26,38],gap:[0,7],high:[28,42],trees:7,look:{roofs:['#53627a','#5d6b83','#4a5670','#66708a'],cover:'slate',ridge:'#aeb8c4'}},
  craft:{...base,name:'Crafts · dark shingle',wide:[24,42],deep:[26,42],gap:[0,7],high:[20,34],along:.5,askew:3,roofs:[0,0,5,6,3],trees:2,gardens:.4,props:32,look:{roofs:['#5e4038','#6d4a3c','#4f3a36','#7a4f3b'],cover:'shingle',ridge:'#a9826a'}},
  poor:{...base,name:'Poor · small and patched',wide:[16,26],deep:[18,30],gap:[0,6],yard:[0,4],high:[13,24],along:.5,wing:.5,askew:8,roofs:[0,0,1,6],sheds:5,props:42,look:{roofs:['#c08a3c','#4f7f80','#a8503f','#7d5b84','#8a9350','#a88958'],cover:'shingle',ridge:'#ead9ae'}},
  farm:{...base,name:'Farmers · thatch',wide:[20,34],deep:[20,30],gap:[8,30],yard:[4,14],high:[14,22],along:.65,askew:7,full:.8,trees:9,gardens:4,props:12,look:{roofs:['#b69a5e','#a88b50','#c0a66b','#8b6b4a'],cover:'thatch',ridge:'#d8c48f'}},
  stone:{...base,name:'Old stone · flat roofs',wide:[22,40],deep:[24,40],roofs:[3,3,1,4],high:[18,34],trees:3,look:{roofs:['#bda884','#ae9a78','#c9b692','#a08c6c'],cover:'stone',ridge:'#e2d3ae'}},
  north:{...base,name:'North · tall and steep',wide:[18,28],deep:[30,46],gap:[2,10],high:[34,50],along:.15,roofs:[0,0,5],trees:7,treeKinds:[2,2,1],look:{roofs:['#6d5647','#7b4a3c','#59606a','#8a6a50'],cover:'shingle',ridge:'#c9b694'}}
}
export const habitOf=(name:string):Habit=>{const {look,name:_,...rest}=styles[name]??styles.market;return {...rest,look:Object.hasOwn(styles,name)?name:'market'}}
export const withLook=(plan:Plan,name:string):Plan=>Object.hasOwn(plan.looks,name)?plan:{...plan,looks:{...plan.looks,[name]:(styles[name]??styles.market).look}}

export type Wish={seed:string,size:'village'|'town'|'city',river:boolean,wall:boolean}
const reach={village:560,town:950,city:1750}
/** The point at this part of a line. */
function at(p:Point[],t:number):Point{
  const n=(p.length-1)*Math.max(0,Math.min(1,t)),i=Math.min(p.length-2,Math.floor(n)),k=n-i
  return [p[i][0]+(p[i+1][0]-p[i][0])*k,p[i][1]+(p[i+1][1]-p[i][1])*k]
}
/** A new town in the middle of a map of this size, in cells. */
export function found({seed,size,river,wall}:Wish,cols:number,rows:number,feet:number):Plan{
  if(!(feet>=8&&feet<=600))throw Error('A drawn town needs a map of 8 to 300 feet to a cell.')
  const ft=1/feet,r=dice(seed+size),plan=emptyPlan(),c:Point=[cols*(.46+r()*.08),rows*(.46+r()*.08)],far=Math.hypot(cols,rows)
  const R=Math.min(reach[size]*ft,Math.min(cols,rows)*.46),turn=r()*360,ring=(k:number,wild=.1,n=16):Point[]=>Array.from({length:n},(_,i)=>{
    const a=i/n*Math.PI*2,q=R*k*(1+Math.sin(a*2+turn)*wild*.7+(r()-.5)*wild);return [c[0]+Math.cos(a)*q*1.08,c[1]+Math.sin(a)*q] as Point})
  const names=size==='village'?['farm']:size==='town'?['market','craft','poor','farm']:['market','noble','scholar','craft','poor','stone']
  plan.looks=Object.fromEntries([...names,'stone','farm'].map(k=>[k,styles[k].look]))
  const add=(k:Road['k'],p:Point[],w:number)=>{const o:Road={id:k+plan.roads.length,k,p,w:w*ft};plan.roads.push(o);return o}
  // The river passes beside the middle.
  const bed:Point[]=[],along=r()*Math.PI
  if(river){
    const side=R*(size==='village'?.55:.42),mid:Point=[c[0]-Math.sin(along)*side,c[1]+Math.cos(along)*side]
    for(let i=-7;i<=7;i++){const k=i*far/11,sway=Math.sin(i*1.1+turn)*R*.12;bed.push([mid[0]+Math.cos(along)*k-Math.sin(along)*sway,mid[1]+Math.sin(along)*k+Math.cos(along)*sway])}
    const w=(size==='village'?22:46)*ft,line=round3(bed).filter((_,i)=>i%3===0),bank=(s:number)=>line.map((p,i)=>{const a=line[Math.max(0,i-1)],b=line[Math.min(line.length-1,i+1)],d=Math.hypot(b[0]-a[0],b[1]-a[1])||1;return [p[0]-(b[1]-a[1])/d*w*s,p[1]+(b[0]-a[0])/d*w*s] as Point})
    plan.areas.push({id:'river',k:'water',p:[...bank(1),...bank(-1).reverse()]})
  }
  const wet=(p:Point)=>river&&inside(p,round3([...plan.areas[0].p,plan.areas[0].p[0]]))
  // Roads from every side come together on the square.
  const ways=size==='village'?3:size==='town'?5:7,radials:Point[][]=[]
  for(let i=0;i<ways;i++){
    const a=(i+r()*.4)/ways*Math.PI*2+turn,p:Point[]=[c]
    for(let k=1;k<=9;k++){const q=R*k*.22*(k>5?1.3:1),b=a+Math.sin(k*.9+i)*.13+(r()-.5)*.08;p.push([c[0]+Math.cos(b)*q*1.05,c[1]+Math.sin(b)*q])}
    radials.push(p);add('main',p,size==='village'?16:24)
  }
  // Streets run from one road to the next, at a height of their own in every slice, so that no two towns are a spider's web.
  const rings=size==='village'?[]:size==='town'?[.22,.42,.62,.83]:[.15,.27,.39,.51,.63,.75,.88]
  radials.sort((a,b)=>Math.atan2(a[4][1]-c[1],a[4][0]-c[0])-Math.atan2(b[4][1]-c[1],b[4][0]-c[0]))
  const lines=radials.map(p=>round3(p)),on=(i:number,k:number)=>lines[(i+ways)%ways].reduce((m,q)=>Math.abs(Math.hypot(q[0]-c[0],q[1]-c[1])-R*k)<Math.abs(Math.hypot(m[0]-c[0],m[1]-c[1])-R*k)?q:m)
  for(let i=0;i<ways&&rings.length;i++){
    let below:Point[]|undefined
    for(const [n,k] of rings.entries()){
      const shift=(r()-.5)*.05,a=on(i,k+shift),b=on(i+1,k+(r()-.5)*.05),from=Math.atan2(a[1]-c[1],a[0]-c[0]),span=((Math.atan2(b[1]-c[1],b[0]-c[0])-from)%(Math.PI*2)+Math.PI*2)%(Math.PI*2)
      const u=Math.hypot(a[0]-c[0],a[1]-c[1]),v=Math.hypot(b[0]-c[0],b[1]-c[1]),bow=(r()-.45)*.16,all=Math.max(3,Math.round(span*(3+k*5)))
      const arc=Array.from({length:all+1},(_,q)=>{const t=q/all,d=(u+(v-u)*t)*(1+Math.sin(t*Math.PI)*bow+(q&&q<all?(r()-.5)*.035:0)),e=from+span*t;return [c[0]+Math.cos(e)*d,c[1]+Math.sin(e)*d] as Point})
      const whole=r()<.86||n===0
      if(whole)add('street',arc,n===1||n===rings.length-1?17:13)
      if(below&&whole)for(let t=1,cuts=Math.max(1,Math.round(span*R*k*feet/210));t<cuts;t++){
        const q=(t+(r()-.5)*.5)/cuts,p=at(below,q),o=at(arc,Math.min(.97,Math.max(.03,q+(r()-.5)*.08)))
        if(r()<.9)add('lane',[p,[(p[0]+o[0])/2+(r()-.5)*24*ft,(p[1]+o[1])/2+(r()-.5)*24*ft],o],9)
      }
      if(whole)below=arc
    }
  }
  // Where a road crosses the river it is a bridge.
  for(const o of river?plan.roads.slice():[]){
    const p=round3(o.p)
    let from=-1
    for(let i=0;i<p.length;i++){
      if(wet(p[i])&&from<0)from=i
      if(from>=0&&!wet(p[i])){if(o.k!=='lane'){const a=p[Math.max(0,from-2)],b=p[Math.min(p.length-1,i+1)];plan.roads.push({id:'bridge'+plan.roads.length,k:'bridge',p:[a,b],w:o.w})}from=-1}
    }
  }
  const square=ring(size==='village'?.09:.085,.16,8);plan.areas.push({id:'square',k:size==='village'?'dirt':'flagstone',p:square,c:'#d6c8a4'})
  const edge=ring(1,.06,22),smooth=round3([...edge,edge[0]])
  if(wall&&size!=='village')plan.walls.push({id:'wall',p:ring(1.07,.05,26),w:12*ft,h:32,tower:150*ft,closed:true})
  plan.areas.unshift({id:'earth',k:'dirt',p:edge,c:'#ab9c6c',a:.55,soft:R*.12})
  const put=(id:string,spot:Point,b:[number,number,number,number,number,number,number,number?][],d:string,a=0)=>{
    const s=Math.sin(a*Math.PI/180),q=Math.cos(a*Math.PI/180)
    const house:House={id,d,c:0,big:true,keep:true,b:b.map(([x,y,w,l,t,h,k,j])=>[spot[0]+(x*q-y*s)*ft,spot[1]+(x*s+y*q)*ft,w*ft,l*ft,t+a,h,k,...j?[j]:[]] as Block)}
    if(!wet(spot))plan.houses.push(house)
  }
  const beside=(k:number,i:number):Point=>{const a=i*2.4+turn+.35;return [c[0]+Math.cos(a)*R*k,c[1]+Math.sin(a)*R*k]}
  if(size==='village')put('chapel',beside(.2,0),[[0,0,26,46,0,28,0],[0,-28,17,17,0,52,7]],'stone',turn)
  else{
    put('temple',beside(.145,0),[[0,0,46,104,0,48,0],[0,12,36,84,90,44,0],[0,-52,28,28,0,96,7],[0,12,26,26,0,72,4]],'stone',turn)
    put('hall',beside(.15,1),[[0,0,48,96,0,42,1],[-40,0,24,24,0,70,2],[40,0,24,24,0,70,2]],'market',turn+30)
    put('keep',beside(.68,2),[[0,0,96,96,0,34,3],[0,0,54,54,0,72,3],[-48,-48,30,30,0,64,2],[48,-48,30,30,0,64,2],[48,48,30,30,0,64,2],[-48,48,30,30,0,64,2]],'stone',turn)
  }
  const land=ground(plan,feet,[square]),sectors=names.length
  // Each quarter is a slice of the town, but the heart belongs to the merchants.
  const quarter=(p:Point)=>{const d=Math.hypot(p[0]-c[0],p[1]-c[1])/R,a=(Math.atan2(p[1]-c[1],p[0]-c[0])+Math.PI*2+turn)%(Math.PI*2);return d<.3?names[0]:names[Math.floor(a/(Math.PI*2)*sectors)%sectors]}
  const inTown=(p:Point)=>inside(p,smooth)
  for(const o of plan.roads.filter(o=>['main','street','lane'].includes(o.k)).sort((a,b)=>b.w-a.w)){
    const p=round3(o.p)
    for(let i=0;i<p.length-1;i+=6){
      const part=p.slice(i,i+7),m=part[part.length>>1]
      if(part.length<2||m[0]<0||m[1]<0||m[0]>cols||m[1]>rows)continue
      const h=habitOf(inTown(m)?quarter(m):'farm'),out=!inTown(m)
      plan.houses.push(...alongStreet({...o,p:part},out?{...h,full:.22}:h,land,feet,{seed:o.id+'.'+i}).filter(x=>x.b[0][0]>.2&&x.b[0][1]>.2&&x.b[0][0]<cols-.2&&x.b[0][1]<rows-.2))
    }
  }
  fillYards(plan,smooth,{...habitOf(names[0]),sheds:2.4,trees:7,gardens:size==='village'?1.6:1.2,props:16},land,feet,'yards')
  // Fields lie in blocks of strips, with woods beyond them.
  const all:Point[]=[[.3,.3],[cols-.3,.3],[cols-.3,rows-.3],[.3,rows-.3]]
  farmland(plan,all,Math.round((cols*rows*feet*feet/43560-R*R*Math.PI*feet*feet/43560)/16),land,feet,r)
  for(let i=0;i<9;i++){
    const a=i*.7+turn,q=R*(1.5+r()*1.1),m:Point=[c[0]+Math.cos(a)*q*1.3,c[1]+Math.sin(a)*q],s=R*(.25+r()*.4),blob=Array.from({length:9},(_,k)=>[m[0]+Math.cos(k*.698)*s*(.7+r()*.6),m[1]+Math.sin(k*.698)*s*(.7+r()*.6)] as Point)
    if(m[0]>-s&&m[1]>-s&&m[0]<cols+s&&m[1]<rows+s)scatterTrees(plan,blob.map(([x,y])=>[Math.max(.2,Math.min(cols-.2,x)),Math.max(.2,Math.min(rows-.2,y))] as Point),Math.min(260,Math.round(s*s*feet*feet/900)),[0,1,1,2],land,feet,r,[20,40],.9)
  }
  scatterTrees(plan,all,Math.min(4000,Math.round(cols*rows*feet*feet/90000)),[0,0,1,5],land,feet,r,[18,34],.4)
  return plan
}

const strips=['#b8a259','#a99a4e','#9aa150','#c2ad68','#8f9a4c','#a88f55','#b59a5c','#93a254']
/** Blocks of narrow strips, side by side, with a hedge round each block. */
export function farmland(plan:Plan,zone:Point[],blocks:number,land:ReturnType<typeof ground>,feet:number,r:()=>number,turn?:number,id='farm'){
  const ft=1/feet,[l,t,q,b]=boxOf(zone)
  let made=0
  blocks=Math.min(400,blocks)
  for(let tries=blocks*24;tries>0&&made<blocks;tries--){
    const m:Point=[l+(q-l)*r(),t+(b-t)*r()],n=3+Math.floor(r()*6),wide=(34+r()*26)*ft,long=(170+r()*190)*ft,a=(turn??Math.floor(r()*6)*30)+(r()-.5)*16,s=a*Math.PI/180
    const whole=corners([m[0],m[1],n*wide,long,a,0,0])
    if(!whole.every(p=>inside(p,zone))||!land.free(whole,6))continue
    land.add(whole)
    const lean=(r()-.5)*long*.24,spot=(u:number,v:number):Point=>{const x=u+v/(n*wide)*lean;return [+(m[0]+x*Math.cos(s)-v*Math.sin(s)).toFixed(3),+(m[1]+x*Math.sin(s)+v*Math.cos(s)).toFixed(3)]}
    for(let i=0;i<n;i++){
      const v=(i-n/2)*wide,k=long*(.5-r()*.05)
      plan.areas.push({id:id+made+'.'+i,k:r()<.16?'garden':'field',p:[spot(-k,v),spot(k,v),spot(k,v+wide),spot(-k,v+wide)],c:strips[Math.floor(r()*strips.length)],angle:Math.round(a)})
    }
    // The hedge has gaps, and a tree here and there.
    for(let u=-long/2;u<long/2;u+=11*ft)for(const v of [-n*wide/2-5*ft,n*wide/2+5*ft])if(r()<.72){const p=spot(u,v);plan.trees.push(p[0],p[1],+((r()<.08?24:9+r()*5)*ft).toFixed(3),r()<.12?0:5)}
    made++
  }
}
