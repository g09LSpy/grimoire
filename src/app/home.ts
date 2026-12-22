// The campaign dashboard.
import {escape as e,display} from '../core/journal.ts'
import type {VaultRecord as Row} from '../sync/vault.ts'
import {add,btn,list,panel,prose} from './markup.ts'
import {state,all,campaign,fresh} from './state.ts'

const text=(v:unknown,alt:string)=>e(v||alt)

function switcher(){
  const campaigns=state.full.records.filter(r=>r.kind==='Campaign')
  const choices=campaigns.map((r,i)=>`<option value="${e(r.id)}" ${state.active===r.id?'selected':''}>${i+1} · ${e(r.title)}</option>`)
  return `<div class="actions"><select id="campaign-switch" aria-label="Active campaign">${choices.join('')}</select>`+
    `${btn('start','New campaign')}</div>`
}

function hero(c:Row|undefined){
  const f=c?.fields||{}
  const summary=c
    ?text(f.Arc,'Set the current arc')+' · '+text(f.Location,'Choose a location')
    :'Bring your journal, session notes and maps to the table. Your work stays on this device.'
  const main=btn(c?'edit':'start',c?'Campaign details':'Start a campaign',c?.id,'primary')
  return `<section class="hero"><span class="eyebrow">${c?'Current campaign':'The campaign journal'}</span>
    <h2>${text(c?.title,'Open your grimoire')}</h2>
    <p>${summary}</p>
    <div class="actions">${main}${btn('import','Import notes or journal')}</div></section>`
}

function lastSession(){
  const last=fresh(all('Sessions'))[0]
  const body=last
    ?`<h4>${e(last.title)}</h4>${prose(last.body.slice(0,550)||display(last.fields['Actual decisions']||'No recap yet.'))}`+
      `<div class="actions">${btn('open','Read session',last.id)}${add('Sessions','New session')}</div>`
    :'<p class="empty">Record the last decision your party made.</p>'+add('Sessions','Write a recap')
  return panel('Last session',body,'sessions')
}

type Block={name:string, kind:string, rows:Row[], empty:string, label:string, symbol:string}

// A short list with an add button, and a way to the rest when there are more than five.
function block({name,kind,rows,empty,label,symbol}:Block){
  const more=rows.length>5?btn('go','View all',kind==='Quests'?'Story':kind):''
  return panel(name,list(rows.slice(0,5),empty)+`<div class="actions">${add(kind,label)}${more}</div>`,symbol)
}

function task(r:Row){
  const check=`<input aria-label="Done · ${e(r.title)}" type="checkbox" data-task="${e(r.id)}" ${r.fields.done?'checked':''}>`
  return `<div class="row">${check}${btn('open',e(r.title),r.id,'quiet')}</div>`
}

function nextSession(){
  const tasks=all('Prep').slice().sort((a,b)=>Number(!!a.fields.done)-Number(!!b.fields.done))
  const body=tasks.slice(0,7).map(task).join('')||'<p class="empty">Plan a scene, clue or encounter.</p>'
  const actions=`<div class="actions">${add('Prep','Add task')}${tasks.length>7?btn('go','All tasks','Prep'):''}</div>`
  return panel('Next session',body,'prep').replace('</section>',actions+'</section>')
}

export function home(){
  const c=campaign(),f=c?.fields||{}
  const quests=block({
    name:'Open quests', kind:'Quests', rows:all('Quests').filter(r=>!r.fields.done),
    empty:'Keep track of unfinished business.', label:'Add quest', symbol:'story'
  })
  const party=block({
    name:'Party', kind:'Characters', rows:all('Characters'),
    empty:'Keep the party’s sheets close at hand.', label:'Add character', symbol:'characters'
  })
  const whereabouts=`<p>${text(f.Location,'The party has yet to set out.')}</p>${btn('go','Open maps','Maps')}`
  const location=panel('Party location',whereabouts,'maps')
  const captures=add('NPCs','NPC')+add('Places','Place')+add('Notes','Note')
  const capture=panel('Quick capture',`<div class="actions space">${captures}</div>`,'notes')
  return `${c?switcher():''}${hero(c)}
    <div class="columns"><div>
    ${lastSession()}
    ${quests}
    ${location}
    </div><div>
    ${nextSession()}
    ${party}
    ${capture}
    </div></div>`
}
