// What each button of the table panel does to the trackers.
import * as T from './trackers.ts'
import {counterForm,planRest,sheetOf,type PanelState} from './tracker-panel.ts'
import type {Builder} from './state.ts'

type Page={
  b:Builder,panel:PanelState,
  field:(selector:string)=>string,
  /** Shows a form in the panel without redrawing the rest. */
  form:(html:string)=>void
}
/** `next` holds new trackers. `redraw` is set when only the panel changed. */
export type Outcome={next?:T.Trackers,redraw?:boolean,message?:string}

const amount=(text:string)=>/^\d{1,5}$/.test(text.trim())?Number(text):undefined

function keepCounter(t:T.Trackers,id:string,{field}:Page):Outcome{
  const known=t.counters.find(c=>c.id===id)
  if(known&&T.isResource(known)){
    const left=amount(field('#counter-now'))
    return left===undefined?{message:'Enter a number.'}:{next:T.setCounter(t,id,{current:Math.min(left,known.max??left)})}
  }
  const name=field('#counter-name').trim(),now=field('#counter-now').trim(),max=amount(field('#counter-max'))??null
  if(!name)return {message:'Name the counter first.'}
  const number=amount(now)
  const value={
    name,max,reset:field('#counter-reset') as T.Reset,current:number??(now?0:max??0),
    text:number===undefined&&now?now:undefined
  }
  if(id)return {next:T.setCounter(t,id,value)}
  return {next:{...t,counters:[...t.counters,{id:crypto.randomUUID(),...value}]}}
}

function changeHp(t:T.Trackers,max:T.Limits,op:string,{field}:Page):Outcome{
  const n=amount(field('#hp-amount'))
  if(n===undefined)return {message:'Enter an amount first.'}
  return {next:op==='damage'?T.damage(t,max,n):op==='heal'?T.heal(t,max,n):{...t,temp:n}}
}

function rest(op:string,page:Page):Outcome{
  const {panel,b}=page
  if(op==='short'||op==='long'){Object.assign(panel,{rest:op,spend:{},healed:0});return {redraw:true}}
  if(op==='cancel'){panel.rest=undefined;return {redraw:true}}
  if(op==='roll'){
    if(!Object.values(panel.spend).some(Boolean))return {message:'Choose how many Hit Dice to spend.'}
    panel.healed=T.rollDice(panel.spend,sheetOf(b).con)
    return {redraw:true}
  }
  const plan=planRest(sheetOf(b),panel)
  if(plan.problem)return {message:plan.problem}
  if(plan.kind==='short'&&Object.values(panel.spend).some(Boolean)&&!panel.healed)
    return {message:'Roll the dice or enter the Hit Points regained first.'}
  panel.rest=undefined
  return {next:plan.next}
}

/** `key` is what follows "track:" on the button. */
export function trackerAction(key:string,page:Page):Outcome{
  const [op,...rest_]=key.split(':'),last=rest_.at(-1)??''
  const {trackers:t,limits:max}=sheetOf(page.b),by=Number(last)
  // Counter ids may hold a colon themselves, so only the step is cut off.
  const id=op==='count'||op==='use'?rest_.slice(0,-1).join(':'):rest_.join(':')
  switch(op){
    case 'hp':return {next:by<0?T.damage(t,max,-by):T.heal(t,max,by)}
    case 'damage':case 'heal':case 'temp':return changeHp(t,max,op,page)
    case 'successes':case 'failures':return {next:{...t,[op]:t[op]>by?by:by+1}}
    case 'slot':return {next:T.setSlot(t,+rest_[0],T.togglePip(t.slots[+rest_[0]],max.slots[+rest_[0]],by))}
    case 'pact':return {next:{...t,pact:T.togglePip(t.pact,max.pact,by)}}
    case 'die':{
      const die=rest_[0],spent=Math.max(0,Math.min(max.dice[die],(t.dice[die]||0)+by))
      return {next:{...t,dice:{...t.dice,[die]:spent}}}
    }
    case 'inspired':return {next:{...t,inspired:!t.inspired}}
    case 'exhaustion':return {next:{...t,exhaustion:Math.max(0,Math.min(6,t.exhaustion+by))}}
    case 'condition':return {next:T.toggleCondition(t,id)}
    case 'count':return {next:T.stepCounter(t,id,by)}
    case 'use':{
      const c=t.counters.find(c=>c.id===id)
      return c?{next:T.setCounter(t,id,{current:c.current>by?c.current-1:c.current+1})}:{}
    }
    case 'edit':page.form(counterForm(t.counters.find(c=>c.id===id)));return {}
    case 'keep':return keepCounter(t,id,page)
    case 'drop':return {next:{...t,counters:t.counters.filter(c=>c.id!==id)}}
    default:return rest(op,page)
  }
}
