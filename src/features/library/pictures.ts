// The DM's own picture of a creature or an item. Homebrew holds it itself. An SRD entry has no record to hold it,
// so one record per picture points to the entry. Older versions show that record as a line of text.
import {entry,revise} from '../../core/journal.ts'
import type {Asset,VaultRecord as Row} from '../../sync/vault.ts'
import type {Item} from './data.ts'

export const pictureGroup='pictures'
/** The id of the SRD entry this record holds a picture of. */
export const picturedId=(row:Row)=>
  row.kind==='Homebrew'&&row.fields.group===pictureGroup&&typeof row.fields.pictureOf==='string'?row.fields.pictureOf:undefined
export const isPicture=(row:Row)=>picturedId(row)!==undefined

/** Picture records by entry. After an import there may be two for one: one with a picture goes first, then the newest. */
export function pictureRows(rows:Row[]){
  const found=new Map<string,Row>()
  const better=(a:Row,b:Row)=>Boolean(a.imageId)===Boolean(b.imageId)?a.updatedAt>b.updatedAt:Boolean(a.imageId)
  for(const row of rows){
    const id=picturedId(row)
    if(id===undefined)continue
    const known=found.get(id)
    if(!known||better(row,known))found.set(id,row)
  }
  return found
}

/** The records to save when an entry gets another picture, or none when `imageId` is left out. */
export function pictureChange(rows:Row[],x:Item,imageId?:string):Row[]{
  if(x.custom)return [revise(rows.find(r=>r.id===x.id)!,{imageId})]
  const held=rows.filter(r=>picturedId(r)===x.id)
  // Without this, a second record from an import would show its picture as soon as the first is removed.
  if(!imageId)return held.filter(r=>r.imageId).map(r=>revise(r,{imageId:undefined}))
  const row=pictureRows(rows).get(x.id)
  if(row)return [revise(row,{imageId})]
  const made=entry('Homebrew','Picture of '+x.title,'Your own picture of '+x.title+'. It is shown on its page in '+(x.id.startsWith('monsters/')?'Monsters':'Gear')+'.',
    {group:pictureGroup,pictureOf:x.id})
  return [{...made,imageId}]
}

const types=['image/png','image/jpeg','image/webp']
const longest=1400
/** Width and height that fit a stat block page, never larger than the original. */
export function fitted(width:number,height:number,most=longest):[number,number]{
  const scale=Math.min(1,most/Math.max(width,height))
  return [Math.max(1,Math.round(width*scale)),Math.max(1,Math.round(height*scale))]
}

/** Reads a chosen file and makes it small enough to keep in every backup. */
export async function readPicture(file:File):Promise<Asset>{
  if(!types.includes(file.type)||!file.size||file.size>40*1024*1024)throw Error('Choose a PNG, JPEG or WebP up to 40 MB.')
  let bitmap:ImageBitmap
  try{bitmap=await createImageBitmap(file)}catch{throw Error('This picture cannot be read. Try another file.')}
  const [width,height]=fitted(bitmap.width,bitmap.height)
  const canvas=document.createElement('canvas')
  canvas.width=width
  canvas.height=height
  canvas.getContext('2d')!.drawImage(bitmap,0,0,width,height)
  bitmap.close()
  const blob=await new Promise<Blob|null>(done=>canvas.toBlob(done,'image/webp',.86))
  // A browser that cannot write WebP hands back a PNG, which may be larger than what was chosen.
  const small=blob&&types.includes(blob.type)&&(blob.size<file.size||file.size>2*1024*1024)?blob:file
  return {id:crypto.randomUUID(),blob:small.type===file.type&&small===file?new Blob([file],{type:file.type}):small}
}
