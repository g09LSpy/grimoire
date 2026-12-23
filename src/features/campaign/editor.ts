// Entry point of the campaign tabs. The entry dialog in app.ts also uses the extras exported here.
import type {Context} from '../../core/context.ts'
import type {VaultRecord as Row} from '../../sync/vault.ts'
import {entry} from '../../core/journal.ts'
import {dossier} from './engine.ts'
import {sections} from './schema.ts'
import {dashboard} from './dashboard.ts'
import {mountChapter} from './chapters.ts'

export {editExtras,bindExtras,readExtras} from './extras.ts'
export {showExtras} from './view.ts'
export {addUnderlay,loadBackgrounds,missesPicture} from './map-picture.ts'
export {openHandout} from './handout.ts'
export {statusBadge,statusOf,statusSelect,statusesIn,withStatus} from './status.ts'
export {bindLedger,ledgerView,loadGoods} from './ledger.ts'

// A copy starts unplayed: no fight state, pin or completion.
export function duplicate(source:Row){
  const fields=structuredClone(source.fields)
  delete fields.fight
  delete fields.spotlight
  delete fields.done
  if(source.kind==='Prep')fields.dossier={...dossier(source),Outcome:''}
  const copy=entry(source.kind,source.title+' (copy)',source.body,fields)
  copy.tags=[...source.tags]
  copy.imageId=source.imageId
  return copy
}

export function mount(ctx:Context){
  const {root,tab,records}=ctx
  root.onclick=async ev=>{
    const b=(ev.target as Element).closest<HTMLButtonElement>('[data-copy]')
    if(!b)return
    const source=records.find(r=>r.id===b.dataset.copy)
    if(!source)return
    const copy=duplicate(source)
    b.disabled=true
    try{await ctx.save([copy]);ctx.open(copy.id)}
    catch(err){ctx.notify(String(err));b.disabled=false}
  }
  if(tab==='Campaign'){root.innerHTML=dashboard(records);return}
  const kinds=sections[tab]
  if(kinds)mountChapter(root,tab,kinds,records)
}
