// Saving, switching campaigns and loading: every change that ends in a redraw.
import {withChanges} from '../core/settle.ts'
import {bridge} from '../features/characters/tracker-bridge.ts'
import * as storage from '../sync/storage.ts'
import type {SaveOptions,VaultRecord as Row,Asset} from '../sync/vault.ts'
import {closeDialog} from './dialog.ts'
import {hooks} from './hooks.ts'
import {applyStoredTheme} from './shell.ts'
import {state,byId,persist,selectVault,unsaved} from './state.ts'

/** Pass `{minor:true}` for a small, frequent change, so it does not use up a recovery snapshot of its own. */
export async function commit(records:Row[],assets:Asset[]=state.vault.assets,options?:SaveOptions){
  await persist(records,assets,options)
  state.featureDirty=false
  closeDialog()
  await hooks.render()
}

type Change=SaveOptions&{added?:Asset[],/** The entries as the editor opened them. */ opened?:Row[]}
/** Saves changed and new entries without a redraw. Everything else in the vault stays as it is now. */
export const change=(rows:Row[],{added=[],opened,...options}:Change={})=>
  persist(withChanges(state.vault.records,rows,opened),[...state.vault.assets,...added],options)

/** Saves what an editor of the page made, and draws the page again. */
export async function commitChanges(rows:Row[],{added=[],opened}:Change={}){
  await commit(withChanges(state.vault.records,rows,opened),[...state.vault.assets,...added])
}

/** Saves one entry from a dialog or a button and returns it as it was stored. The redraw would close an editor behind it. */
export async function put(r:Row,added:Asset[]=[],options?:SaveOptions){
  if(unsaved())throw Error('Save or discard the changes on the page first.')
  await commit(withChanges(state.vault.records,[r]),[...state.vault.assets,...added],options)
  return byId(r.id)!
}

export async function switchCampaign(id:string){
  if(!await bridge.settle())return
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
