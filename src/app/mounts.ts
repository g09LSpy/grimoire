// Hands each chapter's editor its element and the callbacks it needs.
// `stale` reports that a newer render has started, so a late import must not mount.
import * as tools from '../features/campaign/editor.ts'
import type {Context} from '../core/context.ts'
import type {VaultRecord as Row,Asset} from '../sync/vault.ts'
import {act} from './actions.ts'
import {commit,put} from './changes.ts'
import {error,notify} from './dialog.ts'
import {download} from './exports.ts'
import {hooks} from './hooks.ts'
import {$} from './markup.ts'
import {show} from './record-show.ts'
import {state,byId,persist} from './state.ts'

async function saveFeature(records:Row[],changed:Row[],added:Asset[]){
  if(state.busy||records!==state.vault.records)throw Error('Reload the entry before saving.')
  state.busy=true
  try{
    const updates=new Map(changed.map(r=>[r.id,r]))
    const next=[...state.vault.records.map(r=>updates.get(r.id)||r),...changed.filter(r=>!byId(r.id))]
    await commit(next,[...state.vault.assets,...added])
  }finally{state.busy=false}
}

async function mountFeature(stale:()=>boolean){
  const mod=['Gear','Monsters','Rules'].includes(state.current)?await import('../features/library/editor.ts'):tools
  if(stale())return
  const ctx:Context={
    root:$('#feature'),tab:state.current,focus:state.focus,records:state.vault.records,assets:state.vault.assets,
    notify,
    dirty:v=>{state.featureDirty=v},
    open:id=>{const r=byId(id);if(r)show(r);else notify('Entry unavailable')},
    go:tab=>{act('go',tab).catch(error)},
    save:(changed,added=[])=>saveFeature(ctx.records,changed,added)
  }
  state.focus=''
  await mod.mount(ctx)
}

async function mountCharacters(stale:()=>boolean){
  const {mount}=await import('../features/characters/editor.ts')
  const {registerHomebrew}=await import('../features/characters/homebrew.ts')
  await registerHomebrew(state.vault.records)
  if(stale())return
  mount($('#company'),state.vault.records,{
    show,notify,download,
    dirty:value=>{state.heroDirty=value},
    save:async row=>{
      if(state.busy)throw Error('Save already in progress.')
      state.busy=true
      try{
        await put(row)
        state.heroDirty=false
        notify('Character saved')
      }finally{state.busy=false}
    }
  })
}

async function saveAtlas(rows:Row[],id:string){
  if(state.busy)throw Error('Save already in progress.')
  state.busy=true
  try{
    await persist(rows,state.vault.assets)
    state.atlasId=id
    state.atlasDirty=false
    await hooks.render()
    notify('Atlas saved')
  }finally{state.busy=false}
}

async function mountMaps(stale:()=>boolean){
  const {mount}=await import('../features/maps/editor.ts')
  if(stale())return
  mount($('#atlas'),state.vault.records,state.atlasId,{
    dirty:value=>{state.atlasDirty=value},notify,show,
    navigate:id=>{state.atlasId=id;hooks.render().catch(error)},
    save:saveAtlas
  })
}

export const hasFeatureRoot=(tab:string)=>!['Vault','Legal','Characters','Maps'].includes(tab)

export async function mountEditor(stale:()=>boolean,feature:boolean){
  if(feature)await mountFeature(stale)
  if(state.current==='Characters')await mountCharacters(stale)
  if(state.current==='Maps')await mountMaps(stale)
}
