// Before and after a fight: the list of encounters, making ready, and what came of it.
import {escape as e} from '../../core/journal.ts'
import type {VaultRecord as Row} from '../../sync/vault.ts'
import {emptyFor} from '../../ui/art.ts'
import {emptyState,icon} from '../../ui/components.ts'
import {foes as foesOf,budget} from '../campaign/engine.ts'
import {secondLook,secondLookText} from '../campaign/difficulty.ts'
import {fightState} from '../campaign/encounter.ts'
import type {Item} from '../library/data.ts'
import {combatant,everyone,hasLair,idOf,standing,summary,type Cast,type Fight,type State} from './model.ts'
import type {Faces} from './faces.ts'
import {iconButton,number,options,war} from './words.ts'

// ---- All fights
const fightIn=(r:Row)=>r.fields.fight&&typeof r.fields.fight==='object'?r.fields.fight as Fight:undefined
export const running=(r:Row)=>!r.fields.done&&!!fightIn(r)?.turn
function encounter(r:Row,faces:Faces){
  const foes=foesOf(r),f=fightIn(r),units=Array.isArray(f?.units)?f!.units.filter(u=>u&&typeof u==='object'):[],count=foes.reduce((n,x)=>n+(Number(x.count)||0),0)
  const state=f?fightState({...f,units,round:Number(f.round)||1}):'Not begun',item=foes[0]&&faces.item(foes[0].id)
  return `<li class="encounter" data-running="${running(r)}"><button type="button" data-war="open-fight" data-key="${e(r.id)}">${item?faces.creature(item):`<span class="face"><span class="sigil">${icon('combat')}</span></span>`}
    <span class="words"><strong>${e(r.title)}</strong><small>${e(foes.map(x=>(x.count>1?x.count+' × ':'')+x.name).join(', ')||'No foes yet')}</small>
    <em>${e(running(r)?'Running. '+state:count&&state==='Not begun'?'Ready':state)}</em></span></button></li>`
}
export function fightsView(rows:Row[],faces:Faces,mayStart:boolean){
  const prep=rows.filter(r=>r.kind==='Prep'&&(foesOf(r).length||fightIn(r))).sort((a,b)=>Number(running(b))-Number(running(a))||b.updatedAt.localeCompare(a.updatedAt))
  const open=prep.filter(r=>!r.fields.done&&!fightIn(r)?.ended),over=prep.filter(r=>!open.includes(r))
  const make=mayStart?`<form class="line new-fight" data-form="new"><label class="sr" for="war-new">Name of the fight</label><input id="war-new" name="title" maxlength="160" placeholder="Ambush at the ford" autocomplete="off"><button class="primary">New fight</button></form>`:
    '<p>Make a campaign first. A fight belongs to one.</p>'
  if(!prep.length)return `<div class="war-scroll">${emptyState({title:'No fight yet',plate:emptyFor('combat'),
    text:'Start one here, or press Fight on any creature in Monsters. Your characters join by themselves.'})}<div class="narrow">${make}</div></div>`
  return `<div class="war-scroll">${make}${open.length?`<ul class="encounters">${open.map(r=>encounter(r,faces)).join('')}</ul>`:''}
    ${over.length?`<details data-fold="over"><summary>Fought (${over.length})</summary><ul class="encounters">${over.map(r=>encounter(r,faces)).join('')}</ul></details>`:''}</div>`
}

// ---- Making ready
const toughness:[string,string][]=[['','Hit points'],['weak','Lowest'],['average','Average'],['strong','Highest'],['roll','Roll for each']]
/** What the foes are worth against those who are here. */
export function difficulty(s:State,cast:Cast){
  const xp=s.foes.reduce((n,f)=>n+(s.fight.lair&&cast.stats(f).xpLair||f.xp)*f.count,0)
  const heroes=s.fight.units.filter(u=>u.is==='hero').map(u=>({name:u.name,level:cast.heroes.get(idOf(u.key))?.level}))
  const unknown=heroes.filter(h=>!h.level).map(h=>h.name),party=heroes.filter(h=>h.level).map(h=>h.level).join(', ')||(heroes.length||!cast.heroes.size?s.fight.party:'')
  try{
    const steps=budget(party),names=['Low','Moderate','High'],at=steps.findIndex(n=>xp<=n)
    return {levels:party,xp,label:!xp?'':names[at]??'Above high',steps,unknown}
  }catch{return {levels:party,xp,label:'',steps:undefined,unknown}}
}
function difficultyView(s:State,cast:Cast){
  const {xp,label,steps,unknown,levels}=difficulty(s,cast),second=secondLook(s.foes,levels),full=(n:number)=>n.toLocaleString('en-GB')
  return `<section class="panel difficulty"><h3>Difficulty</h3><p><b class="figure">${full(xp)}</b> XP${label?` · <strong>${label}</strong>`:''}</p>
    ${steps?`<p><small>For this party: low ${full(steps[0])}, moderate ${full(steps[1])}, high ${full(steps[2])}</small></p>`:''}
    ${second?`<p class="second"${second.deadly?' data-deadly':''}><small>${e(secondLookText(s.foes,levels))}</small></p>`:''}
    ${unknown.length?`<p><small>Not counted, because no level is known: ${e(unknown.join(', '))}.</small></p>`:''}</section>`
}
export type Finder={query:string,hits:Item[],more:number}
export const hitsView=({query,hits,more}:Finder,faces:Faces)=>!query.trim()?'':
  `<ul class="found">${hits.map(x=>`<li><button type="button" data-war="add-foe" data-key="${e(x.id)}">${faces.creature(x)}<span><strong>${e(x.title)}</strong>
    <small>${e([x.cr!==undefined&&x.cr!==''?'CR '+x.cr:'',x.custom?'Homebrew':''].filter(Boolean).join(' · '))}</small></span></button></li>`).join('')||'<li class="empty">No such creature.</li>'}</ul>${more>0?`<p><small>${more} more. Type more of the name.</small></p>`:''}`
export const finderView=()=>`<div class="line finder"><label class="sr" for="war-find">Add a creature</label><input id="war-find" name="find" autofocus type="search" placeholder="Add a creature by name" autocomplete="off" data-keep>
  <label>How many<input name="many" type="number" inputmode="numeric" min="1" max="100" value="1" data-keep></label></div><div id="war-found"></div>`
export const guestForm=()=>`<details data-fold="guest"><summary>Someone who is in neither list</summary><form class="form-grid" data-form="guest"><label>Name<input name="name" required maxlength="120"></label>
  ${number('hp','Hit Points','','min="1" required')}${number('ac','Armor Class','','min="0"')}${number('bonus','Initiative bonus')}
  <label>Side<select name="side">${options([['party','With the party'],['foe','Against the party']])}</select></label><button>Add them</button></form></details>`

export function setupView(title:string,s:State,cast:Cast,faces:Faces,undo:boolean){
  const here=new Set(s.fight.units.map(u=>u.key)),all=everyone(s,cast)
  const heroes=[...cast.heroes.values()],guests=all.filter(c=>c.unit.is==='guest'||c.unit.is==='hero'&&!c.hero)
  // Before 0.10 a fight had rounds, but nobody's turn.
  const going=s.fight.round>1||all.some(c=>c.foe&&c.max>0&&c.hp<c.max)
  const foeRow=(f:State['foes'][number],i:number)=>{
    const units=all.filter(c=>c.foe===f||c.foe?.id===f.id),item=faces.item(f.id),surprised=units.length>0&&units.every(c=>c.unit.surprised)
    return `<li>${item?faces.creature(item):'<span class="face"></span>'}<div><strong>${e(f.name)}</strong><small>${units[0]?.max===units.at(-1)?.max?units[0]?.max:'Mixed'} HP${units[0]?.ac===undefined?'':', AC '+units[0].ac}, ${e(f.xp.toLocaleString('en-GB'))} XP${going?`, ${units.filter(standing).length} still standing`:''}</small>
      <div class="line"><span class="stepper">${war('count','−',i+'|'+(f.count-1),'',`aria-label="${f.count>1?'One fewer':'Remove'}: ${e(f.name)}"`)}<b>${f.count}</b>${war('count','+',i+'|'+(f.count+1),'',`aria-label="One more: ${e(f.name)}"${f.count<100?'':' disabled'}`)}</span>
      <select data-pick="tough" data-key="${e(f.id)}" aria-label="Hit points of ${e(f.name)}">${options(toughness)}</select>
      ${units[0]&&units[0].max<1?`<label>Hit Points of each<input data-pick="hp" data-key="${e(f.id)}" type="number" inputmode="numeric" min="1" placeholder="not on its page"></label>`:''}
      <label><input type="checkbox" data-pick="surprise" data-key="${e(f.id)}"${surprised?' checked':''}> Surprised</label></div></div></li>`
  }
  const heroRow=(h:typeof heroes[number])=>{
    const c=combatant(s,cast,h.id+'#1'),on=here.has(h.id+'#1')
    return `<li><label class="present"><input type="checkbox" data-pick="hero" data-key="${e(h.id)}"${on?' checked':''}><span><strong>${e(h.name)}</strong><small>${e([c?c.hp+' of '+c.max+' HP':'',h.about].filter(Boolean).join(' · '))}</small></span></label>
      ${on?`<label>Initiative<input data-pick="initiative" data-key="${e(h.id+'#1')}" type="number" inputmode="numeric" value="${c&&(c.unit.placed||c.unit.initiative)?e(c.unit.initiative):''}" placeholder="roll"></label>`:''}</li>`
  }
  return `<div class="war-bar"><button type="button" class="quiet" data-war="fights" data-key="">${icon('back')}<span>Fights</span></button><p class="war-now"><small>Making ready</small><strong>${e(title)}</strong></p>
    <div class="war-tools">${war('undo','Undo','','',undo?'':'disabled')}${war('entry','Edit the entry')}<button type="button" class="primary next" data-war="begin" data-key="">${going?'Go on with the fight':'Begin the fight'}</button></div></div>
    <div class="war-scroll">${going?`<p class="going">This fight is in round ${s.fight.round}. Everyone keeps their Hit Points and conditions, and it goes on with the first in the order.</p>`:''}<div class="muster"><section><h3>Foes</h3>${s.foes.length?`<ul class="foes">${s.foes.map(foeRow).join('')}</ul>`:'<p class="empty">Nobody to fight yet.</p>'}${finderView()}</section>
    <section><h3>Who is here tonight</h3>${heroes.length?`<ul class="heroes">${heroes.map(heroRow).join('')}</ul>`:'<p class="empty">No characters yet. Add them in Characters, or type them in below.</p>'}
      ${guests.length?`<ul class="heroes">${guests.map(c=>`<li><span><strong>${e(c.name)}</strong><small>${c.hp} HP · ${c.party?'With the party':'Against the party'}</small></span>${iconButton('unguest','Remove '+c.name,icon('close'),c.key)}</li>`).join('')}</ul>`:''}${guestForm()}</section>
    <section>${difficultyView(s,cast)}<h3>Initiative</h3>
      <p><small>Foes of one kind share a roll. Type what your players rolled, or leave it empty.</small></p>
      <label><input type="checkbox" name="scores" data-keep> Use initiative scores for the foes instead of rolling</label>
      <label><input type="checkbox" name="party" data-keep> Roll for characters without a number too</label>
      <h3>Lair</h3><label><input type="checkbox" data-pick="lair" data-key=""${s.fight.lair?' checked':''}> The fight is in the lair of a creature</label>
      ${s.fight.lair?`<p><small>Extra legendary actions and resistances, and lair XP, are counted where the stat block has them.${hasLair(s,cast)?' The lair acts on initiative 20.':''}</small></p>
        <form data-form="lair" class="stack"><label>Your own lair actions<textarea name="lair" maxlength="4000" placeholder="The 2024 stat blocks have none. Write yours here, and the lair gets a turn on initiative 20.">${e(s.fight.lairText??'')}</textarea></label><button>Save the lair</button></form>`:''}</section></div></div>`
}

// ---- Afterwards
export function endView(title:string,s:State,cast:Cast,done:boolean,undo:boolean){
  const r=summary(s,cast),n=(x:number)=>x.toLocaleString('en-GB'),log=s.fight.log??[]
  return `<div class="war-bar"><button type="button" class="quiet" data-war="fights" data-key="">${icon('back')}<span>Fights</span></button><p class="war-now"><small>After ${r.rounds} ${r.rounds===1?'round':'rounds'}</small><strong>${e(title)}</strong></p>
    <div class="war-tools">${war('undo','Undo','','',undo?'':'disabled')}${war('resume','Go on fighting')}${war('again','Fight it again')}</div></div>
    <div class="war-scroll"><div class="aftermath"><section class="panel"><h3>The fight is over</h3><dl class="facts">
      <div><dt>Defeated</dt><dd>${e(r.defeated.map(d=>(d.count>1?d.count+' × ':'')+d.name).join(', ')||'Nobody')}</dd></div>
      <div><dt>Experience</dt><dd>${n(r.xp)} XP${r.each?', '+n(r.each)+' for each character':''}</dd></div>
      ${r.dying.length?`<div><dt>Still dying</dt><dd>${e(r.dying.join(', '))}</dd></div>`:''}${r.fallen.length?`<div><dt>Fallen</dt><dd>${e(r.fallen.join(', '))}</dd></div>`:''}</dl>
      <p><small>XP counts defeated foes only. Add your own for those who fled or gave up. Nothing is added to the character sheets.</small></p>
      ${done?'<p><strong>Written to the encounter in Prep.</strong></p>':`<div class="actions"><button type="button" class="primary" data-war="write" data-key="">Write this to the encounter</button></div>`}</section>
    ${log.length?`<section><h3>What happened</h3><ol class="chronicle">${log.map(l=>`<li><small>${l.round?'Round '+l.round:''}</small> ${e(l.text)}</li>`).join('')}</ol></section>`:''}</div></div>`
}
