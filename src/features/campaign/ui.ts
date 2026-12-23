import {escape as e} from '../../core/journal.ts'
import type {VaultRecord as Row} from '../../sync/vault.ts'
import {ownPlate,plate,sceneFor} from '../../ui/art.ts'
import {pictureUrl,savedPortrait} from '../../ui/picture.ts'
import {bridge} from '../characters/tracker-bridge.ts'

export const options=(a:string[],v='')=>a.map(s=>`<option ${s===v?'selected':''}>${e(s)}</option>`).join('')
export const button=(id:string,label:string)=>`<button type="button" id="${id}">${label}</button>`
export const open=(r:Row,label=r.title)=>
  `<button type="button" data-action="open" data-id="${e(r.id)}">${e(label)}</button>`
export const q=(id:string)=>document.getElementById(id) as HTMLInputElement
export const newest=(a:Row,b:Row)=>b.updatedAt.localeCompare(a.updatedAt)
/** The portrait from the app that was chosen for somebody in NPCs. The DM's own picture goes before it. */
export const plateOf=(r:Row)=>{
  const id=r.imageId?undefined:(r.fields.face as {plate?:unknown}|undefined)?.plate
  return typeof id==='string'?plate(id):undefined
}
/** The entry's own picture: the portrait of its character sheet, the image attached to it, or the portrait chosen for it. */
export const pictureOf=(r:Row)=>
  savedPortrait((r.fields.hero as {portrait?:unknown}|undefined)?.portrait)??(r.imageId?pictureUrl(bridge.picture(r.imageId)):plateOf(r)?.file)

/** The picture over a scene or a place: the entry's own, or one of the app that suits the words. */
export const sceneOf=(r:Row|undefined,words:string)=>{
  const src=r&&pictureOf(r)
  // A painting of the app keeps its painter.
  return !src?sceneFor(words):src===plateOf(r)?.file?plateOf(r):ownPlate(src,r.title)
}
