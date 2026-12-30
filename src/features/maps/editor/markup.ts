import {escape as e} from '../../../core/journal.ts'
import type {VaultRecord as Row} from '../../../sync/vault.ts'
import type {Atlas} from './atlas.ts'
import type {Session} from './session.ts'

export const button=(key:string,name:string)=>`<button type="button" data-map="${key}">${name}</button>`
export const pens=(list:string[][])=>list.map(([k,v])=>'<button type="button" data-pen="'+k+'">'+v+'</button>').join('')
export const options=(items:string[],value='')=>
  items.map(s=>`<option ${value===s?'selected':''}>${e(s)}</option>`).join('')
export const choices=(rows:Row[],selected?:string)=>'<option value="">None</option>'+
  rows.map(r=>`<option value="${e(r.id)}" ${selected===r.id?'selected':''}>${e(r.title)}</option>`).join('')
/** The maps that a place can lead to: those below this one, and the one it leads to now, also when that is not here yet. */
export const linkChoices=(ed:Session,link?:string)=>{
  const to=ed.atlas.index.get(link??''),rows=to&&!ed.children.includes(to)?[...ed.children,to]:ed.children
  return choices(rows,link)+(link&&!to?`<option value="${e(link)}" selected>A map that is not here yet</option>`:'')
}
export const mapButton=(atlas:Atlas,r:Row)=>
  `<button draggable="true" data-chart="${e(r.id)}" ${r===atlas.row?'aria-current="page"':''}>${e(r.title)}</button>`
