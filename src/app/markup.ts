// HTML string helpers. Everything that is not a known-safe fragment goes through escape().
import {escape as e,markdown} from '../core/journal.ts'
import type {VaultRecord as Row} from '../sync/vault.ts'

export const $=<T extends HTMLElement=HTMLElement>(s:string)=>document.querySelector<T>(s)!
export const val=(id:string)=>$<HTMLInputElement>('#'+id).value

export const icon=(id:string)=>`<svg class="icon" aria-hidden="true"><use href="/src/assets/icons.svg#${id}"/></svg>`
export const btn=(action:string,label:string,id='',cls='')=>
  `<button type="button" class="${cls}" data-action="${action}" data-id="${e(id)}">${label}</button>`
export const input=(id:string,label:string,value:unknown='',extra='')=>`<label>${label}<input id="${id}" value="${e(value)}" ${extra}></label>`
export const area=(id:string,label:string,value:unknown='',extra='')=>`<label>${label}<textarea id="${id}" ${extra}>${e(value)}</textarea></label>`
export const options=(values:string[],selected='')=>values.map(v=>`<option ${v===selected?'selected':''}>${e(v)}</option>`).join('')
export const panel=(title:string,body:string,key='')=>`<section class="panel"><h3>${key?icon(key):''}${e(title)}</h3>${body}</section>`
export const prose=(text:string)=>`<div class="writing">${markdown(text)}</div>`
export const add=(kind:string,label='Add entry')=>btn('new',icon('plus')+e(label),kind)

export function row(r:Row){
  const text=`<div><strong>${e(r.title||'Untitled')}</strong><small>${e([r.kind,...r.tags].join(' · '))}</small></div>`
  return btn('open',text+(r.review.length?'<span class="badge">Review</span>':''),r.id,'row')
}
export const list=(rows:Row[],empty='No entries yet.')=>rows.map(row).join('')||`<p class="empty">${e(empty)}</p>`
