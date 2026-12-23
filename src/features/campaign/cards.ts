// The row for one record in chapter views and the dashboard.
import {escape as e} from '../../core/journal.ts'
import type {VaultRecord as Row} from '../../sync/vault.ts'
import {dossier} from './engine.ts'
import {statusBadge,statusOf} from './status.ts'

function summary(r:Row){
  const d=dossier(r)
  return [r.kind,d.Date,d.Stage,d.Status,d.Type,d.Collection,d.Disposition,d.Progress,...r.tags.filter(t=>t.toLowerCase()!==statusOf(r.tags).toLowerCase())].filter(Boolean).join(' · ')
}

const duplicate=(r:Row)=>r.kind==='Prep'||r.kind==='NPCs'?
  '<button type="button" data-copy="'+e(r.id)+'">Duplicate</button>':''

const card=(r:Row)=>`<div class="row"><button class="quiet" type="button" data-action="open" data-id="${e(r.id)}">`+
  `<strong>${r.fields.starred?'★ ':''}${e(r.title)}</strong><small>${e(summary(r))}</small></button>${statusBadge(r.tags)}`+
  `<button type="button" data-action="edit" data-id="${e(r.id)}">Edit</button>${duplicate(r)}</div>`

export const cards=(rows:Row[])=>rows.map(card).join('')
