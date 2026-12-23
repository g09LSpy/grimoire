// Saving, switching campaigns and loading: every change that ends in a redraw.
import * as storage from '../sync/storage.ts'
import type {SaveOptions,VaultRecord as Row,Asset} from '../sync/vault.ts'
import {closeDialog} from './dialog.ts'
import {hooks} from './hooks.ts'
import {applyStoredTheme} from './shell.ts'
import {state,byId,persist,selectVault} from './state.ts'

/** Pass `{minor:true}` for a small, frequent change, so it does not use up a recovery snapshot of its own. */
export async function commit(records:Row[],assets:Asset[]=state.vault.assets,options?:SaveOptions){
  await persist(records,assets,options)
  state.featureDirty=false
  closeDialog()
  await hooks.render()
}

export async function put(r:Row,assets=state.vault.assets,options?:SaveOptions){
  const records=state.vault.records
  await commit(byId(r.id)?records.map(v=>v.id===r.id?r:v):[...records,r],assets,options)
}

export async function switchCampaign(id:string){
  state.atlasId=''
  state.side=''
  state.current='Campaign'
  selectVault(state.full,id)
  await hooks.render()
}

export async function load(){
  selectVault(await storage.read(),localStorage.getItem('campaign-id')||'')
  applyStoredTheme()
  await hooks.render()
}
