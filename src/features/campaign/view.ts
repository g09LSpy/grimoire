// The read-only additions to a record's dialog. One function per section.
import type {VaultRecord as Row} from '../../sync/vault.ts'
import {combatSummary} from './encounter.ts'
import {dossierDetails} from './dossier.ts'
import {backlinks,relationButtons} from './relations.ts'
import {citations,referenceButton} from './references.ts'
import {open} from './ui.ts'

function detailSection(r:Row){
  const details=dossierDetails(r)
  return details?`<section class="panel form-grid">${details}</section>`:''
}

function relationshipSection(r:Row,rows:Row[]){
  const direct=[...relationButtons(r,rows),...citations(r).map(referenceButton)]
  return direct.length?'<h3>Relationships</h3><div class="actions">'+direct.join('')+'</div>':''
}

function backlinkSection(r:Row,rows:Row[]){
  const refs=backlinks(r,rows)
  return refs.length?'<h3>Backlinks</h3><div class="actions">'+refs.map(x=>open(x)).join('')+'</div>':''
}

export function showExtras(r:Row,rows:Row[]){
  return detailSection(r)+(r.kind==='Prep'?combatSummary(r,rows):'')+relationshipSection(r,rows)+backlinkSection(r,rows)
}
