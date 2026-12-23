// The company ledger: one card per character.
import {escape as e} from '../../core/journal.ts'
import type {VaultRecord as Row} from '../../sync/vault.ts'
import {derive} from './engine.ts'
import {read} from './draft.ts'
import {pictureFor} from './overview.ts'
import {button,strip,summary} from './ui.ts'
import {resources} from './sheet.ts'
import {isWorkbenchSheet} from './rebuild.ts'
import {statusBadge,statusOf,statusOptions,statusesIn} from '../campaign/status.ts'

export const rosterRows=(rows:Row[])=>rows.filter(r=>r.kind==='Characters'||(r.kind==='NPCs'&&r.fields.hero))

const face=(r:Row)=>{
  const src=pictureFor(r)
  return `<div class="portrait" aria-hidden="true">${src?`<img src="${e(src)}" alt="" loading="lazy" decoding="async">`:e((r.title||'?').slice(0,1))}</div>`
}

const calling=(r:Row)=>{
  try{
    const h=read(r.fields.hero)
    return h.type+' · '+summary(h)
  }catch{return [r.fields.Species,r.fields.Class,r.fields.Level&&'level '+r.fields.Level].filter(Boolean).join(' · ')||'Journal entry'}
}

function details(r:Row){
  try{
    const h=read(r.fields.hero),d=derive(h)
    return strip(h,d)+resources(h,d,r)
  }catch{
    return isWorkbenchSheet(r)?'<p>Sheet from the original workbench. Rebuild it to use trackers, rests and rolls. '+
      'Its original fields stay on the entry.</p>':r.fields.hero?'<p>This sheet cannot be read. Its history may hold a version that can.</p>':'<p>Build a sheet to add statistics.</p>'
  }
}

export const opener=(r:Row)=>r.fields.hero?button('open:'+r.id,'View sheet','primary'):
  isWorkbenchSheet(r)?button('rebuild:'+r.id,'Rebuild as a full sheet','primary'):button('open:'+r.id,'Build sheet','primary')

const card=(r:Row)=>'<article class="hero-card"><div class="hero-face">'+face(r)+'<div><h3>'+e(r.title)+'</h3><p class="kind">'+
  e(calling(r))+'</p>'+statusBadge(r.tags)+'</div></div>'+details(r)+'<div class="actions">'+
  opener(r)+button('edit:'+r.id,'Edit character')+
  button('notes:'+r.id,'Notes & history')+'</div></article>'

export function rosterView(rows:Row[]){
  return `<section class="ledger-head"><p>Adventurers, allies and ready-made characters, whether they travel with the party or not.</p>
      <div class="actions">${button('advanced','Every step at once')}<button type="button" data-action="ledger">Gear & coin</button>${button('import','Import JSON')}</div>
      <input hidden type="file" id="hero-file" accept=".json,application/json"></section>
      ${statusFilter(rows)}
      <div class="hero-grid">${rosterRows(rows).map(card).join('')}</div>`
}

function statusFilter(rows:Row[]){
  const used=statusesIn(rosterRows(rows))
  return used.length?'<label>Status<select id="hero-status">'+statusOptions(used,'All statuses')+'</select></label>':''
}

export function bindRoster(root:HTMLElement,rows:Row[]){
  const filter=root.querySelector<HTMLSelectElement>('#hero-status')
  if(!filter)return
  filter.onchange=()=>{
    const shown=rosterRows(rows).filter(r=>!filter.value||statusOf(r.tags)===filter.value)
    root.querySelector('.hero-grid')!.innerHTML=shown.map(card).join('')
  }
}
