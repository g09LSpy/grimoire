// Entry point of the campaign tabs. The entry dialog in app.ts also uses the extras exported here.
import type {Context} from '../../core/context.ts'
import type {VaultRecord as Row} from '../../sync/vault.ts'
import {entry} from '../../core/journal.ts'
import {dossier} from './engine.ts'
import {sections} from './schema.ts'
import {dashboard} from './dashboard.ts'
import {mountChapter} from './chapters.ts'
import {mountEvening} from '../session/editor.ts'
import {mountTables} from '../tables/shelf.ts'
import {tabs} from '../../ui/components.ts'
import {q} from './ui.ts'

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
  if(tab==='Campaign'){
    root.innerHTML=dashboard(records)
    const evening=document.getElementById('tonight')
    if(evening)mountEvening(evening,ctx,'Campaign')
    return
  }
  const kinds=sections[tab]
  if(!kinds)return
  if(tab==='Sessions'){
    root.innerHTML='<div id="planner"></div><h2 class="all-sessions">All sessions</h2><div id="chapter"></div>'
    mountChapter(q('chapter'),tab,kinds,records)
    mountEvening(q('planner'),ctx,'Sessions')
    return
  }
  if(tab==='Prep')return mountPrep(root,ctx,kinds)
  mountChapter(root,tab,kinds,records)
}

// Two pages in one chapter: what is prepared, and the tables to roll on.
const prep={view:'list'}
function mountPrep(root:HTMLElement,ctx:Context,kinds:string[]){
  root.innerHTML=tabs([{id:'list',label:'Encounters and tasks'},{id:'tables',label:'Random tables'}],prep.view,'Parts of Prep')+'<div id="chapter"></div>'
  root.querySelector<HTMLElement>('.tabs')!.onclick=ev=>{
    const id=(ev.target as Element).closest<HTMLElement>('[data-tab]')?.dataset.tab
    if(!id||id===prep.view)return
    prep.view=id
    mountPrep(root,ctx,kinds)
    root.querySelector<HTMLElement>(`[data-tab="${id}"]`)!.focus()
  }
  if(prep.view==='tables')mountTables(q('chapter'),ctx)
  else mountChapter(q('chapter'),'Prep',kinds,ctx.records)
}
