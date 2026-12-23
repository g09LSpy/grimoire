// The campaign overview under the home page.
import {escape as e} from '../../core/journal.ts'
import type {VaultRecord as Row} from '../../sync/vault.ts'
import {dossier,levels} from './engine.ts'
import {cards} from './cards.ts'
import {newest} from './ui.ts'
import {tonight} from '../session/plan.ts'

const blocks:[string,(r:Row)=>unknown][]=[
  ['Pinned',r=>r.fields.spotlight],
  ['Upcoming',r=>r.kind==='Sessions'&&['Planning','In play'].includes(dossier(r).Stage)],
  ['Key figures',r=>r.kind==='NPCs'&&['Important','Central'].includes(dossier(r).Importance)],
  ['Unresolved',r=>['Threads','Events'].includes(r.kind)&&!['Resolved','Historical'].includes(dossier(r).Status)],
  ['Faction activity',r=>r.kind==='Factions'],
  ['Recent notes',r=>r.kind==='Notes']
]

function partyLevels(rows:Row[]){
  const party=levels(rows)
  return party.length?`<section class="panel"><h3>Party levels</h3><p>${party.length} characters · `+
    `${party.join(' / ')}</p></section>`:''
}

function block(sorted:Row[],title:string,filter:(r:Row)=>unknown){
  const hits=sorted.filter(filter)
  return hits.length?`<section class="panel"><h3>${e(title)}</h3>${cards(hits.slice(0,4))}</section>`:''
}

export function dashboard(rows:Row[]){
  // The session that stands at the top of the page is not repeated here.
  const evening=tonight(rows),sorted=rows.filter(r=>r!==evening).sort(newest)
  return `<div class="shelf">
    ${partyLevels(rows)}
    ${blocks.map(([title,filter])=>block(sorted,title,filter)).join('\n    ')}
  </div>`
}
