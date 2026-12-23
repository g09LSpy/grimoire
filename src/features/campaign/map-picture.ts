// Pictures behind maps of the original workbench. They are attachments, while a chart holds its picture as data.
import {revise} from '../../core/journal.ts'
import type {VaultRecord as Row} from '../../sync/vault.ts'

const longest=2048

async function pictureData(blob:Blob){
  const bitmap=await createImageBitmap(blob)
  try{
    const canvas=document.createElement('canvas'),scale=Math.min(1,longest/Math.max(bitmap.width,bitmap.height))
    canvas.width=Math.max(1,Math.round(bitmap.width*scale))
    canvas.height=Math.max(1,Math.round(bitmap.height*scale))
    canvas.getContext('2d')!.drawImage(bitmap,0,0,canvas.width,canvas.height)
    return canvas.toDataURL()
  }finally{bitmap.close()}
}

type BlobOf=(r:Row)=>Blob|undefined

/** Reads the pictures that maps without a chart still need. Call it before Maps opens. */
export async function loadBackgrounds(rows:Row[],blobOf:BlobOf){
  const waiting=rows.filter(r=>r.kind==='Atlas'&&r.imageId&&!r.fields.chart&&Array.isArray(r.fields.lines))
  if(!waiting.length)return
  const {backgrounds}=await import('../maps/model.ts')
  for(const r of waiting){
    const blob=blobOf(r)
    if(!blob||backgrounds.has(r.imageId!))continue
    // A picture that cannot be read must not keep the drawing closed. It stays on the entry.
    try{backgrounds.set(r.imageId!,await pictureData(blob))}catch(err){console.warn('Map picture not readable',err)}
  }
}

/** A map that was converted without its old picture. */
export const missesPicture=(r:Row)=>{
  const shapes=(r.fields.chart as {shapes?:unknown}|undefined)?.shapes
  return r.kind==='Atlas'&&!!r.imageId&&Array.isArray(r.fields.lines)&&Array.isArray(shapes)&&
    !shapes.some(s=>s?.id==='legacy-background')
}

/** Puts that picture under everything drawn since. */
export async function addUnderlay(r:Row,blob?:Blob){
  if(!blob)throw Error('The picture is no longer available.')
  const {migrateChart,underlay}=await import('../maps/model.ts')
  const chart=underlay(migrateChart(r.fields.chart),await pictureData(blob))
  return revise(r,{fields:{...r.fields,chart}})
}
