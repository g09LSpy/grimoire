// A drawn town: ground, streets, walls, houses and trees as plain numbers. The picture follows from them at every zoom.
// A chart keeps it in one optional field, so every map without one is stored and opened as before.
import type {Point} from '../model.ts'
import {checksHouse,checksPainted,type HousePaint,type Painted} from './painting.ts'
import {crops} from './painted/town.ts'

export type Box=[number,number,number,number]
export const roofs=['gable','hip','cone','flat','dome','gambrel','shed','spire'] as const
export type Roof=typeof roofs[number]
/** Middle x and y, size across the ridge, size along it, angle of the ridge in degrees, height in feet, roof, and 1 when
 *  the start of the ridge runs into the roof beside it. */
export type Block=[number,number,number,number,number,number,number,number?]
/** What a DM can hang on a house, a landmark or a place. */
type Told={name?:string,info?:string,note?:string,link?:string,entityId?:string,dm?:boolean}
export type House=Told&{id:string,b:Block[],
  /** The look of the district, and which of its colours. */
  d?:string,c?:number,
  /** A landmark: named from further away. */
  big?:boolean,
  /** The street that made it. Making that street again replaces it, unless it is kept. */
  from?:string,keep?:boolean,
  /** Details for the painted look. A landmark needs a block too, for the drawn look and for the tools. */
  paint?:HousePaint}
/** The height of the ground at each point of a line, in thirds of a foot, when the map brings its own land. */
type Raised={z?:number[]}
export const areaKinds=['grass','meadow','heath','forest','dirt','mud','sand','gravel','rock','cave','snow','ice','swamp','cobble','flagstone','marble','planks','brick','lava','water','sea','deep','field','garden','plain'] as const
export type Area=Raised&{id:string,k:typeof areaKinds[number],p:Point[],c?:string,a?:number,soft?:number,angle?:number,
  /** For the painted look: what grows there. Its rows follow `angle`. */
  crop?:typeof crops[number]}
export const roadKinds=['main','street','lane','path','stairs','bridge'] as const
export type Road=Raised&{id:string,k:typeof roadKinds[number],p:Point[],w:number,name?:string}
/** An edge in the land. The low side is on the right hand of whoever follows the points. */
export type Cliff=Raised&{id:string,k:'rock'|'terrace',p:Point[],w:number,
  /** For the painted look: how much of it, from 0 to 1, is living rock. */
  rock?:number}
export type Wall=Raised&{id:string,p:Point[],w:number,h:number,tower?:number,closed?:boolean}
export const nameKinds=['city','district','place','street','water','small'] as const
export type Name={id:string,t:string,k:typeof nameKinds[number],p:Point[],dm?:boolean}
export type Stamp=Told&{id:string,art:string,x:number,y:number,w:number,a?:number,big?:boolean}
/** The colours and habits of the houses of one district. */
export type Look={roofs:string[],cover:string,ridge?:string,trim?:string}
export const covers=['tile','slate','shingle','thatch','copper','stone'] as const
export const treeKinds=['oak','dark oak','pine','blossom','autumn','bush','cypress','willow'] as const
export type District={id:string,name?:string,p:Point[]}
export type Plan={v:1,base:Area['k'],tint?:string,
  /** For a small model of a whole land: how many feet a cell is to whoever draws or paints it. The scale of the map stays the true one. */
  model?:number,
  /** Where the light comes from, in degrees clockwise from the top of the map. */
  sun?:number,
  looks:Record<string,Look>,areas:Area[],cliffs:Cliff[],roads:Road[],walls:Wall[],houses:House[],stamps:Stamp[],names:Name[],districts:District[],
  /** Four numbers to a tree: x, y, width and kind. */
  trees:number[],
  /** Four numbers to a small thing on the street: x, y, angle and kind. */
  props:number[],
  /** The painted look. A map without it is drawn. */
  painted?:Painted}

export const emptyPlan=():Plan=>({v:1,base:'grass',looks:{plain:{roofs:['#a5523c','#94452f','#b2654a'],cover:'tile'}},areas:[],cliffs:[],roads:[],walls:[],houses:[],
  stamps:[],names:[],districts:[],trees:[],props:[]})

const feet:Record<string,number>={ft:1,m:3.28084,km:3280.84,mi:5280}
// The sizes at which a town can be founded.
const modelled=(v:unknown):v is number=>typeof v==='number'&&v>=8&&v<=600
/** How many feet one cell is for drawing, painting and zooming. Distances on the map follow from its scale and unit alone. */
export const feetPerCell=(chart:{unit:string,scale:number,city?:{model?:number}})=>modelled(chart.city?.model)?chart.city.model:chart.scale*(feet[chart.unit]??1)

const hex=/^#[0-9a-f]{6}$/i
// A map has at most 128 cells a side. What lies far beyond it, or is finer than anyone can see, can only do harm.
const num=(v:unknown):v is number=>typeof v==='number'&&Number.isFinite(v)&&Math.abs(v)<=1000
const size=(v:unknown,least=1e-5,most=200):v is number=>num(v)&&v>=least&&v<=most
const tall=(v:unknown):v is number=>typeof v==='number'&&v>=0&&v<=20000
const points=(p:unknown,least:number)=>Array.isArray(p)&&p.length>=least&&p.length<=20000&&p.every(q=>Array.isArray(q)&&q.length===2&&q.every(num))
const raised=(o:Raised&{p:Point[]})=>o.z===undefined||Array.isArray(o.z)&&o.z.length===o.p.length&&o.z.every(v=>typeof v==='number'&&Math.abs(v)<=1e4)
const text=(v:unknown,most=20000)=>v===undefined||typeof v==='string'&&v.length<=most
const told=(o:Told)=>text(o.name,200)&&text(o.info)&&text(o.note)&&text(o.link,200)&&text(o.entityId,200)&&(o.dm===undefined||typeof o.dm==='boolean')
/** Nothing here is trusted: a plan can come from a file. */
export function isPlan(value:unknown):value is Plan{
  const c=value as Plan
  if(!c||typeof c!=='object'||c.v!==1||!areaKinds.includes(c.base)||c.tint!==undefined&&!hex.test(c.tint)||c.sun!==undefined&&!num(c.sun)||c.model!==undefined&&!modelled(c.model))return false
  if(!c.looks||typeof c.looks!=='object'||Array.isArray(c.looks)||!Object.keys(c.looks).length||Object.values(c.looks).some(l=>!l||!Array.isArray(l.roofs)||!l.roofs.length||!l.roofs.every(x=>hex.test(x))||
    !(covers as readonly string[]).includes(l.cover)||l.ridge!==undefined&&!hex.test(l.ridge)||l.trim!==undefined&&!hex.test(l.trim)))return false
  const lists=['areas','cliffs','roads','walls','houses','stamps','names','districts'] as const,ids=new Set<string>()
  for(const key of lists){
    const list=c[key] as {id:string}[]
    if(!Array.isArray(list)||list.length>50000)return false
    for(const o of list){
      if(!o||typeof o.id!=='string'||!o.id||o.id.length>80||ids.has(o.id))return false
      ids.add(o.id)
    }
  }
  return c.areas.every(o=>areaKinds.includes(o.k)&&points(o.p,3)&&raised(o)&&(o.crop===undefined||crops.includes(o.crop))&&(o.c===undefined||hex.test(o.c))&&[o.a,o.soft,o.angle].every(v=>v===undefined||num(v)))&&
    c.cliffs.every(o=>['rock','terrace'].includes(o.k)&&points(o.p,2)&&raised(o)&&size(o.w)&&(o.rock===undefined||num(o.rock)&&o.rock>=0&&o.rock<=1))&&
    c.roads.every(o=>roadKinds.includes(o.k)&&points(o.p,2)&&raised(o)&&size(o.w)&&text(o.name,200))&&
    c.walls.every(o=>points(o.p,2)&&raised(o)&&size(o.w)&&tall(o.h)&&(!o.tower||size(o.tower,1e-3)))&&
    c.houses.every(o=>Array.isArray(o.b)&&o.b.length>0&&o.b.length<=40&&o.b.every(b=>Array.isArray(b)&&b.length>=7&&b.length<=8&&[b[0],b[1],b[4]].every(num)&&size(b[2])&&size(b[3])&&tall(b[5])&&!!roofs[b[6]]&&(b[7]===undefined||num(b[7])))&&
      text(o.d,80)&&(o.c===undefined||num(o.c)&&Number.isInteger(o.c)&&o.c>=0)&&told(o)&&(o.paint===undefined||checksHouse(o.paint)))&&
    (c.painted===undefined||checksPainted(c.painted))&&
    c.stamps.every(o=>typeof o.art==='string'&&/^[a-z0-9-]{1,48}$/.test(o.art)&&num(o.x)&&num(o.y)&&size(o.w)&&(o.a===undefined||num(o.a))&&told(o))&&
    c.names.every(o=>nameKinds.includes(o.k)&&typeof o.t==='string'&&o.t.length<=200&&points(o.p,1))&&
    c.districts.every(o=>points(o.p,3)&&text(o.name,200))&&
    [c.trees,c.props].every(l=>Array.isArray(l)&&l.length%4===0&&l.length<=400000&&l.every(num))&&
    c.trees.every((v,i)=>i%4<2||(i%4===2?size(v):Number.isInteger(v)&&v>=0&&v<8))&&c.props.every((v,i)=>i%4<3||Number.isInteger(v)&&v>=0)
}

const renamed=<T extends {id:string}>(list:T[],by:string)=>list.map((o,i)=>({...o,id:by+i}))
/** The town as players may see it. Private places go, and so does all that only the DM should read. What a house is built
 *  like cannot be a secret: a hole in the street would give it away. A painted landmark is a secret, because its shape says
 *  what it is. */
export function publicPlan(plan:Plan):Plan{
  const strip=<T extends Told>({note,link,entityId,dm,info,name,...rest}:T)=>(dm?rest:{...rest,...name?{name}:{},...info?{info}:{}}) as unknown as T
  return {...plan,houses:plan.houses.filter(h=>!(h.dm&&h.paint?.landmark)).map((h,i)=>{const {from,keep,big,...open}=strip(h);return {...open,id:'h'+i,...big&&!h.dm?{big}:{}}}),
    // Names of the DM's own making do not travel in an id either.
    stamps:plan.stamps.filter(s=>!s.dm).map((s,i)=>({...strip(s),id:'s'+i})),names:renamed(plan.names.filter(n=>!n.dm),'n'),
    areas:renamed(plan.areas,'a'),roads:renamed(plan.roads,'r'),cliffs:renamed(plan.cliffs,'c'),walls:renamed(plan.walls,'w'),
    // The shape of a district is a tool of the DM. Its name is on the map as a name.
    districts:[]}
}

// Corners of a block, in order round it.
export function corners([x,y,w,l,a]:Block):Point[]{
  const t=a*Math.PI/180,c=Math.cos(t),s=Math.sin(t)
  return [[-l/2,-w/2],[l/2,-w/2],[l/2,w/2],[-l/2,w/2]].map(([u,v])=>[x+u*c-v*s,y+u*s+v*c] as Point)
}
export const boxOf=(p:Point[]):Box=>{
  let l=Infinity,t=Infinity,r=-Infinity,b=-Infinity
  for(const [x,y] of p){if(x<l)l=x;if(x>r)r=x;if(y<t)t=y;if(y>b)b=y}
  return [l,t,r,b]
}
export const houseBox=(h:House)=>boxOf(h.b.flatMap(corners))
export const grow=([l,t,r,b]:Box,by:number):Box=>[l-by,t-by,r+by,b+by]
export const meets=(a:Box,b:Box)=>a[0]<=b[2]&&a[2]>=b[0]&&a[1]<=b[3]&&a[3]>=b[1]
export function inside(p:Point,ring:Point[]){
  let odd=false
  for(let i=0,j=ring.length-1;i<ring.length;j=i++){
    const [x,y]=ring[i],[u,v]=ring[j]
    if((y>p[1])!==(v>p[1])&&p[0]<(u-x)*(p[1]-y)/(v-y)+x)odd=!odd
  }
  return odd
}

/** Finds what is near a place without looking at all of it. */
export function grid<T>(items:T[],box:(item:T)=>Box,cell:number){
  const cells=new Map<number,number[]>(),boxes=items.map(box),large:number[]=[],key=(x:number,y:number)=>x*65536+y
  const at=(v:number)=>Math.max(0,Math.min(65535,Math.floor(v/cell)+1024))
  boxes.forEach((b,i)=>{
    const [l,t,r,d]=b.map(at)
    // Something that covers much of the map is looked at every time.
    if((r-l+1)*(d-t+1)>400){large.push(i);return}
    for(let y=t;y<=d;y++)for(let x=l;x<=r;x++){const k=key(x,y),list=cells.get(k);if(list)list.push(i);else cells.set(k,[i])}
  })
  /** In the order they were given. */
  return (area:Box):T[]=>{
    const found=new Set<number>(),[l,t,r,b]=area.map(at)
    for(const i of large)if(meets(boxes[i],area))found.add(i)
    if((r-l+1)*(b-t+1)>cells.size)boxes.forEach((o,i)=>{if(meets(o,area))found.add(i)})
    else for(let y=t;y<=b;y++)for(let x=l;x<=r;x++)for(const i of cells.get(key(x,y))??[])if(meets(boxes[i],area))found.add(i)
    return [...found].sort((a,b)=>a-b).map(i=>items[i])
  }
}
/** The same numbers for the same seed, on every machine. */
export function dice(seed:number|string){
  let n=0
  if(typeof seed==='number')n=seed|0
  else for(let i=0;i<seed.length;i++)n=Math.imul(n^seed.charCodeAt(i),0x5bd1e995)^n>>>13
  return ()=>{
    n=n+0x6d2b79f5|0
    let t=Math.imul(n^n>>>15,1|n)
    t=t+Math.imul(t^t>>>7,61|t)^t
    return ((t^t>>>14)>>>0)/4294967296
  }
}

/** The plan with every house and landmark that leads somewhere passed through `fn`. The same plan when nothing changes. */
export function mapTold(plan:Plan,fn:(o:{link?:string,entityId?:string})=>{link?:string,entityId?:string}):Plan{
  const each=<T extends Told>(list:T[])=>{
    let changed=false
    const next=list.map(o=>{
      if(o.link===undefined&&o.entityId===undefined)return o
      const {link,entityId}=fn(o)
      if(link===o.link&&entityId===o.entityId)return o
      changed=true
      const {link:_a,entityId:_b,...rest}=o
      return {...rest,...link!==undefined?{link}:{},...entityId!==undefined?{entityId}:{}} as T
    })
    return changed?next:list
  }
  const houses=each(plan.houses),stamps=each(plan.stamps)
  return houses===plan.houses&&stamps===plan.stamps?plan:{...plan,houses,stamps}
}
/** The places that lead somewhere. Also asked of maps that cannot be opened, so it takes nothing for granted. */
export const tellers=(plan?:Plan):Told[]=>[plan?.houses,plan?.stamps].flatMap(l=>Array.isArray(l)?l as Told[]:[]).filter(o=>o?.link!==undefined||o?.entityId!==undefined)
/** The look of a house and its colour, the same in every view. */
export function lookOf(plan:Plan,h:House):{look:Look,color:string,seed:number}{
  const look=Object.hasOwn(plan.looks,h.d??'')?plan.looks[h.d!]:Object.values(plan.looks)[0],[x,y,w,l]=h.b[0]
  // From where it stands and not from its id, because players get other ids.
  const seed=Math.round(x*8191)^Math.imul(Math.round(y*8191),0x9e3779b1)^Math.round(w*l*65536)
  return {look,seed,color:look.roofs[(h.c??(seed>>>5))%look.roofs.length]}
}
