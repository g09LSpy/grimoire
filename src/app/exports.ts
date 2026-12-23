// Packs, downloads and snapshot restores.
import {escape as e} from '../core/journal.ts'
import * as storage from '../sync/storage.ts'
import {getRaw,type VaultRecord as Row} from '../sync/vault.ts'
import {load} from './changes.ts'
import {closeDialog,modal,notify} from './dialog.ts'
import {saveFile} from '../ui/save-file.ts'
import {$} from './markup.ts'
import {state} from './state.ts'

export async function download(blob:Blob,name:string){
  const said=await saveFile(blob,name)
  if(said)notify(said)
}

export async function pack(records:Row[]){
  if(!records.length)throw Error('Choose at least one entry.')
  const {exportPack}=await import('../packs/pack.ts')
  const everything=records===state.full.records
  await download(await exportPack({records,assets:state.full.assets},everything),'Grimoire-'+Date.now()+'.grimoirepack')
}

export function chooseSelection(){
  const rows=state.vault.records.map((v,i)=>`<label class="row"><input type="checkbox" id="pick${i}">${e(v.kind)} · ${e(v.title)}</label>`)
  modal('Export selection','<div class="preview">'+rows.join('')+'</div>',async()=>{
    await pack(state.vault.records.filter((_,i)=>$<HTMLInputElement>('#pick'+i).checked))
    closeDialog()
  },'Export selected',false)
}

export function confirmRestore(id:string){
  const warning='<p>This returns the entire vault to the selected revision. Your current state is saved as another snapshot.</p>'
  modal('Restore snapshot?',warning,async()=>{
    await storage.restore(id,state.vault.version)
    closeDialog()
    await load()
  },'Restore vault')
}

export async function downloadOriginal(id:string){
  const raw=await getRaw(id)
  if(raw===undefined)throw Error('Original unavailable.')
  const extension=/^[\s\uFEFF]*[\[{]/.test(raw)?'.json':'.txt'
  await download(new Blob([raw],{type:'text/plain'}),'Grimoire-original-'+Date.now()+extension)
}
