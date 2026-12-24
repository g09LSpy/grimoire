// The chapter in the address, so that reload and Back work. Unsaved work and open dialogs hold the page where it is.
import {act} from './actions.ts'
import {closeDialog,dialog,error,notify} from './dialog.ts'
import {state} from './state.ts'
import {tabs} from './tabs.ts'

const path=(tab:string)=>'#/'+tab.toLowerCase()
let place=0, returning=false
let returnTo=(_entry?:string)=>true

/** The entry that lies open over its list. Back closes it before it leaves the chapter. */
export const openedEntry=():string|undefined=>history.state?.entry
export function followEntry(entry?:string){
  if(entry===openedEntry())return
  if(entry&&!openedEntry())history.pushState({place:++place,entry},'')
  else history.replaceState(entry?{place,entry}:{place},'')
}
/** The chapter shows this entry, or its list, when Back or Forward asks. False keeps the page where it is. */
export const onReturn=(show:typeof returnTo)=>{returnTo=show}

export const chapterInAddress=()=>Object.keys(tabs).find(tab=>path(tab)===location.hash)

export function openAddress(){
  state.current=chapterInAddress()??state.current
  place=Number(history.state?.place)||0
  history.replaceState({place,entry:openedEntry()},'',path(state.current))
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
  // A window of a chapter closes before the page behind it changes.
  const over=[...document.querySelectorAll<HTMLDialogElement>('dialog:is(.gear-window,.picture-window,#faces,.map-table)[open]')].at(-1)
  if(over){
    over.close()
    if(ev.state!==null&&next!==place)stay()
    return
  }
  if(state.busy||dialog().open){
    if(state.busy)notify('Still saving. Try again in a moment.')
    else if(dialog().querySelector('[type=submit]'))notify('Close the open window first.')
    else closeDialog()
    if(ev.state!==null&&next!==place)stay()
    return
  }
  const tab=chapterInAddress()
  if(!tab||tab===state.current){
    if(ev.state===null)returnTo()
    else if(returnTo(ev.state.entry))place=next
    else stay()
    return
  }
  act('go',tab).then(()=>{
    if(state.current===tab){if(ev.state!==null)place=next}
    else if(ev.state!==null)stay()
    else history.replaceState({place},'',path(state.current))
  }).catch(error)
}
