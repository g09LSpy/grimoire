import {escape as e} from '../../core/journal.ts'
import type {VaultRecord as Row} from '../../sync/vault.ts'

export const options=(a:string[],v='')=>a.map(s=>`<option ${s===v?'selected':''}>${e(s)}</option>`).join('')
export const button=(id:string,label:string)=>`<button type="button" id="${id}">${label}</button>`
export const open=(r:Row,label=r.title)=>
  `<button type="button" data-action="open" data-id="${e(r.id)}">${e(label)}</button>`
export const q=(id:string)=>document.getElementById(id) as HTMLInputElement
export const newest=(a:Row,b:Row)=>b.updatedAt.localeCompare(a.updatedAt)
