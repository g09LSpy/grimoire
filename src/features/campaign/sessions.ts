// Recording events during a session and turning them into a recap.
import type {VaultRecord as Row} from '../../sync/vault.ts'
import {recap} from './engine.ts'
import {button,newest,q} from './ui.ts'

export const sessionLog=()=>`<div class="panel stack"><label>Quick event<input id="log-line" `+
  `placeholder="Decision, interaction, item or quest change"></label><div class="actions">`+
  `${button('log-event','Record event')}${button('make-recap','Build recap')}`+
  `${button('previous','Insert previous recap')}</div>`+
  `<small id="log-status" role="status">Events stay in entry order. Save before closing.</small></div>`

export const previousSession=(r:Row,rows:Row[])=>
  rows.filter(x=>x.kind==='Sessions'&&x.id!==r.id&&x.body).sort(newest)[0]

export function assertNoPendingEvent(r:Row){
  if(r.kind==='Sessions'&&q('log-line').value.trim())throw Error('Record the pending event before saving.')
}

export function bindSession(r:Row,rows:Row[],field:(key:string)=>HTMLInputElement,body:HTMLInputElement){
  const events=field('Events'),status=q('log-status')
  q('log-event').onclick=()=>{
    const line=q('log-line').value.trim()
    if(!line)return
    events.value+=(events.value?'\n':'')+line
    q('log-line').value=''
    status.textContent='Recorded · '+line
  }
  q('make-recap').onclick=()=>{
    const text=recap(events.value)
    if(text&&(!body.value||confirm('Replace the recap with the recorded events?')))body.value=text
    status.textContent=text?'Recap updated above.':'Record an event first.'
  }
  q('previous').onclick=()=>{
    const prior=previousSession(r,rows)
    if(prior)field('Previous recap').value=prior.body
    status.textContent=prior?'Copied from '+prior.title:'No earlier recap found.'
  }
}
