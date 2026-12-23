import {entry} from '../../core/journal.ts'
import type {VaultRecord as Row} from '../../sync/vault.ts'
import {dossier} from './engine.ts'

// A copy starts unplayed: no fight state, pin or completion.
export function duplicate(source:Row){
  const fields=structuredClone(source.fields)
  delete fields.fight
  delete fields.spotlight
  delete fields.done
  // A copy of a treasure is still to be found.
  if(fields.hoard&&typeof fields.hoard==='object')delete (fields.hoard as {given?:unknown}).given
  if(source.kind==='Prep')fields.dossier={...dossier(source),Outcome:''}
  const copy=entry(source.kind,source.title+' (copy)',source.body,fields)
  copy.tags=[...source.tags]
  copy.imageId=source.imageId
  return copy
}
