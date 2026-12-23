// The DM's own picture of a creature or an item. Homebrew holds it itself. An SRD entry has no record to hold it,
// so one record per picture points to the entry. The same goes for the pictures of the app: 'art/header-maps' stands for the
// painting over Maps. Older versions keep such records and leave them out of their lists.
import type {VaultRecord as Row} from '../../sync/vault.ts'

export const pictureGroup='pictures'
/** The id of the SRD entry this record holds a picture of. */
export const picturedId=(row:Row)=>
  row.kind==='Homebrew'&&row.fields.group===pictureGroup&&typeof row.fields.pictureOf==='string'?row.fields.pictureOf:undefined
export const isPicture=(row:Row)=>picturedId(row)!==undefined

/** Its own picture, or one of the app that was chosen for it. */
export const hasPicture=(r:Row)=>Boolean(r.imageId??(r.fields.face as {plate?:unknown}|undefined)?.plate)

/** Picture records by entry. After an import there may be two for one: one with a picture goes first, then the newest. */
export function pictureRows(rows:Row[]){
  const found=new Map<string,Row>()
  const better=(a:Row,b:Row)=>hasPicture(a)===hasPicture(b)?a.updatedAt>b.updatedAt:hasPicture(a)
  for(const row of rows){
    const id=picturedId(row)
    if(id===undefined)continue
    const known=found.get(id)
    if(!known||better(row,known))found.set(id,row)
  }
  return found
}
