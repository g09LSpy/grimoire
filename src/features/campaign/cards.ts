// The row for one record in chapter views and the dashboard.
import {escape as e} from '../../core/journal.ts'
import type {VaultRecord as Row} from '../../sync/vault.ts'
import {dossier} from './engine.ts'
import {statusBadge,statusOf} from './status.ts'
import {pictureOf} from './ui.ts'
import {thumb} from '../../ui/components.ts'

function summary(r:Row){
  const d=dossier(r)
  return [r.kind,d.Date,d.Stage,d.Status,d.Type,d.Collection,d.Disposition,d.Progress,...r.tags.filter(t=>t.toLowerCase()!==statusOf(r.tags).toLowerCase())].filter(Boolean).join(' · ')
}

const duplicate=(r:Row)=>r.kind==='Prep'||r.kind==='NPCs'?
  '<button type="button" data-copy="'+e(r.id)+'">Duplicate</button>':''

const symbols:Record<string,string>={NPCs:'npcs',Places:'world',Factions:'campaign',Events:'world',Lore:'notes',Sessions:'sessions',Prep:'prep',Tables:'dice'}
// Where one entry has a picture the others show their symbol, so that the names stay in line.
function face(r:Row,lined:boolean){
  const own=lined?pictureOf(r):undefined
  return own?`<span class="thumb"><img src="${e(own)}" alt="" loading="lazy" decoding="async"></span>`:
    lined?thumb(undefined,symbols[r.kind]??'story'):''
}

const card=(r:Row,lined:boolean)=>`<div class="row${lined?' faced':''}"><button class="quiet" type="button" data-action="open" data-id="${e(r.id)}">`+
  `${face(r,lined)}<span><strong>${r.fields.starred?'★ ':''}${e(r.title)}</strong><small>${e(summary(r))}</small></span></button>${statusBadge(r.tags)}`+
  `<button type="button" data-action="edit" data-id="${e(r.id)}">Edit</button>${duplicate(r)}</div>`

export function cards(rows:Row[]){
  const lined=rows.some(pictureOf)
  return rows.map(r=>card(r,lined)).join('')
}
