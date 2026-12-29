// The painted look of a drawn town, as it is stored. All of it is optional: what is missing follows from the blocks.
// Places are places in the picture, like every other place in a plan. Sizes of painted parts are in thirds of a foot.
import {coverings,facings,landmarks,thingKinds,type House as Built,type Landmark,type Slab,type Thing} from './painted/town.ts'

export const lights=['day','night','parchment'] as const
export type Light=typeof lights[number]
/** Heights of the ground on a grid, from west to east and then to the south. `x`, `y` and `step` are in cells. `z` holds
 *  16-bit numbers, low byte first, in 32 steps to a third of a foot, as base64. The grid lies under the picture: a place
 *  at height z shows LEAN * z higher up. */
export type Land={x:number,y:number,step:number,cols:number,rows:number,z:string}
/** `z` is the height of the ground where it stands. Without it the picture decides. */
export type Placed<T>=Omit<T,'of'>&{z?:number}
export type Painted={
  /** Drawn for now. The details stay, so that the town can be painted again. */
  off?:true,
  light?:Light,land?:Land,things?:Placed<Thing>[],slabs?:Placed<Slab>[]}
/** How a house is painted. Its parts are placed around the middle of its first block. */
export type HousePaint=Partial<Omit<Built,'id'|'x'|'y'|'roof'>>&{landmark?:Landmark}

export const isPainted=(plan?:{painted?:Painted})=>!!plan?.painted&&!plan.painted.off

type Rule=(v:unknown)=>boolean
const number=(least=-1e4,most=1e4):Rule=>v=>typeof v==='number'&&v>=least&&v<=most
const whole=(least:number,most:number):Rule=>v=>Number.isInteger(v)&&(v as number)>=least&&(v as number)<=most
const one=(list:readonly string[]):Rule=>v=>typeof v==='string'&&list.includes(v)
const yes:Rule=v=>typeof v==='boolean'
const list=(rule:Rule,most:number,least=0):Rule=>v=>Array.isArray(v)&&v.length>=least&&v.length<=most&&v.every(rule)
/** An object with all of `need`, perhaps some of `may`, and nothing else, so that no other text can travel along. */
const shape=(need:Record<string,Rule>,may:Record<string,Rule>={}):Rule=>v=>!!v&&typeof v==='object'&&!Array.isArray(v)&&Object.keys(need).every(k=>Object.hasOwn(v,k))&&
  Object.entries(v).every(([k,x])=>Object.hasOwn(need,k)?need[k](x):Object.hasOwn(may,k)&&(x===undefined||may[k](x)))
const n=number(),big=number(0,3000),turn=number(-100,100),count=whole(0,40),color=list(number(0,2),3,3),colors=list(color,12,1),cover=one(coverings),wall=one(facings),place={x:n,y:n}
const picture=list(shape({color,shape:list(list(number(-4,4),2,2),40,3)}),40)
const cells={x:number(-1000,1000),y:number(-1000,1000)}
/** The most heights a map may bring: a town of 4000 feet at one height to two feet. */
export const mostHeights=4e6
const land:Rule=v=>shape({...cells,step:number(1e-4,100),cols:whole(2,8192),rows:whole(2,8192),z:x=>typeof x==='string'})(v)&&
  (({cols,rows,z}:Land)=>cols*rows<=mostHeights&&z.length===Math.ceil(cols*rows*2/3)*4&&/^[A-Za-z0-9+/]*={0,2}$/.test(z))(v as Land)
const thing=shape({kind:one(thingKinds),...cells},{z:n,turn,size:number(0,1000),cloth:count,up:n,colors,picture})
const slab=shape({kind:one(['flag','soil']),...cells,turn,w:number(1,2000),d:number(1,2000)},{z:n})
/** Nothing here is trusted: a plan can come from a file. */
export const checksPainted=shape({},{off:v=>v===true,light:one(lights),land,things:list(thing,60000),slabs:list(slab,20000)})
const bay=shape({...place,w:big,d:big,h:big,pitch:number(0,4)},{turn,hip:yes,cover,wall,foot:n,open:one(['posts','bare']),dormers:count,chimneys:count,coping:yes,timber:yes,patch:yes,door:n,gableDoor:n})
const tower=shape({...place,r:number(1,1000),h:big,cap:big},{cover,lean:list(n,2,2),flag:yes,foot:big,square:yes,crown:yes,bell:yes})
export const checksHouse=shape({},{landmark:one(landmarks),z:n,turn,seed:number(-4294967296,4294967296),cover,wall,moss:number(0,1),lit:number(0,1),accent:colors,candle:yes,
  bays:list(bay,40),towers:list(tower,20),awnings:list(shape({...place,w:big,d:big,h:big,cloth:count}),20),leanTos:list(shape({...place,w:big,d:big,h:big,cover},{turn}),20),
  piers:list(shape({...place,w:big,d:big,h:big}),80),columns:list(shape({...place,w:big,n:count,r:number(0,200),h:big},{turn}),20),
  steps:list(shape({...place,w:big,n:whole(1,40),h:big},{turn}),20),arches:list(shape({...place,w:big,d:big,h:big,n:whole(1,40)},{turn,foot:n,hump:n,parapet:yes}),20),
  doors:list(shape({...place,w:big,h:big,open:number(-4,4)},{turn,wall:yes}),20)})

export function packHeights(z:ArrayLike<number>):string{
  const bytes=new Uint8Array(z.length*2),view=new DataView(bytes.buffer);let text=''
  for(let i=0;i<z.length;i++)view.setInt16(i*2,Math.max(-32768,Math.min(32767,Math.round(z[i]*32))),true)
  for(let i=0;i<bytes.length;i+=32768)text+=String.fromCharCode(...bytes.subarray(i,i+32768))
  return btoa(text)
}
export function readHeights({cols,rows,z}:Land):Float32Array{
  const text=atob(z),out=new Float32Array(cols*rows)
  for(let i=0;i<out.length;i++)out[i]=((text.charCodeAt(i*2)|text.charCodeAt(i*2+1)<<8)<<16>>16)/32
  return out
}

// The light while playing. It is not part of any map: when night falls at the table, it falls on every painted town, until
// the app closes or a map gets a light of its own at the town desk.
let playing:Light|undefined
const watching=new Set<()=>void>()
export const lightOf=(plan:{painted?:Painted}):Light=>playing??plan.painted?.light??'day'
export function playLight(light?:Light){playing=light;for(const tell of [...watching])tell()}
export function watchLight(tell:()=>void){watching.add(tell);return ()=>{watching.delete(tell)}}
