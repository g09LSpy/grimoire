// Saving, switching campaigns and loading: every change that ends in a redraw.
import * as storage from '../sync/storage.ts'
import type {VaultRecord as Row,Asset} from '../sync/vault.ts'
import {closeDialog} from './dialog.ts'
import {hooks} from './hooks.ts'
import {applyStoredTheme} from './shell.ts'
import {state,byId,persist,selectVault} from './state.ts'

export async function commit(records:Row[],assets:Asset[]=state.vault.assets){
  await persist(records,assets)
  state.featureDirty=false
  closeDialog()
  await hooks.render()
}

export async function put(r:Row,assets=state.vault.assets){
  const records=state.vault.records
  await commit(byId(r.id)?records.map(v=>v.id===r.id?r:v):[...records,r],assets)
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
