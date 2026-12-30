// The <dm-journal> element: global event wiring, first load and the offline worker.
import {revise} from '../core/journal.ts'
import {bridge} from '../features/characters/tracker-bridge.ts'
import {allowEveryFile} from '../ui/save-file.ts'
import {act} from './actions.ts'
import {load,put,switchCampaign} from './changes.ts'
import {askDiscard,changedDialog,closeDialog,dialog,error,notify} from './dialog.ts'
import {openJot} from './jot.ts'
import {loreFolder} from './lore-folder.ts'
import {mapFolder} from './map-folder.ts'
import {show} from './record-show.ts'
import {palette} from './search.ts'
import {state,byId,unsaved} from './state.ts'
import {autoKey,bridge as desktop,checkUpdates,nativeUpdates} from './updates.ts'

// A [[wiki link]] opens its entry if the title is unique, and searches otherwise.
async function followLink(title:string){
  // The entry could be changed from its dialog, and the redraw after that would close the editor.
  if(unsaved()){notify('Save or discard changes first.');return}
  if(changedDialog()){askDiscard(()=>{closeDialog();followLink(title).catch(error)});return}
  if(!await bridge.settle())return
  const matches=state.vault.records.filter(x=>x.title===title)
  if(matches.length===1)show(matches[0])
  else palette(title)
}

let next:(()=>void)|undefined
function afterSave(work:()=>void){
  const waiting=!!next,until=Date.now()+5000
  next=work
  if(waiting)return
  const look=()=>{
    if(state.busy&&Date.now()<until){setTimeout(look,30);return}
    const now=next
    next=undefined
    if(!state.busy&&!dialog().open)now?.()
  }
  look()
}
function onClick(ev:Event){
  const button=(ev.target as Element).closest<HTMLButtonElement>('button')
  if(!button)return
  const {link,action,id}=button.dataset
  // Pages save by themselves. A click during that waits for it, unless a form is being saved, and only the last one counts.
  if(state.busy){
    if((link||action)&&!dialog().open)afterSave(()=>{if(link)followLink(link).catch(error);else if(action==='jot')openJot();else act(action!,id).catch(error)})
    return
  }
  if(link)followLink(link).catch(error)
  // A note goes beside whatever is open, also beside unsaved changes.
  else if(action==='jot')openJot()
  else if(action)act(action,id).catch(error)
}

const typing=(el:Element|null)=>!!el?.closest('input:not([type=checkbox],[type=radio]),textarea,select,[contenteditable]')
function onKey(ev:KeyboardEvent){
  // J for a quick note, wherever the DM is. It changes nothing on the page, so an open form may stay unsaved.
  if(ev.key.toLowerCase()==='j'&&!ev.ctrlKey&&!ev.metaKey&&!ev.altKey&&!ev.repeat&&!ev.defaultPrevented&&!typing(document.activeElement)&&!document.querySelector('dialog[open]')){
    ev.preventDefault()
    openJot()
    return
  }
  if(!(ev.ctrlKey||ev.metaKey)||ev.key.toLowerCase()!=='k')return
  ev.preventDefault()
  if(!dialog().open&&!unsaved())palette()
}

// Ticks wait for one another. The page is drawn again after each, so they are kept by entry and not by box.
const ticks=new Map<string,boolean>()
let ticking=false
async function tickTasks(){
  if(ticking)return
  ticking=true
  try{
    while(ticks.size){
      if(state.busy){await new Promise(done=>setTimeout(done,30));continue}
      const [id,done]=[...ticks][0],r=byId(id)
      ticks.delete(id)
      if(!r)continue
      state.busy=true
      try{await put(revise(r,{fields:{...r.fields,done}}),[],{minor:true})}catch(err){
        const box=document.querySelector<HTMLInputElement>(`[data-task="${CSS.escape(id)}"]`)
        if(box)box.checked=!done
        error(err)
      }finally{state.busy=false}
    }
  }finally{ticking=false}
}

function onChange(ev:Event){
  const box=ev.target as HTMLInputElement
  if(box.id==='campaign-switch'){
    if(state.busy||unsaved())box.value=state.active
    else switchCampaign(box.value).catch(error).finally(()=>{box.value=state.active})
    return
  }
  if(box.id==='auto-check'){localStorage.setItem(autoKey,box.checked?'yes':'no');return}
  if(!box.dataset.task)return
  ticks.set(box.dataset.task,box.checked)
  tickTasks()
}

function registerOfflineWorker(){
  if(desktop||!('serviceWorker' in navigator))return
  if(!['https:','http:'].includes(location.protocol)||location.hostname==='tauri.localhost')return
  navigator.serviceWorker.register('/sw.js',{updateViaCache:'none'}).catch(()=>notify('Offline cache unavailable.'))
}

export class Journal extends HTMLElement {
  connectedCallback(){
    document.addEventListener('click',onClick)
    document.addEventListener('click',allowEveryFile,true)
    document.addEventListener('keydown',onKey)
    this.onchange=onChange
    load().then(()=>{
      mapFolder.watch()
      loreFolder.watch()
      if(nativeUpdates&&localStorage.getItem(autoKey)==='yes')return checkUpdates(true)
    }).catch(err=>{this.textContent='Cannot open your vault. '+err})
    registerOfflineWorker()
  }
}

// Closing the window with unsaved editor work asks first.
export function guardUnload(){
  window.addEventListener('beforeunload',event=>{
    if(!unsaved()&&!changedDialog())return
    event.preventDefault()
    event.returnValue=true
  })
}
