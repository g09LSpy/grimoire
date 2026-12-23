// The one page to keep open while playing: what is planned, who is there, and a line to write in.
import {escape as e} from '../../core/journal.ts'
import type {VaultRecord as Row} from '../../sync/vault.ts'
import {icon,plateFigure} from '../../ui/components.ts'
import {sceneOf} from '../campaign/ui.ts'
import {dossier} from '../campaign/engine.ts'
import {encounter,eve,face,link,linked,lostView,nobody,part,partyOf,plain,steps,tableOptions,tick,type Scene} from './parts.ts'
import {absentOf,eventsOf,field,inPlay,lastSession,planned,secretsOf} from './plan.ts'

const go=(label:string,view:string,s:Scene,cls='')=>`<button type="button" class="${cls}" data-action="session" data-id="${e(s.row.id)}${view}">${label}</button>`
export const bar=(s:Scene)=>{
  const on=inPlay(s.row)
  return `<div class="eve-bar" tabindex="-1"><div class="grow"><p class="eyebrow">${on?'Tonight':'Next session'}${field(s.row,'Date')?' · '+e(field(s.row,'Date')):''}</p><h2>${link(s.row)}</h2></div>
    <div class="actions">${go(icon('edit')+(on?'Plan':'Prepare'),'',s)}${on?go('End the session','|recap',s,'primary'):eve('begin',icon('flame')+'Begin the session','','primary')}</div></div>`
}
const adds=(kind:string,label:string)=>`<button type="button" class="quiet" data-action="new" data-id="${kind}">${icon('plus')}${label}</button>`
function scenes(s:Scene){
  const rows=planned(s.row,s.rows,'scenes')
  if(!rows.length)return nobody('No scenes are planned. Add some under Prepare, or play it by ear.')
  return `<ol class="scenes">${rows.map(r=>{
    const place=plain(String(r.fields.Location||r.fields.Place||''),60),art=sceneOf(r,[r.title,place,...r.tags].join(' '))
    return `<li class="scene"${r.fields.done?' data-done':''}>${plateFigure(art,'framed',false)}<h3>${link(r)}</h3>${place?`<p class="place">${e(place)}</p>`:''}${r.body?`<p>${e(plain(r.body,220))}</p>`:''}${tick('scene',r.id,'Played',!!r.fields.done)}</li>`}).join('')}</ol>`
}
function party(s:Scene){
  const away=new Set(absentOf(s.row)),rows=partyOf(s)
  if(!rows.length)return nobody('Add the party under Characters, and their hit points stand here.')
  return `<ul class="company">${rows.map(r=>{
    const h=s.heroes?.get(r.id),gone=away.has(r.id)
    const facts=h&&!gone?`<span class="hp" data-state="${h.hp<=0?'down':h.hp*2<=h.max?'bloodied':''}"><b>${h.hp}</b>/${h.max} HP</span>${h.ac===undefined?'':`<span>AC ${h.ac}</span>`}${h.passive===undefined?'':`<span><abbr title="Passive Perception">PP</abbr> ${h.passive}</span>`}`:gone?'<span>Not here tonight</span>':''
    return `<li${gone?' data-away':''}>${face(r)}<div>${link(r)}<p class="numbers">${facts}</p></div><label class="here"><input type="checkbox" data-tick="here" data-key="${e(r.id)}"${gone?'':' checked'}><span class="sr">${e(r.title)} is here tonight</span></label></li>`}).join('')}</ul>`
}
const people=(rows:Row[])=>rows.length?`<ul class="company">${rows.map(r=>`<li>${face(r)}<div>${link(r)}<p class="numbers">${e(plain([dossier(r).Personality||dossier(r).Type,r.body].filter(Boolean).join('. '),110))}</p></div></li>`).join('')}</ul>`:''
function threads(s:Scene){
  const pulled=planned(s.row,s.rows,'threads'),ids=new Set(pulled.map(r=>r.id))
  const closed=['Resolved','Completed','Failed'],open=(r:Row)=>!r.fields.done&&!closed.includes(dossier(r).Status)&&!closed.includes(String(r.fields.Status??''))
  const rest=s.rows.filter(r=>['Quests','Threads'].includes(r.kind)&&!ids.has(r.id)&&open(r)).sort((a,b)=>b.updatedAt.localeCompare(a.updatedAt))
  const rows=[...pulled,...rest].slice(0,8)
  return rows.length?`<ul class="lines">${rows.map(r=>`<li>${link(r)}${ids.has(r.id)?' <span class="badge">Tonight</span>':''}</li>`).join('')}</ul>${pulled.length+rest.length>8?'<button type="button" class="quiet" data-action="go" data-id="Story">All of them</button>':''}`:nobody('Nothing is left hanging.')
}
function log(s:Scene){
  const list=eventsOf(s.row)
  return `<form class="jot" data-form="jot"><label><span class="sr">What happened</span><textarea name="text" rows="2" maxlength="4000" placeholder="What just happened? Enter saves it."></textarea></label><button class="primary">Note it down</button></form>
    ${list.length?`<ol class="log" reversed>${list.slice(-12).reverse().map(x=>`<li>${x.at?`<time>${e(x.at)}</time>`:''}<span>${linked(x.text)}</span></li>`).join('')}</ol>${list.length>12?`<p><small>${list.length-12} earlier. ${go('Read them all','|recap',s,'quiet')}</small></p>`:''}`:''}
    <p class="keys"><small><kbd>J</kbd> opens this on any page.</small></p>`
}
const dice=(s:Scene)=>`<div class="line"><label class="grow"><span class="sr">Random table</span><select data-pick="table">${tableOptions(s.tables,s.table)}</select></label>${eve('roll',icon('dice')+'Roll')}</div>
    <div class="rolled" aria-live="polite">${s.rolled?`<p>${e(s.rolled.text)}</p>${steps(s.rolled)}<div class="actions">${eve('note-roll','Note it down')}</div>`:''}</div>`
function lastTime(s:Scene){
  const last=lastSession(s.rows,s.row)
  return last?`<details data-fold="last"><summary>Last time: ${e(last.title)}</summary><p class="recap">${e(plain(last.body||field(last,'Events')||'No recap was written.',700))}</p>${link(last)}</details>`:''
}

export function tonightView(s:Scene){
  const start=field(s.row,'Strong start').trim(),told=secretsOf(s.row),names=s.tokens('Secrets and clues'),fights=planned(s.row,s.rows,'fights'),known=[...planned(s.row,s.rows,'people'),...planned(s.row,s.rows,'places')],on=inPlay(s.row)
  const begun=eventsOf(s.row).length>0||planned(s.row,s.rows,'scenes').some(r=>r.fields.done)
  return `${bar(s)}${lostView(s)}<div class="spread"><div class="parts">
    ${start?`<details class="opening" data-fold="start"${begun?'':' open'}><summary>Strong start</summary><p>${linked(start)}</p></details>`:''}
    ${part('scenes','Scenes','',scenes(s))}
    ${fights.length?part('fights','Encounters','',`<ol class="clashes">${fights.map(r=>encounter(s,r)).join('')}</ol>`):''}
    ${part('party','The party','',party(s),adds('Characters','Add character'))}
    ${part('people','People and places','',known.length?people(known):nobody('Nobody is planned for tonight.'),`<button type="button" class="quiet" data-action="reference" data-id="NPCs|meet">${icon('dice')}Meet somebody</button>`)}
    </div><aside>
    ${on?part('log','What happens','',log(s)):''}
    ${part('secrets','Secrets and clues',told.length?told.filter(x=>x.told).length+' of '+told.length+' told':'',told.length?`<div class="secrets-told">${told.map((x,i)=>tick('told',names[i],x.text,x.told,linked(x.text))).join('')}</div>`:nobody('None written down for tonight.'))}
    ${part('dice','Roll on a table','',dice(s))}
    ${part('threads','Open threads','',threads(s),adds('Quests','Add quest'))}
    ${lastTime(s)}
    </aside></div>`
}
