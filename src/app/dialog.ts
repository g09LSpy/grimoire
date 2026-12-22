// The single modal dialog, the notice line, and the object URLs that live as long as the dialog.
import {escape as e} from '../core/journal.ts'
import {$,btn} from './markup.ts'
import {state} from './state.ts'

let noticeTimer=0
let urls:string[]=[]

export const dialog=()=>$<HTMLDialogElement>('#modal')
export const closeDialog=()=>dialog().close()

export function initDialog(){
  const box=dialog()
  box.addEventListener('close',()=>{
    if(box.open)return
    urls.forEach(u=>URL.revokeObjectURL(u))
    urls=[]
  })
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

export function modal(title:string,html:string,save?:()=>void|Promise<void>,label='Save'){
  const box=dialog()
  if(box.open)box.close()
  const submit=save?`<button class="primary" type="submit">${e(label)}</button>`:''
  box.innerHTML=`<div class="split"><h2 id="modal-title">${e(title)}</h2>${btn('close','Close','','quiet')}</div>
    <form class="stack">${html}<div id="error" class="error" role="alert"></div>${submit}</form>`
  box.querySelector('form')!.onsubmit=async ev=>{
    ev.preventDefault()
    if(!save||state.busy)return
    state.busy=true
    try{await save()}catch(err){error(err)}finally{state.busy=false}
  }
  box.showModal()
  box.scrollTop=0
}
