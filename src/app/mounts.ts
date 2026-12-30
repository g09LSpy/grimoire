// Hands each chapter's editor its element and the callbacks it needs.
// `stale` reports that a newer render has started, so a late import must not mount.
import * as tools from '../features/campaign/editor.ts'
import type {CombatHost} from '../features/combat/editor.ts'
import type {Context} from '../core/context.ts'
import type {VaultRecord as Row,Asset} from '../sync/vault.ts'
import {mountBook} from '../features/pictures/book.ts'
import {act} from './actions.ts'
import {change,commitChanges} from './changes.ts'
import {error,notify} from './dialog.ts'
import {download} from './exports.ts'
import {withChanges} from '../core/settle.ts'
import {hooks} from './hooks.ts'
import {loreFolder} from './lore-folder.ts'
import {mapFolder} from './map-folder.ts'
import {$} from './markup.ts'
import {imageOf,show} from './record-show.ts'
import {followEntry,onReturn,openedEntry} from './route.ts'
import {viewsMaps} from '../ui/save-file.ts'
import {state,byId,persist} from './state.ts'

const busy='Another change is being saved. Try again in a moment.'

/** Editors get the entries as they were when they opened, and hand back only what they changed. */
async function saveFeature(opened:Row[],changed:Row[],added:Asset[]){
  if(state.busy)throw Error(busy)
  state.busy=true
  try{await commitChanges(changed,{added,opened})}finally{state.busy=false}
}

async function mountFeature(stale:()=>boolean){
  const gear=state.current==='Gear'?await import('../features/gear/editor.ts'):undefined
  const mod=gear?{mount:gear.mountGear}:['Monsters','Rules'].includes(state.current)?await import('../features/library/editor.ts'):tools
  if(stale())return
  const ctx:Context={
    root:$('#feature'),tab:state.current,focus:state.focus,records:state.vault.records,assets:state.vault.assets,
    notify,
    dirty:v=>{state.featureDirty=v},
    open:id=>{const r=byId(id);if(r)show(r);else notify('Entry unavailable')},
    fight:async id=>{
      await act('fight',id)
    },
    entry:openedEntry,follow:followEntry,onReturn,back:()=>history.back(),
    go:tab=>{act('go',tab).catch(error)},
    save:(changed,added=[])=>saveFeature(ctx.records,changed,added)
  }
  state.focus=''
  onReturn(()=>true)
  await mod.mount(ctx)
}

async function mountCharacters(stale:()=>boolean){
  const {mount}=await import('../features/characters/editor.ts')
  const {registerHomebrew}=await import('../features/characters/homebrew.ts')
  await registerHomebrew(state.vault.records)
  if(stale())return
  onReturn(()=>true)
  mount($('#company'),state.vault.records,{
    show,notify,download,entry:openedEntry,follow:followEntry,onReturn,
    dirty:value=>{state.heroDirty=value},
    save:async (row,added=[])=>{
      if(state.busy)throw Error(busy)
      state.busy=true
      try{
        await commitChanges([row],{added})
        state.heroDirty=false
        notify('Character saved')
      }finally{state.busy=false}
    }
  })
}

// One URL per attachment, kept for the life of the page: the URLs of dialog.ts end when a dialog closes.
const pictures=new Map<string,string>()
function picture(imageId?:string){
  if(!imageId)return
  let url=pictures.get(imageId)
  if(!url){
    const blob=imageOf({imageId} as Row)
    if(blob)pictures.set(imageId,url=URL.createObjectURL(blob))
  }
  return url
}

async function mountCombat(stale:()=>boolean){
  const {mount}=await import('../features/combat/editor.ts')
  const {registerHomebrew}=await import('../features/characters/homebrew.ts')
  await registerHomebrew(state.vault.records)
  if(stale())return
  const host:CombatHost={
    root:$('#combat'),records:()=>state.vault.records,focus:state.focus,notify,picture,
    open:id=>{const r=byId(id);if(r)show(r);else notify('Entry unavailable')},
    go:tab=>{act('go',tab).catch(error)},
    save:rows=>saveFeature(state.vault.records,rows,[]),
    entry:openedEntry,follow:followEntry,onReturn,back:()=>history.back()
  }
  state.focus=''
  onReturn(()=>true)
  await mount(host)
}

async function saveAtlas(opened:Row[],rows:Row[],id:string){
  if(state.busy)throw Error(busy)
  state.busy=true
  try{
    // The editor hands back every entry it knows. Those it did not touch may be out of date by now.
    const known=new Set(opened)
    await change(rows.filter(r=>!known.has(r)),{opened})
    state.atlasId=id
    state.atlasDirty=false
    await hooks.render()
    notify('Atlas saved')
  }finally{state.busy=false}
}

async function removeMaps(opened:Row[],gone:Set<string>,changed:Row[],id:string){
  if(state.busy)throw Error(busy)
  state.busy=true
  try{
    const {stillInStep}=await import('../features/maps/folder.ts')
    changed=await stillInStep(opened,changed)
    await persist(withChanges(state.vault.records,changed,opened).filter(r=>r.kind!=='Atlas'||!gone.has(r.id)),state.vault.assets)
    state.atlasId=id
    state.atlasDirty=false
    await hooks.render()
    notify(gone.size===1?'Map deleted':gone.size+' maps deleted')
  }finally{state.busy=false}
}

async function mountMaps(stale:()=>boolean){
  const {mount}=viewsMaps()?await import('../features/maps/viewer.ts'):await import('../features/maps/editor.ts')
  await tools.loadBackgrounds(state.vault.records,imageOf)
  if(stale())return
  const opened=state.vault.records
  mount($('#atlas'),opened,state.atlasId,{
    dirty:value=>{state.atlasDirty=value},notify,show,
    navigate:id=>{state.atlasId=id;hooks.render().catch(error)},
    save:(rows,id)=>saveAtlas(opened,rows,id),
    onRefresh:keep=>{hooks.keepView=keep},
    remove:(gone,changed,id)=>removeMaps(opened,gone,changed,id)
  })
  mapFolder.show()
}

export const hasFeatureRoot=(tab:string)=>!['Vault','Legal','Characters','Maps','Combat'].includes(tab)

export async function mountEditor(stale:()=>boolean,feature:boolean){
  if(feature)await mountFeature(stale)
  if(state.current==='Vault'){mountBook($('#page'),state.vault.records);loreFolder.show()}
  if(state.current==='Characters')await mountCharacters(stale)
  if(state.current==='Maps')await mountMaps(stale)
  if(state.current==='Combat')await mountCombat(stale)
}
