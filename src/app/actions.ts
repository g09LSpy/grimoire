// Every `data-action` button ends up here.
import {escape as e,revise} from '../core/journal.ts'
import * as tools from '../features/campaign/editor.ts'
import {plateOf} from '../features/campaign/ui.ts'
import {bridge} from '../features/characters/tracker-bridge.ts'
import * as storage from '../sync/storage.ts'
import type {Asset,VaultRecord as Row} from '../sync/vault.ts'
import {change,commit,put} from './changes.ts'
import {showStatus} from './chapter.ts'
import {askDiscard,changedDialog,closeDialog,dialog,error,modal,notify,requestClose} from './dialog.ts'
import {chooseSelection,confirmRestore,downloadOriginal,pack} from './exports.ts'
import {hooks} from './hooks.ts'
import {changePicture,ownBlob} from './pictures.ts'
import {vaultPart} from './vault-page.ts'
import {wizard} from './import.ts'
import {loreFolder} from './lore-folder.ts'
import {mapFolder} from './map-folder.ts'
import {edit,editGuided} from './record-edit.ts'
import {imageOf,show} from './record-show.ts'
import {palette} from './search.ts'
import {toggleTheme} from './shell.ts'
import {state,byId} from './state.ts'
import {checkUpdates,confirmUpdate} from './updates.ts'

// Unsaved work blocks every action until it is saved or discarded.
function blocked(){
  if(state.featureDirty)return 'Save or discard changes first.'
  if(state.heroDirty)return 'Save or discard character changes first.'
  if(state.atlasDirty)return 'Save or discard map edits first.'
}

// The open character sheet and the open fight save through these. A redraw would close them.
bridge.saveRows=async(changes,added=[])=>{
  if(state.busy)throw Error('Another change is being saved.')
  const opened=changes.map(({id})=>{
    const row=byId(id)
    if(!row)throw Error('Entry no longer available.')
    return row
  })
  if(!changes.length&&!added.length)return state.vault.records
  state.busy=true
  try{
    // One save for all of them, so either everything is stored or nothing is.
    await change([...changes.map((c,i)=>c.change(opened[i])),...added],{opened,minor:!added.length})
    return state.vault.records
  }finally{state.busy=false}
}
bridge.saveQuietly=(id,tracked)=>bridge.saveRows([{id,change:tracked}])
bridge.vault=storage.place
bridge.notify=notify
// Lists ask for hundreds of pictures at a time, so they are looked up in a map that lasts until the next save.
let held:{assets?:Asset[],blobs:Map<string,Blob>}={blobs:new Map()}
bridge.picture=id=>{
  const {assets}=state.vault
  if(held.assets!==assets)held={assets,blobs:new Map(assets.map(a=>[a.id,a.blob]))}
  return id?held.blobs.get(id):undefined
}

async function addPicture(r:Row){
  show(await put(await tools.addUnderlay(r,imageOf(r))))
}

async function handout(r:Row){
  closeDialog()
  const face=plateOf(r),image=imageOf(r)??(face?.own?ownBlob(face):undefined)
  if(image||!face)return tools.openHandout(r,image)
  // The licences of these portraits ask that the painter is named wherever they are shown.
  const picture=await fetch(face.file).then(x=>x.ok?x.blob():undefined).catch(()=>undefined)
  tools.openHandout(r,picture,`${face.title}, ${face.artist}, ${face.licence}${face.licence.startsWith('CC BY')?', changed':''}`)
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
  show(await put(updated))
}

// These leave an open form as it is.
const besideForm=['print','export']

// Cases that `break` redraw the page; cases that `return` leave it as it is.
export async function act(action:string,id=''):Promise<unknown>{
  if(action==='close')return requestClose()
  if(changedDialog()&&!besideForm.includes(action))return askDiscard(()=>{closeDialog();act(action,id).catch(error)})
  const reason=blocked()
  if(reason){notify(reason);return}
  // Hit points and slots of the open sheet first: the page may go, and other entries may be read or changed next.
  if(!await bridge.settle())return
  const [key,num]=id.split('|'), r=byId(key)!
  switch(action){
    case 'reference':state.focus=id.slice(key.length+1);state.current=key;closeDialog();break
    case 'full':return pack(state.full.records)
    case 'integrity':return notify(await storage.verify(state.full))
    case 'folder':case 'default':case 'explore':case 'backup':return storageAction(action)
    case 'check':return checkUpdates()
    case 'install':return confirmUpdate()
    case 'atlas':state.atlasId=id;state.current='Maps';closeDialog();break
    case 'fight':state.focus=id;state.current='Combat';state.page=0;closeDialog();window.scrollTo(0,0);break
    // The planner of a session: "id" or "id|recap".
    case 'session':state.focus=id;state.current='Sessions';state.page=0;closeDialog();window.scrollTo(0,0);break
    // A shop or a kept treasure, in Gear.
    case 'trade':state.focus=id;state.current='Gear';state.page=0;closeDialog();window.scrollTo(0,0);break
    case 'picture':return changePicture(id)
    case 'vault-part':vaultPart(id);state.current='Vault';state.page=0;closeDialog();window.scrollTo(0,0);break
    case 'underlay':return addPicture(r)
    case 'handout':return handout(r)
    case 'details':return edit(r.kind,r,true)
    case 'ledger':return ledger()
    case 'status':showStatus(id);state.page=0;break
    case 'theme':toggleTheme();break
    case 'go':
      // The chapter's own button leads to its list.
      if(id===state.current)history.replaceState({place:history.state?.place},'')
      state.current=id;state.page=0;showStatus('');vaultPart('');closeDialog();window.scrollTo(0,0);break
    case 'next':state.page++;break
    case 'back':state.page--;break
    case 'search':return palette()
    case 'start':return edit('Campaign')
    case 'new':return edit(id)
    case 'open':return r?show(r):notify('Entry no longer available.')
    case 'edit':return edit(r.kind,r)
    case 'guided':return editGuided(r)
    case 'print':return window.print()
    case 'remove':return confirmRemove(r,id)
    case 'toggle':return toggleNote(r,+num)
    case 'pin':state.side=id;localStorage.setItem('side',id);closeDialog();break
    case 'revert':{
      const old=r.history![+num] as Row,{checkpoints}=r.fields
      // Its place in a linked folder is that of now, or the next check would take the old version for one it wrote itself.
      const prior={...old,...(r.kind==='Atlas'&&{mapSource:r.mapSource}),...((r.loreSource||old.loreSource)&&{loreSource:r.loreSource})}
      // The named scenes of a map stay, because versions do not hold them.
      return put(revise(r,checkpoints?{...prior,fields:{...prior.fields,checkpoints}}:prior))
    }
    case 'map-folder':return mapFolder.action(id)
    case 'lore-folder':return loreFolder.action(id)
    case 'classic':location.assign('/classic.html');return
    // 'old' starts with the journal of the original workbench on this device.
    case 'import':return wizard(id==='old')
    case 'export':return pack(id?[r]:state.vault.records)
    case 'selection':return chooseSelection()
    case 'restore':return confirmRestore(id)
    case 'raw':return downloadOriginal(id)
  }
  await hooks.render()
}
