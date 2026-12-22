// The company ledger: one card per character.
import {escape as e} from '../../core/journal.ts'
import type {VaultRecord as Row} from '../../sync/vault.ts'
import {derive} from './engine.ts'
import {read} from './draft.ts'
import {button,portrait,strip,summary} from './ui.ts'
import {resources} from './sheet.ts'

export const rosterRows=(rows:Row[])=>rows.filter(r=>r.kind==='Characters'||(r.kind==='NPCs'&&r.fields.hero))

function details(r:Row){
  try{
    const h=read(r.fields.hero),d=derive(h)
    return portrait(h)+'<p>'+e(h.type+' · '+summary(h))+'</p>'+strip(h,d)+resources(h,d)
  }catch{return '<p>Journal entry · build a sheet to add statistics.</p>'}
}

const card=(r:Row)=>'<article class="hero-card"><h3>'+e(r.title)+'</h3>'+details(r)+'<div class="actions">'+
  button('open:'+r.id,r.fields.hero?'View sheet':'Build sheet','primary')+button('edit:'+r.id,'Edit character')+
  button('notes:'+r.id,'Notes & history')+'</div></article>'

export function rosterView(rows:Row[]){
  return `<section class="hero-banner"><h2>Company ledger</h2><p>Keep adventurers, allies and ready-made characters together.</p>
      <div class="actions">${button('guided','Guided creation','primary')}${button('quick','Quick roll')}`+
      `${button('advanced','Advanced')}${button('import','Import JSON')}
      <input hidden type="file" id="hero-file" accept=".json,application/json"></div></section>
      <div class="hero-grid">${rosterRows(rows).map(card).join('')}</div>`
}
