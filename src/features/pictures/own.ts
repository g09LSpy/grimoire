// Which picture belongs where, as entries of the vault. No DOM. A picture is named by a word: 'own:' and the id of an
// attachment, the id of a picture of the app, or nothing.
import {entry,revise} from '../../core/journal.ts'
import type {Asset,VaultRecord as Row} from '../../sync/vault.ts'
import {original,ownPlate,plates,type Plate} from '../../ui/art.ts'
import {pictureUrl} from '../../ui/picture.ts'
import {hasPicture,pictureGroup,pictureRows,picturedId} from '../library/pictures.ts'

/** The DM's own picture, by the id of its attachment. */
export const ownFace=(imageId:string)=>'own:'+imageId
export const ownId=(face:string)=>face.startsWith('own:')?face.slice(4):undefined
export function withFace(fields:Row['fields'],face:string){
  if(face&&!ownId(face))fields.face={plate:face}
  else delete fields.face
}
/** Another picture for an entry, and nothing else. */
export function giveFace(r:Row,face:string):Row{
  const fields={...r.fields}
  withFace(fields,face)
  return revise(r,{fields,imageId:ownId(face)})
}
const chosenId=(r:Row)=>{const id=(r.fields.face as {plate?:unknown}|undefined)?.plate;return typeof id==='string'?id:undefined}
/** What an entry holds now, in the same words. */
export const faceIn=(r?:Row)=>!r?'':r.imageId?ownFace(r.imageId):chosenId(r)??''

const art='art/'
/** The name under which a picture of the app is replaced. */
export const artKey=(plateId:string)=>art+plateId
export const artId=(key:string)=>key.startsWith(art)?key.slice(art.length):undefined
/** The rule book names its entries 'monsters/hydra'. Entries of the vault have an id without a stroke. */
export const isOfficial=(key:string)=>key.includes('/')

/** What stands in the place of the pictures of the app, by the id of the one it replaces. */
export function replacements(rows:Row[],assets:Asset[]){
  const found=new Map<string,Plate>(),held=rows.filter(r=>picturedId(r)?.startsWith(art))
  if(!held.length)return found
  const blobs=new Map(assets.map(a=>[a.id,a.blob]))
  for(const [key,row] of pictureRows(held)){
    const was=original(artId(key)!)
    if(!was)continue
    const src=pictureUrl(blobs.get(row.imageId??'')),other=original(chosenId(row)??'')
    if(src)found.set(was.id,ownPlate(src,'Your own picture',was))
    // Another painting of the app keeps its own painter and licence, and does the work of the one it replaces.
    else if(other&&other!==was){
      const {file,width,height,alt,focus,title,artist,date,source,licence,changes,parts}=other
      found.set(was.id,{...was,file,width,height,alt,focus,title,artist,date,source,licence,changes,parts})
    }
  }
  return found
}

/** The entries to save when something gets another picture. An empty `face` brings back what was there before. */
export function pictureChanges(rows:Row[],key:string,title:string,face:string):Row[]{
  if(!isOfficial(key)){
    const row=rows.find(r=>r.id===key)
    if(!row)throw Error('This entry is no longer there.')
    const next=giveFace(row,face),hero=next.fields.hero
    // The small portrait inside a character sheet would hide the new one.
    return [hero&&typeof hero==='object'?{...next,fields:{...next.fields,hero:{...hero,portrait:''}}}:next]
  }
  const held=rows.filter(r=>picturedId(r)===key)
  // Without this, a second record from an import would show its picture as soon as the first is removed.
  if(!face)return held.filter(hasPicture).map(r=>giveFace(r,''))
  const row=pictureRows(held).get(key)
  if(row)return [giveFace(row,face)]
  const where=artId(key)?'It stands in the place of a picture of the app.':'It is shown wherever this entry has a picture.'
  const fields:Row['fields']={group:pictureGroup,pictureOf:key}
  withFace(fields,face)
  return [{...entry('Homebrew','Picture of '+title,'Your own picture of '+title+'. '+where,fields),imageId:ownId(face)}]
}

export type Kept={key:string,title:string,row:Row}
/** Everything that has a picture of the DM's choice, newest first. A map keeps its old drawing as a picture, which is no such thing. */
export function chosenPictures(rows:Row[]):Kept[]{
  const official=[...pictureRows(rows)].filter(([,row])=>hasPicture(row)).map(([key,row])=>({key,title:row.title.replace(/^Picture of /,''),row}))
  const own=rows.filter(r=>r.kind!=='Atlas'&&picturedId(r)===undefined&&hasPicture(r)).map(row=>({key:row.id,title:row.title,row}))
  return [...official,...own].sort((a,b)=>b.row.updatedAt.localeCompare(a.row.updatedAt))
}

// ---- Names and groups of the pictures of the app
export const groups=[['chapters','Chapters'],['places','Places and scenes'],['creatures','Creatures'],['kinds','Homes of creatures'],['people','People'],['gear','Gear and shops'],['ornament','Ornaments']] as const
export type Group=typeof groups[number][0]
const first:Record<string,Group>={header:'chapters',scene:'places',creature:'creatures',kind:'kinds',portrait:'people',item:'gear',shop:'gear',ornament:'ornament'}
export const groupOf=(p:Plate):Group=>first[p.id.split('-')[0]]??'places'
const special:Record<string,string>={'header-npcs':'NPCs','ornament-border':'Border under the chapter bar','ornament-initial':'Ground of the first letter'}
export function plateName(p:Plate){
  const words=p.id.replace(/^[a-z]+-/,'').replaceAll('-',' ')
  const name=special[p.id]??words[0].toUpperCase()+words.slice(1)
  return p.id.startsWith('kind-')?name+' country':p.id.startsWith('shop-')?name+' (shop)':name
}
/** Pictures of the app in the group with these letters in their name or in what they show. */
export function findPlates(group:Group|'',query:string){
  const words=query.toLowerCase().replaceAll('-',' ').split(/\s+/).filter(Boolean)
  return plates.filter(p=>(!group||groupOf(p)===group)&&words.every(w=>[plateName(p),p.alt,...[p.people,p.creatures,p.items,p.shops].flatMap(list=>list??[])].join(' ').toLowerCase().replaceAll('-',' ').includes(w)))
}

// ---- Shapes
export type Shape='whole'|'banner'|'wide'|'tall'|'square'
export const shapes:Record<Shape,{label:string,ratio?:number}>={
  whole:{label:'Whole picture'},banner:{label:'Banner',ratio:3},wide:{label:'Wide',ratio:16/9},tall:{label:'Portrait',ratio:4/5},square:{label:'Square',ratio:1}}
export function shapeOf(p:Plate):Shape{
  if(p.id==='ornament-border')return 'whole'
  return ({chapters:'banner',places:'wide',creatures:'tall',kinds:'tall',people:'tall',gear:p.id.startsWith('shop-')?'wide':'tall',ornament:'square'} as const)[groupOf(p)]
}
export type Look={ratio?:number,/** 1 shows as much as fits. */ zoom:number,/** The middle, from 0 to 1. */ x:number,y:number}
/** The part of a picture that is kept, in pixels of the picture. */
export function cut(width:number,height:number,{ratio=width/height,zoom,x,y}:Look){
  const w=Math.min(width,height*ratio)/Math.max(1,zoom),h=w/ratio
  const place=(middle:number,all:number,part:number)=>Math.min(all-part,Math.max(0,middle*all-part/2))
  return {x:place(x,width,w),y:place(y,height,h),w,h}
}
/** Width and height that fit within `most`, never larger than the original. */
export function fitted(width:number,height:number,most:number):[number,number]{
  const scale=Math.min(1,most/Math.max(width,height))
  return [Math.max(1,Math.round(width*scale)),Math.max(1,Math.round(height*scale))]
}
