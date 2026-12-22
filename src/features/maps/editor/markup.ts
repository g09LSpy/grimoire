import {escape as e} from '../../../core/journal.ts'
import type {VaultRecord as Row} from '../../../sync/vault.ts'
import type {Atlas} from './atlas.ts'

export const android=()=>/Android/i.test(navigator.userAgent)
export const button=(key:string,name:string)=>`<button type="button" data-map="${key}">${name}</button>`
export const pens=(list:string[][])=>list.map(([k,v])=>'<button type="button" data-pen="'+k+'">'+v+'</button>').join('')
export const options=(items:string[],value='')=>
  items.map(s=>`<option ${value===s?'selected':''}>${e(s)}</option>`).join('')
export const choices=(rows:Row[],selected?:string)=>'<option value="">None</option>'+
  rows.map(r=>`<option value="${e(r.id)}" ${selected===r.id?'selected':''}>${e(r.title)}</option>`).join('')
export const mapButton=(atlas:Atlas,r:Row)=>
  `<button draggable="true" data-chart="${e(r.id)}" ${r===atlas.row?'aria-current="page"':''}>${e(r.title)}</button>`
