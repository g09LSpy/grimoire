// The one store shared by the app modules: what is loaded, what is on screen and what is unsaved.
import {merge,project} from '../core/scope.ts'
import {buildIndex} from '../core/journal.ts'
import {setInstead} from '../ui/art.ts'
import {replacements} from '../features/pictures/own.ts'
import * as storage from '../sync/storage.ts'
import type {SaveOptions,Vault,VaultRecord as Row,Asset} from '../sync/vault.ts'

export const state = {
  // `full` holds every campaign; `vault` is the view of the active one.
  full:undefined as unknown as Vault,
  vault:undefined as unknown as Vault,
  search:undefined as unknown as ReturnType<typeof buildIndex>,
  active:'',
  current:'Campaign',
  // Entry a feature editor should open on its next mount.
  focus:'',
  atlasId:'',
  page:0,
  side:'',
  busy:false,
  featureDirty:false,
  atlasDirty:false,
  heroDirty:false
}

export const all=(kind:string)=>state.vault.records.filter(r=>r.kind===kind)
export const campaign=()=>all('Campaign')[0]
export const byId=(id:string)=>state.vault.records.find(r=>r.id===id)
export const fresh=(rows:Row[])=>[...rows].sort((a,b)=>b.updatedAt.localeCompare(a.updatedAt))
export const unsaved=()=>state.atlasDirty||state.heroDirty||state.featureDirty

export function selectVault(value:Vault,id:string){
  state.full=value
  state.vault=project(value,id)
  state.active=campaign()?.id||''
  setInstead(replacements(state.vault.records,state.vault.assets))
  state.search=buildIndex(state.vault.records)
  localStorage.setItem('campaign-id',state.active)
}

export async function persist(rows:Row[],assets:Asset[],options?:SaveOptions){
  const next=merge(state.full,state.active,rows,assets)
  next.version=await storage.write(next,state.full,options)
  selectVault(next,state.active)
}
