// The chapter in the address, so that reload and Back work. Unsaved work and open dialogs hold the page where it is.
import {act} from './actions.ts'
import {closeDialog,dialog,error,notify} from './dialog.ts'
import {state} from './state.ts'
import {tabs} from './tabs.ts'

const path=(tab:string)=>'#/'+tab.toLowerCase()
let place=0, returning=false

export const chapterInAddress=()=>Object.keys(tabs).find(tab=>path(tab)===location.hash)

export function openAddress(){
  state.current=chapterInAddress()??state.current
  place=Number(history.state?.place)||0
  history.replaceState({place},'',path(state.current))
  window.addEventListener('popstate',onPop)
}

export function followChapter(){
  if(location.hash!==path(state.current))history.pushState({place:++place},'',path(state.current))
}

function onPop(ev:PopStateEvent){
  if(returning){returning=false;return}
  const next=Number(ev.state?.place)||0
  // A typed address has no place yet.
  if(ev.state===null)history.replaceState({place:++place},'')
  const stay=()=>{returning=true;history.go(place-next)}
  if(state.busy||dialog().open){
    if(state.busy)notify('Still saving. Try again in a moment.')
    else if(dialog().querySelector('[type=submit]'))notify('Close the open window first.')
    else closeDialog()
    if(ev.state!==null&&next!==place)stay()
    return
  }
  const tab=chapterInAddress()
  if(!tab||tab===state.current){if(ev.state!==null)place=next;return}
  act('go',tab).then(()=>{
    if(state.current===tab){if(ev.state!==null)place=next}
    else if(ev.state!==null)stay()
    else history.replaceState({place},'',path(state.current))
  }).catch(error)
}
