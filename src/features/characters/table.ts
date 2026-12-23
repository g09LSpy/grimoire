// Connects the table panel of an open sheet to its trackers and to saving.
import type {VaultRecord as Row} from '../../sync/vault.ts'
import {derive} from './engine.ts'
import type {Hero} from './draft.ts'
import type {Builder} from './state.ts'
import {resources} from './sheet.ts'
import {planRest,restChanges,sheetOf,trackerPanel} from './tracker-panel.ts'
import {trackerAction} from './tracker-actions.ts'
import {trackerSession,type TrackerSession} from './tracker-session.ts'
import {recordTrackers,type Trackers} from './trackers.ts'
import {strip} from './ui.ts'

type Host={update:(rows:Row[])=>void,notify:(text:string)=>void}

export function bindTable(root:HTMLElement,b:Builder,host:Host){
  let session:TrackerSession|undefined,stored:Row|undefined

  // Show new values now. The saved entry is made from the vault's own copy.
  function adopt(row:Row){
    const {current,temporary,conditions,hitDice}=row.fields.hero as Hero
    b.existing=row
    Object.assign(b.hero,{current,temporary,conditions,hitDice})
  }
  function saved(rows:Row[]){
    host.update(rows)
    stored=rows.find(r=>r.id===stored?.id)??stored
    if(!session?.pending()&&stored)b.existing=stored
  }
  function open(){
    stored=b.existing
    session=stored?.fields.hero?trackerSession({
      trackers:()=>sheetOf(b).trackers,limits:()=>sheetOf(b).limits,row:()=>stored!,saved,
      failed:err=>host.notify('Tracker changes are kept on this device but not saved yet. '+String(err))
    }):undefined
  }

  function redraw(){
    const panel=root.querySelector('.trackers')
    if(!panel)return
    const focused=(document.activeElement as HTMLElement|null)?.dataset?.hero
    const conditionsOpen=!!panel.querySelector<HTMLDetailsElement>('details:not(.counter-form)')?.open
    b.panel.canUndo=!!session?.canUndo()
    panel.outerHTML=trackerPanel(b,b.panel)
    const conditions=root.querySelector<HTMLDetailsElement>('.trackers details:not(.counter-form)')
    if(conditions)conditions.open=conditionsOpen
    const d=derive(b.hero)
    root.querySelector('#sheet-strip')!.innerHTML=root.querySelector('#numbers')!.innerHTML=strip(b.hero,d)
    root.querySelector('#sheet-resources')!.innerHTML=resources(b.hero,d,b.existing)
    if(focused)[...root.querySelectorAll<HTMLElement>('.trackers [data-hero]')].find(x=>x.dataset.hero===focused)?.focus({preventScroll:true})
  }

  function show(next:Trackers){
    adopt(recordTrackers(b.existing!,next,sheetOf(b).limits))
    redraw()
  }

  function act(key:string){
    if(!session)return
    if(key==='undo'){
      const last=session.undo()
      if(last)show(last)
      return
    }
    const outcome=trackerAction(key,{
      b,panel:b.panel,
      field:selector=>root.querySelector<HTMLInputElement>(selector)?.value??'',
      form:html=>{root.querySelector('#counter-form')!.innerHTML=html;root.querySelector<HTMLElement>('#counter-now')?.focus()}
    })
    if(outcome.message)host.notify(outcome.message)
    if(outcome.next){session.change(outcome.next);show(outcome.next)}
    else if(outcome.redraw)redraw()
  }

  /** Reads the rest form while it is being filled in. True when the field belonged to it. */
  function input(el:HTMLInputElement){
    const die=el.dataset.spend
    if(!die&&el.id!=='rest-healed')return !!el.closest('.trackers')
    const n=Math.max(0,Math.min(die?+el.max:99999,Math.trunc(+el.value||0)))
    if(die)b.panel.spend={...b.panel.spend,[die]:n}
    else b.panel.healed=n
    root.querySelector('#rest-changes')!.innerHTML=restChanges(planRest(sheetOf(b),b.panel))
    return true
  }

  // Anything outside the panel may read or change the entry, so waiting changes are saved before that click counts.
  async function beforeLeaving(ev:Event){
    if(!root.isConnected){document.removeEventListener('click',beforeLeaving,true);return}
    const button=(ev.target as Element).closest<HTMLElement>('button')
    if(!session?.pending()||!button||button.closest('.trackers'))return
    ev.preventDefault();ev.stopImmediatePropagation()
    try{await session.flush()}catch(err){
      host.notify('Tracker changes are kept on this device but not saved yet. '+String(err))
      session.leave();session=undefined
    }
    if(button.isConnected)button.click()
  }
  function whenHidden(){
    if(!root.isConnected)document.removeEventListener('visibilitychange',whenHidden)
    else if(document.hidden&&session?.pending())session.flush().catch(()=>{/* The note on this device remains. */})
  }
  document.addEventListener('click',beforeLeaving,true)
  document.addEventListener('visibilitychange',whenHidden)
  return {open,act,input}
}
