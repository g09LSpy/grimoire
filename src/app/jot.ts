// One line for tonight's session, from anywhere in the app. The page behind it stays as it is, unsaved changes included.
import {escape as e} from '../core/journal.ts'
import {bridge} from '../features/characters/tracker-bridge.ts'
import {live} from '../features/session/live.ts'
import {begin,clock,inPlay,jot,nextSession,tonight} from '../features/session/plan.ts'
import {notify} from './dialog.ts'
import {hooks} from './hooks.ts'
import {state,campaign,unsaved} from './state.ts'

// What was typed and not sent, for when the window closes by accident.
let left=''

/** Saves a line to the evening that is being played or planned, or begins one. Returns its title. */
export async function noteDown(text:string){
  const session=tonight(state.vault.records)
  if(session)await bridge.saveRows([{id:session.id,change:r=>jot(r,text)}])
  else await bridge.saveRows([],[jot(begin(nextSession(state.vault.records)),text)])
  return tonight(state.vault.records)!.title
}

export function openJot(){
  if(document.querySelector('dialog[open]'))return
  if(!campaign()){notify('Start a campaign first. A note belongs to one.');return}
  const session=tonight(state.vault.records),box=document.createElement('dialog'),from=document.activeElement as HTMLElement|null
  box.id='jot'
  box.setAttribute('aria-labelledby','jot-title')
  const where=session?`Goes into ${e(session.title)}${inPlay(session)?'':', which has not begun yet'}, with the time.`:'No session is planned or in play. This begins a new one.'
  box.innerHTML=`<form class="stack"><h2 id="jot-title">Jot it down</h2><label><span class="sr">What happened</span>
    <textarea name="text" rows="2" maxlength="4000" required autofocus placeholder="The ferryman took the coin and winked"></textarea></label>
    <p><small>${where} Enter saves, Shift and Enter begin a new line.</small></p><p class="error" role="alert"></p>
    <div class="actions"><button class="primary">Note it down</button><button type="button" value="note" data-action="new" data-id="Notes">Write a full note instead</button><button type="button" class="quiet" value="close">Close</button></div></form>`
  const area=box.querySelector('textarea')!,form=box.querySelector('form')!
  area.value=left
  area.oninput=()=>{left=area.value}
  area.onkeydown=ev=>{if(ev.key==='Enter'&&!ev.shiftKey&&!ev.isComposing){ev.preventDefault();form.requestSubmit()}}
  form.onsubmit=async ev=>{
    ev.preventDefault()
    const text=area.value.trim()
    if(!text||form.inert)return
    form.inert=true
    try{
      const title=await noteDown(text)
      left=''
      box.close()
      notify('Noted in '+title+', '+clock())
      // The page may show this session. If it cannot redraw itself, and nothing on it is unsaved, it is drawn again.
      if(!live.refresh?.()&&!session&&!unsaved()&&['Campaign','Sessions'].includes(state.current))await hooks.render()
    }catch(err){
      form.inert=false
      box.querySelector('.error')!.textContent=err instanceof Error?err.message:String(err)
      area.focus()
    }
  }
  box.onclick=ev=>{
    // The full note is an action of the app, which hears the same click a moment later.
    if((ev.target as Element).closest('button')?.value)box.close()
  }
  box.onclose=()=>{box.remove();if(from?.isConnected)from.focus({preventScroll:true})}
  document.body.append(box)
  box.showModal()
}
