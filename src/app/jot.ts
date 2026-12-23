// One line for tonight's session, from anywhere in the app. The page behind it stays as it is, unsaved changes included.
import {escape as e} from '../core/journal.ts'
import {live} from '../features/session/live.ts'
import {draftOf,keepDraft,noteDown} from '../features/session/note.ts'
import {clock,inPlay,noteTarget,stageOf} from '../features/session/plan.ts'
import {notify} from './dialog.ts'
import {hooks} from './hooks.ts'
import {state,campaign,unsaved} from './state.ts'

export function openJot(){
  if(document.querySelector('dialog[open]'))return
  if(!campaign()){notify('Start a campaign first. A note belongs to one.');return}
  const session=noteTarget(state.vault.records),draft='jot/'+state.active,box=document.createElement('dialog'),from=document.activeElement as HTMLElement|null
  box.id='jot'
  box.setAttribute('aria-labelledby','jot-title')
  const where=session?`Goes into ${e(session.title)}${inPlay(session)?'':stageOf(session)==='Planning'?', which has not begun yet':', which is over'}, with the time.`:'No session is planned or in play. This begins a new one.'
  box.innerHTML=`<form class="stack"><h2 id="jot-title">Jot it down</h2><label><span class="sr">What happened</span>
    <textarea name="text" rows="2" maxlength="4000" required autofocus placeholder="The ferryman took the coin and winked"></textarea></label>
    <p><small>${where} Enter saves, Shift and Enter begin a new line.</small></p><p class="error" role="alert"></p>
    <div class="actions"><button class="primary">Note it down</button><button type="button" value="note" data-action="new" data-id="Notes">Write a full note instead</button><button type="button" class="quiet" value="close">Close</button></div></form>`
  const area=box.querySelector('textarea')!,form=box.querySelector('form')!
  area.value=draftOf(draft)
  area.oninput=()=>{keepDraft(draft,area.value)}
  area.onkeydown=ev=>{if(ev.key==='Enter'&&!ev.shiftKey&&!ev.isComposing){ev.preventDefault();form.requestSubmit()}}
  form.onsubmit=async ev=>{
    ev.preventDefault()
    const text=area.value.trim()
    if(!text||form.inert)return
    form.inert=true
    try{
      const title=(await noteDown(text)).session.title
      keepDraft(draft,'')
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
    const choice=(ev.target as Element).closest('button')?.value
    if(choice)box.close()
    if(choice==='note'&&area.value.trim())handOver(area.value,draft)
  }
  box.onclose=()=>{box.remove();if(from?.isConnected)from.focus({preventScroll:true})}
  document.body.append(box)
  box.showModal()
}

/** The words go along into the form of the full note. If that cannot open now, they stay with the quick note. */
function handOver(text:string,draft:string,tries=20){
  const body=document.querySelector<HTMLTextAreaElement>('#modal[open] #body')
  if(body&&!body.value){
    body.value=text
    body.dispatchEvent(new Event('input',{bubbles:true}))
    keepDraft(draft,'')
  }else if(!body&&tries)setTimeout(()=>handOver(text,draft,tries-1),50)
}
