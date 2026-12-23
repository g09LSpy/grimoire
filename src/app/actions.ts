// Every `data-action` button ends up here.
import {escape as e,revise} from '../core/journal.ts'
import * as tools from '../features/campaign/editor.ts'
import {bridge} from '../features/characters/tracker-bridge.ts'
import * as storage from '../sync/storage.ts'
import type {VaultRecord as Row} from '../sync/vault.ts'
import {commit,put} from './changes.ts'
import {showStatus} from './chapter.ts'
import {closeDialog,dialog,modal,notify} from './dialog.ts'
import {chooseSelection,confirmRestore,downloadOriginal,pack} from './exports.ts'
import {hooks} from './hooks.ts'
import {wizard} from './import.ts'
import {prose} from './markup.ts'
import {edit} from './record-edit.ts'
import {imageOf,show} from './record-show.ts'
import {category,showRule} from './reference.ts'
import {palette} from './search.ts'
import {toggleTheme} from './shell.ts'
import {state,byId,persist} from './state.ts'
import {checkUpdates,confirmUpdate} from './updates.ts'

// Unsaved work blocks every action until it is saved or discarded.
function blocked(action:string){
  if(state.featureDirty&&action!=='close')return 'Save or discard changes first.'
  if(state.heroDirty)return 'Save or discard character changes first.'
  if(state.atlasDirty)return 'Save or discard map edits first.'
}

// The open character sheet saves its trackers through this. A redraw would close the sheet.
bridge.saveQuietly=async(id,change)=>{
  if(state.busy)throw Error('Another change is being saved.')
  if(!byId(id))throw Error('Entry no longer available.')
  state.busy=true
  try{
    await persist(state.vault.records.map(r=>r.id===id?change(r):r),state.vault.assets)
    return state.vault.records
  }finally{state.busy=false}
}
bridge.picture=id=>id?state.vault.assets.find(a=>a.id===id)?.blob:undefined

async function addPicture(r:Row){
  const updated=await tools.addUnderlay(r,imageOf(r))
  await put(updated)
  show(updated)
}

async function ledger(){
  const rows=state.vault.records,lookup=await tools.loadGoods(rows)
  modal('Gear & coin',tools.ledgerView(rows,lookup))
  tools.bindLedger(dialog(),rows)
}

async function storageAction(action:string){
  state.busy=true
  try{return await storage.action(action,state.full,notify)}finally{state.busy=false}
}

function confirmRemove(r:Row,id:string){
  const warning=`<p>${e(r.title)} will be removed. You can restore the previous snapshot from the vault.</p>`
  modal('Delete this entry?',warning,()=>commit(state.vault.records.filter(x=>x.id!==id)),'Delete')
}

async function toggleNote(r:Row,index:number){
  const updated=revise(r,{notes:r.notes.map((n,i)=>i===index?{...n,pinned:!n.pinned}:n)})
  await put(updated)
  show(updated)
}

// Cases that `break` redraw the page; cases that `return` leave it as it is.
export async function act(action:string,id=''){
  const [key,num]=id.split('|'), r=byId(key)!
  const reason=blocked(action)
  if(reason){notify(reason);return}
  switch(action){
    case 'reference':state.focus=id.slice(key.length+1);state.current=key;closeDialog();break
    case 'full':return pack(state.full.records)
    case 'integrity':return notify(await storage.verify(state.full))
    case 'folder':case 'default':case 'explore':case 'backup':return storageAction(action)
    case 'check':return checkUpdates()
    case 'install':return confirmUpdate()
    case 'atlas':await tools.loadBackgrounds(state.vault.records,imageOf);state.atlasId=id;state.current='Maps';closeDialog();break
    case 'underlay':return addPicture(r)
    case 'handout':closeDialog();return tools.openHandout(r,imageOf(r))
    case 'details':return edit(r.kind,r,true)
    case 'ledger':return ledger()
    case 'status':showStatus(id);state.page=0;break
    case 'close':closeDialog();return
    case 'theme':toggleTheme();break
    case 'go':if(id==='Maps')await tools.loadBackgrounds(state.vault.records,imageOf);state.current=id;state.page=0;showStatus('');closeDialog();window.scrollTo(0,0);break
    case 'next':state.page++;break
    case 'back':state.page--;break
    case 'search':return palette()
    case 'start':return edit('Campaign')
    case 'new':return edit(id)
    case 'open':return r?show(r):notify('Entry no longer available.')
    case 'edit':return edit(r.kind,r)
    case 'print':return window.print()
    case 'remove':return confirmRemove(r,id)
    case 'toggle':return toggleNote(r,+num)
    case 'pin':state.side=id;localStorage.setItem('side',id);closeDialog();break
    case 'revert':return put(revise(r,r.history![+num] as Row))
    case 'classic':location.assign('/classic.html');return
    case 'rules':return category(id)
    case 'rule':return showRule(+id)
    // 'old' starts with the journal of the original workbench on this device.
    case 'import':return wizard(id==='old')
    case 'export':return pack(id?[r]:state.vault.records)
    case 'selection':return chooseSelection()
    case 'restore':return confirmRestore(id)
    case 'raw':return downloadOriginal(id)
  }
  await hooks.render()
}
