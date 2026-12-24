// The Vault chapter: storage, packs, updates and recovery snapshots.
import {escape as e} from '../core/journal.ts'
import {listSyncBackups} from '../sync/memory.ts'
import * as storage from '../sync/storage.ts'
import {bookView} from '../features/pictures/book.ts'
import {tabs} from '../ui/components.ts'
import {btn,panel} from './markup.ts'
import {viewsMaps} from '../ui/save-file.ts'
import {state} from './state.ts'
import {syncPanel} from './sync.ts'
import {nativeUpdates,updateControls} from './updates.ts'

function localVault(){
  const {vault}=state
  const counts=`<p>${vault.records.length} entries · ${vault.assets.length} attachments · Revision ${vault.version}</p>`
  const actions=btn('import','Bring in a campaign','','primary')+
    // The journal of the original workbench, when this device still holds one.
    (localStorage.getItem('grimoire01')?btn('import','Import the old journal','old'):'')+btn('full','Export full pack')+btn('export','Export campaign')
  return panel('Local vault',counts+
    '<p>Save a pack before clearing app data or changing devices. Recovery snapshots cover all campaigns.</p>'+
    `<div class="actions">${actions}${btn('selection','Choose entries')}</div>`,'vault')
}

function recovery(history:{id:string,label:string}[]){
  const rows=history.map(h=>{
    const action=h.id.startsWith('raw:')?btn('raw','Download',h.id):btn('restore','Restore',h.id)
    return `<div class="row"><div>${e(h.label)}</div>${action}</div>`
  })
  return panel('Recovery',rows.join('')||'<p>Snapshots are made before each change.</p>')
}

function appearance(){
  const motion=document.body.dataset.motion!=='off'
  return panel('Look and feel','<p>Folio by moonlight, or vellum by day.</p>'+
    `<div class="actions">${btn('theme','Switch theme')}</div>
    <label><input type="checkbox" id="motion" ${motion?'checked':''}>Candlelight motion</label>
    <p class="muted">Embers over the campaign picture. The system setting for reduced motion always wins.</p>
    <div class="actions">${btn('vault-part','Change the pictures of the app','pictures')}</div>`,'theme')
}

let part=''
/** The Vault holds two pages: the vault itself, and 'pictures'. */
export const vaultPart=(name:string)=>{part=name}
const parts=()=>tabs([{id:'',label:'The vault',attrs:{'data-action':'vault-part','data-id':''}},{id:'pictures',label:'Pictures',attrs:{'data-action':'vault-part','data-id':'pictures'}}],part,'Parts of Vault')

export async function vaultPage(){
  if(part==='pictures')return parts()+bookView(state.vault.records)
  const history=[...await listSyncBackups(storage.place()).catch(()=>[]),...await storage.history()]
  const updates=nativeUpdates?panel('Grimoire updates','<div id="updates">'+updateControls()+'</div>','vault'):''
  // Its main part is drawing maps, which is for the laptop.
  const workbench=viewsMaps()?'':panel('Original workbench',
    '<p>Open the existing cartography, character sheets and print tools. They keep a separate journal. '+
    `Export its JSON and import it here to transfer changes.</p>${btn('classic','Open workbench')}`,'maps')
  return `${parts()}<div class="columns"><div>${syncPanel()}${storage.panel(btn,e,state.full)}${localVault()}${updates}${recovery(history)}</div>
    <div>${appearance()}${workbench}</div></div>`
}
