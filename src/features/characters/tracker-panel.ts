// The table panel above a character sheet. It draws and reads trackers; saving is the session's work.
import {escape as e} from '../../core/journal.ts'
import type {VaultRecord as Row} from '../../sync/vault.ts'
import {derive} from './engine.ts'
import type {Builder} from './state.ts'
import type {Hero} from './draft.ts'
import type {Note} from './tracker-session.ts'
import {button,plus} from './ui.ts'
import * as T from './trackers.ts'

/** What is open in the panel besides the trackers themselves. */
export type PanelState={rest?:'short'|'long',spend:Record<string,number>,healed:number,canUndo:boolean}
export const closedPanel=():PanelState=>({spend:{},healed:0,canUndo:false})

export type Sheet={trackers:T.Trackers,limits:T.Limits,con:number,species:string,conditions:string[]}
export function sheetOf(b:Builder):Sheet{
  const d=derive(b.hero),limits=T.limits(b.hero,d)
  return {
    trackers:T.readTrackers(b.existing,b.hero,limits),limits,con:d.mods.CON,species:b.hero.species,
    conditions:T.conditionChoices(b.rows).map(c=>c.name)
  }
}

const act=(key:string,label:string,cls='')=>button('track:'+key,label,cls)
// The visible sign is short, so the button says in words what it does.
const named=(key:string,sign:string,name:string,pressed?:boolean)=>
  `<button type="button" data-hero="track:${e(key)}" aria-label="${e(name)}"`+
  `${pressed===undefined?'':` aria-pressed="${pressed}"`}>${e(sign)}</button>`

const row=(name:string,state:string,controls:string)=>
  `<div class="row"><div><strong>${e(name)}</strong><small>${e(state)}</small></div><div class="actions">${controls}</div></div>`

function pips(key:string,name:string,spent:number,max:number){
  const left=Math.max(0,max-spent)
  const marks=Array.from({length:max},(_,i)=>
    named(key+':'+i,i<left?'◆':'◇',name+' '+(i+1)+(i<left?', available':', spent'))).join('')
  return row(name,left+' of '+max+' left',marks)
}

function hitPoints({trackers:t,limits:max}:Sheet){
  const now=T.hitPoints(t,max)
  const steps=[-5,-1,1,5].map(n=>named('hp:'+n,(n<0?'−':'+')+Math.abs(n),(n<0?'Lose ':'Regain ')+Math.abs(n)+' HP')).join('')
  return row('Hit Points',now+' / '+max.hp+(t.temp?' · '+t.temp+' temporary':''),steps)+
    '<div class="toolbar"><label>Amount<input id="hp-amount" type="number" min="0" inputmode="numeric"></label>'+
    act('damage','Damage')+act('heal','Heal')+act('temp','Set temporary HP')+'</div>'
}

const verdict=(t:T.Trackers)=>t.failures>=3?'Dead':t.successes>=3?'Stable':t.successes+' saved · '+t.failures+' failed'
function deathSaves(t:T.Trackers){
  const marks=(key:'successes'|'failures',title:string,word:string,sign:string)=>`<span class="saves"><small>${title}</small>`+
    [0,1,2].map(i=>named(key+':'+i,i<t[key]?sign:'○',word+' '+(i+1),i<t[key])).join('')+'</span>'
  return row('Death saves',verdict(t),
    marks('successes','Successes','Death save success','✓')+marks('failures','Failures','Death save failure','✕'))
}

export const exhaustionText=(n:number)=>!n?'None':n>=6?'Level 6 · the character dies':
  'Level '+n+' · D20 Tests −'+n*2+', Speed −'+n*5+' ft.'

function slots({trackers:t,limits:max}:Sheet){
  const levels=max.slots.map((n,i)=>n?pips('slot:'+i,'Level '+(i+1)+' slots',t.slots[i],n):'').join('')
  return levels+(max.pact?pips('pact','Pact Magic · level '+max.pactLevel,t.pact,max.pact):'')
}

function dice({trackers:t,limits:max}:Sheet){
  return Object.entries(max.dice).map(([die,n])=>{
    const left=Math.max(0,n-(t.dice[die]||0))
    return row('Hit Dice '+die,left+' of '+n+' left',
      named('die:'+die+':1','−1','Spend one '+die)+named('die:'+die+':-1','+1','Bring back one '+die))
  }).join('')
}

const resets:Record<T.Reset,string>={none:'no reset',short:'resets on a Short or Long Rest',long:'resets on a Long Rest'}
// Few uses are easier to tap than to count down.
function resource(c:T.Counter){
  const max=c.max??0,back=c.regain?'one back on a Short Rest, all on a Long Rest':resets[c.reset]
  if(max>6)return row(c.name,c.current+' / '+max+' · '+back,[-5,-1,1,5].map(n=>
    named('count:'+c.id+':'+n,(n<0?'−':'+')+Math.abs(n),c.name+(n<0?' down ':' up ')+Math.abs(n))).join('')+act('edit:'+c.id,'Set','quiet'))
  return row(c.name,c.current+' of '+max+' left · '+back,Array.from({length:max},(_,i)=>
    named('use:'+c.id+':'+i,i<c.current?'◆':'◇',c.name+' '+(i+1)+(i<c.current?', available':', spent'))).join(''))
}
function counter(c:T.Counter){
  if(T.isResource(c))return resource(c)
  const state=c.text!==undefined?c.text:c.current+(c.max===null?'':' / '+c.max)+' · '+resets[c.reset]
  const steps=c.text!==undefined?'':
    named('count:'+c.id+':-1','−1',c.name+' down')+named('count:'+c.id+':1','+1',c.name+' up')
  return row(c.name,state,steps+act('edit:'+c.id,'Set','quiet'))
}

const resetChoices=(chosen:T.Reset='none')=>Object.entries({none:'Never',short:'Short or Long Rest',long:'Long Rest'})
  .map(([v,label])=>`<option value="${v}" ${v===chosen?'selected':''}>${label}</option>`).join('')

export function counterForm(c?:T.Counter){
  const value=c?.text??c?.current??''
  if(c&&T.isResource(c))return `<details class="counter-form" open><summary>Change ${e(c.name)}</summary>
    <div class="form-grid"><label>Now<input id="counter-now" value="${e(value)}" inputmode="numeric"></label></div>
    <p>The maximum of ${e(c.max)} follows the level. To use another one, add a counter with the same name.</p>
    <div class="actions">${act('keep:'+c.id,'Save')}</div></details>`
  return `<details class="counter-form" ${c?'open':''}><summary>${c?'Change '+e(c.name):'Add a counter'}</summary>
    <div class="form-grid"><label>Name<input id="counter-name" maxlength="60" value="${e(c?.name??'')}"></label>
    <label>Now<input id="counter-now" value="${e(value)}" inputmode="numeric"></label>
    <label>Maximum · blank for none<input id="counter-max" type="number" min="0" inputmode="numeric" value="${e(c?.max??'')}"></label>
    <label>Resets on<select id="counter-reset">${resetChoices(c?.reset)}</select></label></div>
    <div class="actions">${act('keep:'+(c?.id??''),c?'Save counter':'Add counter')}${c?act('drop:'+c.id,'Remove counter','danger'):''}</div>
    </details>`
}

function conditions({trackers:t,conditions:names}:Sheet){
  const chips=names.map(n=>named('condition:'+n,n,n,T.hasCondition(t,n))).join('')
  return '<details><summary>Conditions · '+e(t.conditions||'none')+'</summary><div class="actions">'+chips+'</div></details>'
}

export function planRest(sheet:Sheet,state:PanelState){
  const {trackers:t,limits:max}=sheet
  return state.rest==='short'?T.shortRest(t,max,state.spend,state.healed):T.longRest(t,max,sheet.species)
}

function restPlan(sheet:Sheet,state:PanelState){
  if(!state.rest)return ''
  const plan=planRest(sheet,state),{trackers:t,limits:max}=sheet
  const spend=plan.kind==='short'?'<div class="form-grid">'+Object.entries(max.dice).map(([die,n])=>
    `<label>Spend ${e(die)} · ${Math.max(0,n-(t.dice[die]||0))} left<input data-spend="${e(die)}" type="number" min="0"`+
    ` max="${Math.max(0,n-(t.dice[die]||0))}" inputmode="numeric" value="${e(state.spend[die]||0)}"></label>`).join('')+
    `<label>Hit Points regained<input id="rest-healed" type="number" min="0" inputmode="numeric" value="${e(state.healed)}"></label></div>`+
    '<div class="actions">'+act('roll','Roll the dice · each '+plus(sheet.con)+' CON')+'</div>':''
  return `<section class="hero-note stack" aria-label="Rest"><h3>${plan.kind==='short'?'Short Rest · 1 hour':'Long Rest · 8 hours'}</h3>${spend}
    <div id="rest-changes">${restChanges(plan)}</div>
    <div class="actions">${act('apply','Apply rest','primary')}${act('cancel','Cancel')}</div></section>`
}
export const restChanges=(plan:T.Rest)=>plan.problem?'<p role="alert">'+e(plan.problem)+'</p>':
  '<p>This will change:</p><ul>'+(plan.changes.map(c=>'<li>'+e(c)+'</li>').join('')||'<li>Nothing</li>')+'</ul>'

export function trackerPanel(b:Builder,state:PanelState){
  if(!b.existing?.fields.hero){
    return '<section class="panel trackers"><h3>At the table</h3><p>Save the character to track Hit Points, slots and rests here.</p></section>'
  }
  const sheet=sheetOf(b),t=sheet.trackers
  return `<section class="panel stack trackers" aria-label="At the table"><div class="split"><h3>At the table</h3>
    <div class="actions">${act('short','Short Rest')}${act('long','Long Rest')}${state.canUndo?act('undo','Undo last change'):''}</div></div>
    ${restPlan(sheet,state)}
    <div>${hitPoints(sheet)}
    ${row('Heroic Inspiration',t.inspired?'Ready to use':'None',named('inspired',t.inspired?'★':'☆','Heroic Inspiration',t.inspired))}
    ${deathSaves(t)}${slots(sheet)}${dice(sheet)}
    ${row('Exhaustion',exhaustionText(t.exhaustion),named('exhaustion:-1','−1','Less Exhaustion')+named('exhaustion:1','+1','More Exhaustion'))}
    ${t.counters.map(counter).join('')}</div>
    ${conditions(sheet)}
    <div id="counter-form">${counterForm()}</div></section>`
}

/** One line per tracker for the printed sheet and the roster card. */
export function trackerLines(t:T.Trackers,max:T.Limits){
  const left=(spent:number,n:number)=>Math.max(0,n-spent)+'/'+n
  const slotText=max.slots.map((n,i)=>n?'L'+(i+1)+' '+left(t.slots[i],n):'').filter(Boolean).join(' · ')
  return [
    t.temp?'Temporary HP '+t.temp:'',
    slotText&&'Spell slots left · '+slotText,
    max.pact?'Pact Magic left · '+left(t.pact,max.pact)+' × level '+max.pactLevel:'',
    'Hit Dice left · '+Object.entries(max.dice).map(([die,n])=>left(t.dice[die]||0,n)+' '+die).join(' · '),
    t.inspired?'Heroic Inspiration':'',
    t.successes+t.failures?'Death saves · '+verdict(t):'',
    t.exhaustion?'Exhaustion · '+exhaustionText(t.exhaustion):'',
    t.conditions?'Conditions · '+t.conditions:'',
    ...t.counters.map(c=>c.name+' '+(c.text??c.current+(c.max===null?'':' / '+c.max)))
  ].filter(Boolean)
}

/** Changes of an earlier visit that no longer fit, with what the character says now beside them. */
export function leftovers(notes:Note[],rows:Row[]){
  if(!notes.length)return ''
  const line=(note:Note)=>{
    const row=rows.find(r=>r.id===note.id)!,hero=row.fields.hero as Hero
    const now=T.readTrackers(row,hero,note.limits),lines=(t:T.Trackers)=>
      ['Hit Points '+T.hitPoints(t,note.limits),...trackerLines(t,note.limits)].map(s=>'<li>'+e(s)+'</li>').join('')
    const key=encodeURIComponent(note.key)
    return `<div class="stack"><h4>${e(row.title)} · ${e(new Date(note.at).toLocaleString())}</h4>
      <div class="columns"><div><strong>Not saved</strong><ul>${lines(note.trackers)}</ul></div>
      <div><strong>In the vault now</strong><ul>${lines(now)}</ul></div></div>
      <div class="actions">${button('use-note:'+key,'Use the unsaved values','primary')}${button('drop-note:'+key,'Keep the vault as it is')}</div></div>`
  }
  return `<section class="hero-note stack" id="leftovers"><h3>Changes from the table that were not saved</h3>
    <p>The character was changed somewhere else since, so these are not used on their own.</p>${notes.map(line).join('')}</section>`
}
