// The single modal dialog, the notice line, and the object URLs that live as long as the dialog.
import {escape as e} from '../core/journal.ts'
import {$,btn} from './markup.ts'
import {state} from './state.ts'

let noticeTimer=0
let urls:string[]=[]
// Something was typed, ticked or added in the open form and is not saved.
let touched=false

export const dialog=()=>$<HTMLDialogElement>('#modal')
export const changedDialog=()=>touched&&dialog().open
/** Closes without asking: after a save, or when the DM chose to discard. */
export const closeDialog=()=>{touched=false;$('#discard')?.remove();dialog().close()}

export function initDialog(){
  const box=dialog()
  box.addEventListener('input',touch)
  box.addEventListener('change',touch)
  // Before the button's own handler, which may redraw the list the button stands in.
  box.addEventListener('click',touch,true)
  // Escape is stopped here, because a browser may refuse to hold a dialog open the second time it is pressed.
  box.addEventListener('keydown',ev=>{if(ev.key==='Escape')leaving(ev)})
  box.addEventListener('cancel',leaving)
  box.addEventListener('close',()=>{
    if(box.open)return
    // Closed by something that cannot be stopped, such as the Back button of a phone. The form is still there.
    if(touched){box.showModal();leave();return}
    urls.forEach(u=>URL.revokeObjectURL(u))
    urls=[]
  })
}

function leaving(ev:Event){
  if(ev.target!==dialog()&&ev.type==='cancel'||!changedDialog())return
  ev.preventDefault()
  leave()
}

// While the form is being saved there is nothing to discard: it closes by itself, or says why it could not be saved.
function leave(){
  if(state.busy)error('Still saving. Wait a moment.')
  else askDiscard(closeDialog)
}

// Fields that only search or choose do not count. The form's own buttons add, remove and roll, so they do.
function touch(ev:Event){
  const el=ev.target as HTMLElement
  // A field left while the form closes still reports a change. After a save that would open the form again.
  if(!dialog().open||!el.closest('form[data-saves]'))return
  if(ev.type==='click'?el.closest('button[type=button]:not([data-action],[data-link])'):!el.closest('[type=search],[data-choice]'))touched=true
}

/** Asks before unsaved input in the dialog is thrown away. Escape means keep editing. */
export function askDiscard(discard:()=>void){
  if($('#discard'))return
  const box=document.createElement('dialog')
  box.id='discard'
  box.className='stack'
  box.setAttribute('role','alertdialog')
  box.setAttribute('aria-labelledby','discard-title')
  box.innerHTML=`<h2 id="discard-title">Discard changes?</h2><p>What you entered here is not saved yet.</p>
    <div class="actions"><button type="button" class="primary" value="keep">Keep editing</button>
    <button type="button" class="danger" value="discard">Discard changes</button></div>`
  box.onclick=ev=>{
    const choice=(ev.target as Element).closest('button')?.value
    if(!choice)return
    box.close()
    if(choice==='discard')discard()
  }
  box.onclose=()=>box.remove()
  document.body.append(box)
  box.showModal()
}

/** The Close button. */
export function requestClose(){
  if(changedDialog())leave()
  else closeDialog()
}

export function objectUrl(blob:Blob){
  const url=URL.createObjectURL(blob)
  urls.push(url)
  return url
}

export function notify(msg:string){
  clearTimeout(noticeTimer)
  $('#notice').textContent=msg
  noticeTimer=window.setTimeout(()=>$('#notice').textContent='',4700)
}

export function error(err:unknown){
  const msg=err instanceof Error?err.message:String(err)
  if(dialog().open) $('#error').textContent=msg
  else notify(msg)
}

/** `guard` asks before closing with unsaved input. Leave it off for a form that only chooses something. */
export function modal(title:string,html:string,save?:()=>void|Promise<void>,label='Save',guard=true){
  const box=dialog()
  if(box.open)closeDialog()
  touched=false
  const submit=save?`<button class="primary" type="submit">${e(label)}</button>`:''
  box.innerHTML=`<div class="split"><h2 id="modal-title">${e(title)}</h2>${btn('close','Close','','quiet')}</div>
    <form class="stack"${save&&guard?' data-saves':''}>${html}<div id="error" class="error" role="alert"></div>${submit}</form>`
  box.querySelector('form')!.onsubmit=async ev=>{
    ev.preventDefault()
    if(!save||state.busy)return
    const form=ev.target as HTMLFormElement,focused=document.activeElement as HTMLElement|null
    state.busy=true
    // The values are read now. Anything typed from here on would vanish when the form closes.
    form.inert=true
    try{await save()}catch(err){error(err)}finally{
      state.busy=false
      form.inert=false
      if(form.contains(focused)&&box.open)focused!.focus()
    }
  }
  box.showModal()
  box.scrollTop=0
}
