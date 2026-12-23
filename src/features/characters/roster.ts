// The company ledger: one card per character.
import {escape as e} from '../../core/journal.ts'
import type {VaultRecord as Row} from '../../sync/vault.ts'
import {derive} from './engine.ts'
import {read} from './draft.ts'
import {classPortrait} from '../../ui/art.ts'
import {pictureOf} from '../campaign/ui.ts'
import {button,strip,summary} from './ui.ts'
import {resources} from './sheet.ts'
import {isWorkbenchSheet} from './rebuild.ts'
import {statusBadge,statusOf,statusOptions,statusesIn} from '../campaign/status.ts'

export const rosterRows=(rows:Row[])=>rows.filter(r=>r.kind==='Characters'||(r.kind==='NPCs'&&r.fields.hero))

// The character's own picture, or else the painting of its first class.
function face(r:Row){
  const own=pictureOf(r)
  const levels=(r.fields.hero as {levels?:unknown}|undefined)?.levels
  const calling=Array.isArray(levels)?String(levels[0]??''):String(r.fields.Class??'')
  const art=own?undefined:classPortrait(calling),src=own??art?.file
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
      'Its original fields stay on the entry.</p>':'<p>Build a sheet to add statistics.</p>'
  }
}

const opener=(r:Row)=>r.fields.hero?button('open:'+r.id,'View sheet','primary'):
  isWorkbenchSheet(r)?button('rebuild:'+r.id,'Rebuild as a full sheet','primary'):button('open:'+r.id,'Build sheet','primary')

const card=(r:Row)=>'<article class="hero-card"><div class="hero-face">'+face(r)+'<div><h3>'+e(r.title)+'</h3><p class="kind">'+
  e(calling(r))+'</p>'+statusBadge(r.tags)+'</div></div>'+details(r)+'<div class="actions">'+
  opener(r)+button('edit:'+r.id,'Edit character')+
  button('notes:'+r.id,'Notes & history')+'</div></article>'

export function rosterView(rows:Row[]){
  return `<section class="hero-banner"><h2>Company ledger</h2><p>Keep adventurers, allies and ready-made characters together.</p>
      <div class="actions">${button('guided','Guided creation','primary')}${button('quick','Quick roll')}`+
      `${button('advanced','Advanced')}<button type="button" data-action="ledger">Gear & coin</button>${button('import','Import JSON')}
      <input hidden type="file" id="hero-file" accept=".json,application/json"></div></section>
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
