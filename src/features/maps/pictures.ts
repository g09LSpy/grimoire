// Pictures that a map draws: the painted stamps and grounds that come with the app, and pictures of the DM's own.
// Marks name a picture and never hold it, so a hundred copies of one stamp cost the same as one.
import {painted,grounds,type Painted} from './painted.ts'
import type {Chart,Shape} from './model.ts'

const own='own-',stampPath='/art/stamps/',groundPath='/art/grounds/'
const dataUrl=/^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/]+=*$/
export const isPicture=(value:unknown):value is string=>typeof value==='string'&&dataUrl.test(value)

const families=new Map<string,Painted>(painted.map(p=>[p.name,p]))
const stampName=/^([a-z]+)-([1-9])$/
/** The family of a painted stamp such as oak-2, or nothing when this version does not have it. */
export function familyOf(id:string|undefined){
  const [,name,n]=stampName.exec(id??'')??[]
  const family=families.get(name)
  return family&&+n<=family.count?family:undefined
}
export const isOwn=(id:string|undefined)=>!!id?.startsWith(own)
export const isGround=(id:string|undefined)=>!!id&&Object.hasOwn(grounds,id)
export const pictureId=/^[a-z0-9-]{1,48}$/

// Everything loaded so far, as data URLs: a picture inside a map drawing cannot point at a file.
const loaded=new Map<string,string>(),waiting=new Map<string,Promise<void>>()
export const picture=(id:string|undefined)=>id?loaded.get(id):undefined
const fileOf=(id:string)=>familyOf(id)?stampPath+id+'.webp':isGround(id)?groundPath+id+'.webp':''
/** Where the page itself can show a picture from, without waiting. */
export const sourceOf=(id:string)=>loaded.get(id)??fileOf(id)

async function load(id:string){
  const response=await fetch(fileOf(id))
  if(!response.ok||!response.headers.get('content-type')?.startsWith('image/'))throw Error('Missing picture '+id)
  const bytes=new Uint8Array(await response.arrayBuffer())
  let raw=''
  for(let i=0;i<bytes.length;i+=8192)raw+=String.fromCharCode(...bytes.subarray(i,i+8192))
  loaded.set(id,'data:image/webp;base64,'+btoa(raw))
}
function fetchOnce(id:string){
  let job=waiting.get(id)
  if(!job){
    // A picture that does not arrive leaves the engraving in its place, and is asked for again next time.
    job=load(id).catch(()=>{}).finally(()=>waiting.delete(id))
    waiting.set(id,job)
  }
  return job
}
/** Wait for the pictures these marks need. Returns nothing when all of them are here. */
export function ready(shapes:Pick<Shape,'art'|'skin'>[],grounds:string[]=[]):Promise<unknown>|undefined{
  const missing=new Set<string>(grounds.filter(id=>!loaded.has(id)))
  for(const {art,skin} of shapes)for(const id of [art,skin])if(id&&!loaded.has(id)&&fileOf(id))missing.add(id)
  return missing.size?Promise.all([...missing].map(fetchOnce)):undefined
}

/** Keep a picture of the DM's own and give its name. The same picture always gets the same name. */
export function keep(data:string){
  if(!isPicture(data))throw Error('Choose a PNG, JPEG or WebP picture.')
  let a=0xdeadbeef,b=0x41c6ce57
  for(let i=0;i<data.length;i++){
    const c=data.charCodeAt(i)
    a=Math.imul(a^c,2654435761);b=Math.imul(b^c,1597334677)
  }
  const hex=(n:number)=>(n>>>0).toString(16).padStart(8,'0')
  const id=own+hex(a^b>>>13)+hex(b^a>>>16)+data.length.toString(16)
  loaded.set(id,data)
  return id
}
export function learn(chart:Pick<Chart,'pictures'>){
  // A map may not replace the art of the app, or a picture that another map uses.
  for(const [id,data] of Object.entries(chart.pictures??{}))if(isOwn(id)&&!loaded.has(id))loaded.set(id,data)
}
/** The chart with exactly the own pictures that its marks use, so that it can travel and be saved. */
export function withPictures(chart:Chart):Chart{
  const used:Record<string,string>={}
  const drawn:Pick<Shape,'art'|'skin'>[]=chart.shapes
  for(const {art,skin} of chart.city?.stamps.length?[...drawn,...chart.city.stamps.map(({art})=>({art,skin:undefined}))]:drawn)for(const id of [art,skin]){
    const data=isOwn(id)?chart.pictures?.[id!]??loaded.get(id!):undefined
    if(data)used[id!]=data
  }
  const names=Object.keys(used),before=chart.pictures
  if(names.length===Object.keys(before??{}).length&&names.every(id=>before![id]===used[id]))return chart
  const {pictures,...rest}=chart
  return names.length?{...rest,pictures:used}:rest
}

// While drawing, a painted stamp or ground goes by one name with this in front. Saved marks keep the picture's name
// next to an engraving or texture that every earlier version knows, so those versions still open the map.
export const brand='art-'
export const branded=(id:string|undefined)=>id?.startsWith(brand)?id.slice(brand.length):undefined
export function dress(s:Shape):Shape{
  const art=branded(s.asset),skin=branded(s.texture)
  if(art===undefined&&skin===undefined)return s
  const next={...s}
  if(art!==undefined){next.art=art;next.asset=familyOf(art)?.engraving??'plate-old-oak'}
  if(skin!==undefined){next.skin=skin;next.texture=isGround(skin)?grounds[skin].texture:'Plain'}
  return next
}
