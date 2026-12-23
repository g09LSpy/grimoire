// Relationships between campaign records, and the records that point back.
import {escape as e} from '../../core/journal.ts'
import type {VaultRecord as Row} from '../../sync/vault.ts'
import {links,dossier,type Link} from './engine.ts'
import {isPicture} from '../library/pictures.ts'
import {button,open,options,q} from './ui.ts'

const roleNames=['Related','Parent','Prerequisite','Member of','Located in','Leader','Ally','Enemy','Ruler','Quest giver',
  'Objective','Planned','Appears in','Reward','Stat block','Map','Active arc','Bookmark']

export function relationSection(r:Row,rows:Row[]){
  const targets=rows.filter(x=>x.id!==r.id&&!isPicture(x))
    .map(x=>`<option value="${e(x.id)}">${e(x.kind)} · ${e(x.title)}</option>`).join('')
  return `<details><summary>Relationships · ${links(r).length}</summary><div class="stack">
    <select data-choice aria-label="Relationship" id="relation-role">${options(roleNames)}</select>
    <input id="find-relation" type="search" aria-label="Filter related records" placeholder="Find by name or type">
    <select data-choice aria-label="Target record" id="relation-target">${targets}</select>
    ${button('link-record','Link record')}${r.kind==='Notes'?button('insert-link','Insert link in text'):''}`+
    `<div id="relations"></div></div></details>`
}

// Edits the relations list in place. The caller stores it on save.
export function bindRelations(relations:Link[],rows:Row[],form:HTMLElement,body:HTMLInputElement){
  const targets=form.querySelector<HTMLSelectElement>('#relation-target')!
  const candidates=Array.from(targets.options)
  q('find-relation').oninput=()=>{
    const query=q('find-relation').value.toLowerCase()
    targets.replaceChildren(...candidates.filter(o=>o.text.toLowerCase().includes(query)))
  }
  if(q('insert-link'))q('insert-link').onclick=()=>{
    const t=rows.find(x=>x.id===targets.value)
    if(!t)return
    q('link-record').click()
    body.setRangeText('[['+t.title+']]',body.selectionStart!,body.selectionEnd!,'end')
    body.dispatchEvent(new Event('input'))
    body.focus()
  }
  function refresh(){
    targets.closest('details')!.querySelector('summary')!.textContent='Relationships · '+relations.length
    const title=(id:string)=>rows.find(t=>t.id===id)?.title??'Missing record'
    q('relations').innerHTML=relations
      .map(x=>`<div class="row">${e(x.role)} · ${e(title(x.id))}<button type="button">Remove</button></div>`).join('')
    q('relations').querySelectorAll('button').forEach((b,i)=>b.onclick=()=>{relations.splice(i,1);refresh()})
  }
  refresh()
  q('link-record').onclick=()=>{
    const role=q('relation-role').value,id=q('relation-target').value
    if(id&&!relations.some(x=>x.id===id&&x.role===role))relations.push({role,id})
    refresh()
  }
}

export const relationButtons=(r:Row,rows:Row[])=>links(r).map(x=>{
  const t=rows.find(a=>a.id===x.id)
  return t?open(t,x.role+' · '+t.title):'<span class="badge">'+e(x.role)+' · missing record</span>'
})

// Records that link here, by relationship or by [[title]] in their text.
export function backlinks(r:Row,rows:Row[]){
  const needle='[['+r.title+']]'
  const mentions=(v:unknown)=>typeof v==='string'&&v.includes(needle)
  return rows.filter(t=>t.id!==r.id&&(links(t).some(l=>l.id===r.id)||t.body.includes(needle)||
    t.notes.some(n=>n.text.includes(needle))||Object.values(dossier(t)).some(mentions)))
}
