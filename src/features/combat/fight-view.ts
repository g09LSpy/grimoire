// The running fight: who is next on the left, the chosen fighter in the middle, their page on the right.
import {escape as e} from '../../core/journal.ts'

import {abilityKeys,abilityNames} from '../../homebrew/schema.ts'
import {icon} from '../../ui/components.ts'
import {tray,trayView} from '../library/stat-rolls.ts'
import {combatant,everyone,hasLair,idOf,lairKey,legendaryUses,order,placed,resistUses,standing,unitOf,
  type Cast,type Combatant,type State,type Timer} from './model.ts'
import {stagePage,type Faces} from './faces.ts'
import {lairActions,limitedOf,promptsOf,type Prompt} from './prompts.ts'
import {bonusRoll,iconButton,number,options,pips,war} from './words.ts'

export type Scene={title:string,state:State,cast:Cast,faces:Faces,chosen:string,conditions:string[],undo:boolean,redo:boolean}

const words:Record<Combatant['state'],string>={up:'',bloodied:'Bloodied',dying:'Dying',stable:'Stable',dead:'Dead',gone:'Left the fight'}
const stateOf=(c:Combatant)=>c.party?words[c.state]:c.state==='dead'?'Defeated':c.state==='dying'?'At 0, not dead yet':words[c.state]
const share=(c:Combatant)=>Math.max(0,Math.min(100,Math.round(c.hp/Math.max(1,c.max)*100)))
const bar=(c:Combatant)=>`<span class="life" data-state="${c.state}"><i style="width:${share(c)}%"></i></span>`
const turnName=(s:State,cast:Cast)=>s.fight.turn===lairKey?'The lair':combatant(s,cast,s.fight.turn??'')?.name??''

// ---- The bar above
export function barView({title,state:s,cast,undo,redo}:Scene){
  return `<div class="war-bar"><button type="button" class="quiet" data-war="fights" data-key="">${icon('back')}<span>Fights</span></button>
    <p class="war-now"><small>${e(title)} · round ${s.fight.round}</small><strong role="status">${e(turnName(s,cast))}</strong></p>
    <div class="war-tools">${iconButton('undo','Undo (U)',curve(false),'',undo?'':'disabled')}${iconButton('redo','Redo',curve(true),'',redo?'':'disabled')}
    ${war('area','Damage many')}${war('add','Add')}
    <button type="button" data-war="lair" data-key="" aria-pressed="${!!s.fight.lair}">In lair</button>${war('end','End fight')}
    <button type="button" class="primary next" data-war="next" data-key="" title="Next turn (N)">Next turn</button></div></div>`
}
const curve=(flip:boolean)=>`<svg class="icon" viewBox="0 0 24 24" aria-hidden="true"${flip?' style="transform:scaleX(-1)"':''}><path fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" d="M8 5 4 9l4 4M4 9h10a6 6 0 0 1 0 12h-3"/></svg>`

// ---- The order
// Surprise only counts for the initiative roll, so it is shown in the first round alone.
const chips=(c:Combatant,first:boolean)=>[...c.conditions,...(c.exhaustion?['Exhaustion '+c.exhaustion]:[]),...(c.unit.concentration?['Concentrating']:[]),
  ...(first&&c.unit.surprised?['Surprised']:[])]
function fighterRow(s:Scene,c:Combatant){
  const marks=[stateOf(c),...chips(c,s.state.fight.round===1)].filter(Boolean),now=s.state.fight.turn===c.key
  return `<li${now?' class="now-acting"':''}><button type="button" class="fighter" data-war="pick" data-key="${e(c.key)}" data-side="${c.party?'party':'foe'}" data-state="${c.state}"${c.key===s.chosen?' aria-current="true"':''}>
    <span class="count">${placed(c.unit)?e(c.unit.initiative):'–'}</span>${s.faces.of(c)}
    <span class="who"><span class="name">${e(c.name)}</span><span class="about">${now?'<b>Now</b>':''}${marks.map(m=>`<span>${e(m)}</span>`).join('')}</span></span>
    <span class="ac" title="Armor Class">${c.ac===undefined?'':icon('shield')+'<span class="sr">AC </span>'+e(c.ac)}</span>
    <span class="hp"><b>${e(c.hp)}</b><small>/${e(c.max)}${c.temp?' +'+e(c.temp):''}</small></span>${bar(c)}</button></li>`
}
const lairRow=(s:Scene)=>`<li${s.state.fight.turn===lairKey?' class="now-acting"':''}><button type="button" class="fighter lair" data-war="pick" data-key="${lairKey}"${s.chosen===lairKey?' aria-current="true"':''}>
  <span class="count">20</span><span class="face"><span class="sigil">${icon('flame')}</span></span><span class="who"><span class="name">The lair</span><span class="about">Lair actions</span></span></button></li>`
export function orderView(s:Scene){
  const all=order(s.state,s.cast).map(k=>k===lairKey?undefined:combatant(s.state,s.cast,k)!)
  const out=(c?:Combatant)=>!!c&&(c.state==='dead'||c.state==='gone')
  const fallen=all.filter(out) as Combatant[],log=s.state.fight.log??[]
  return `<ol class="order">${all.filter(c=>!out(c)||c!.key===s.state.fight.turn).map(c=>c?fighterRow(s,c):lairRow(s)).join('')}</ol>
    ${fallen.length?`<details class="fallen" data-fold="fallen"><summary>Out of the fight (${fallen.length})</summary><ol class="order">${fallen.map(c=>fighterRow(s,c)).join('')}</ol></details>`:''}
    ${log.length?`<details class="war-log" data-fold="log"><summary>What happened</summary><ol>${log.slice(-60).reverse().map(l=>
      `<li><small>${l.round?'Round '+l.round:''}</small> ${e(l.text)}</li>`).join('')}</ol></details>`:''}`
}

// ---- What to remember this turn
function promptRow(p:Prompt){
  const {c}=p,k=c.key,who=`<strong>${e(c.name)}</strong>`
  switch(p.kind){
    case 'check':return `<li>${who}<span>Constitution save to keep ${e(c.unit.concentration)}, DC ${p.dc}${p.more?` (${p.more} more after this)`:''}</span>
      <span class="actions">${war('check-roll','Roll',k)}${war('check-kept','Kept',k)}${war('check-lost','Lost',k)}</span></li>`
    case 'death':return `<li>${who}<span>Death saving throw</span><span class="actions">${war('death-roll','Roll',k)}${war('pick','Enter it',k)}</span></li>`
    case 'lasts':return `<li>${who}<span>Starts its turn at 0 Hit Points. It dies only if it does not regenerate. ${e(p.text.replace(/[_*]/g,''))}</span><span class="actions">${war('regain','Regain '+p.amount,k+'|'+p.amount)}${war('perish','It dies',k)}</span></li>`
    case 'recharge':return `<li>${who}<span>${e(p.name)} recharges on ${p.from}${p.from<6?' to 6':''}</span><span class="actions">${war('recharge','Roll',k+'|'+p.name)}${war('ready','Ready',k+'|'+p.name)}</span></li>`
    case 'regeneration':return `<li>${who}<span>${e(p.text.replace(/[_*]/g,''))}</span><span class="actions">${war('regain','Regain '+p.amount,k+'|'+p.amount)}${war('no-regain','Not this turn',k)}</span></li>`
    case 'turnly':return `<li>${who}<span><b>${e(p.name)}</b> (${p.at} of turn). ${e(p.text.replace(/[_*]/g,''))}</span></li>`
    case 'save':return `<li>${who}<span>End of turn: a save ends ${e(p.name)}</span><span class="actions">${war('cure','It ends',k+'|'+p.name)}${war('save-again','It goes on',k+'|'+p.name)}</span></li>`
    case 'legendary':return `<li>${who}<span>${p.left} legendary ${p.left===1?'action':'actions'} left, after this turn</span><span class="actions">${war('pick','Show',k)}</span></li>`
  }
}
export function promptsView({state,cast}:Scene){
  const list=promptsOf(state,cast)
  return list.length?`<section class="prompts" aria-label="This turn"><h3>This turn</h3><ul>${list.map(promptRow).join('')}</ul></section>`:''
}

// ---- The chosen fighter
const timerText=(t:Timer,s:Scene)=>t.when==='save'?'save ends':
  t.when==='end'&&t.who===s.state.fight.turn&&t.round<=s.state.fight.round?'until the end of this turn':
  (t.round<=s.state.fight.round?'until ':'round '+t.round+', ')+t.when+' of '+(t.who===lairKey?'the lair':combatant(s.state,s.cast,t.who)?.name??'a')+' turn'
function conditionsView(s:Scene,c:Combatant){
  const k=c.key,timers=c.unit.timers??[]
  const turns:[string,string][]=everyone(s.state,s.cast).filter(x=>x.state!=='dead'&&x.state!=='gone').map(x=>[x.key,x.name])
  const has=c.conditions.map(name=>{
    const t=timers.find(x=>x.name.toLowerCase()===name.toLowerCase())
    return `<li><button type="button" class="chip" data-war="condition-text" data-key="${e(name)}">${e(name)}${t?`<small>${e(timerText(t,s))}</small>`:''}</button>${iconButton('cure','End '+name,icon('close'),k+'|'+name)}</li>`
  }).join('')
  return `<section><h3>Conditions</h3>${has?`<ul class="chips">${has}</ul>`:''}
    <form class="line" data-form="condition"><label class="sr" for="war-condition">Condition</label><select id="war-condition" name="condition"><option value="">Add a condition</option>${options(s.conditions.filter(n=>!/^exhaustion$/i.test(n)&&!c.conditions.some(x=>x.toLowerCase()===n.toLowerCase())).map(n=>[n,n]))}<option value="*">Something else…</option></select>
    <input name="own" aria-label="Your own words" maxlength="60" placeholder="Marked, on fire…" hidden>
    <select name="until" aria-label="How long">${options([['','Until I end it'],['save','Save ends'],['now','Until the end of this turn'],['start','Until the start of the next turn of'],['end','Until the end of the next turn of'],['minute','1 minute, from the turn of']])}</select>
    <select name="who" aria-label="Whose turn" hidden>${options(turns,s.state.fight.turn)}</select><button>Add</button></form>
    <p class="line steps"><span>Exhaustion <b>${c.exhaustion}</b></span>${war('exhaust','−',k+'|'+(c.exhaustion-1),'',`aria-label="Less Exhaustion"${c.exhaustion?'':' disabled'}`)}${war('exhaust','+',k+'|'+(c.exhaustion+1),'',`aria-label="More Exhaustion"${c.exhaustion<6?'':' disabled'}`)}</p></section>`
}
function concentrationView(c:Combatant){
  const on=c.unit.concentration
  return `<section><h3>Concentration</h3>${on?`<p class="line"><button type="button" class="chip" data-war="spell-text" data-key="${e(on)}">${e(on)}</button>${war('drop','Stop',c.key)}</p>`:
    `<form class="line" data-form="concentrate"><label class="sr" for="war-spell">Spell</label><input id="war-spell" name="spell" list="war-spells" placeholder="Spell or effect" autocomplete="off"><button>Concentrate</button></form>`}</section>`
}
function powersView(s:Scene,c:Combatant){
  const lair=s.state.fight.lair,k=c.key,rows:string[]=[],legendary=legendaryUses(c,lair),resist=resistUses(c,lair)
  if(legendary){
    const spent=c.unit.legendary??0,list=c.stats!.powers.filter(p=>p.section==='legendaryActions')
    rows.push(`<li><span>Legendary actions</span>${pips('legendary',k,'Legendary action',legendary,spent)}</li>`)
    if(list.length)rows.push(`<li class="wide">${list.map(p=>war('legendary-use',p.name,k+'|'+p.name,'',spent>=legendary||c.unit.once?.includes(p.name)?'disabled':'')).join('')}</li>`)
  }
  if(resist)rows.push(`<li><span>Legendary Resistance</span>${pips('resist',k,'Legendary Resistance',resist,c.unit.resisted??0)}</li>`)
  for(const p of limitedOf(c.stats,lair)){
    const used=Math.min(p.count,c.unit.used?.[p.name]??0)
    rows.push(`<li><span>${e(p.name)}${p.recharge?` <small>recharge ${p.recharge}${p.recharge<6?'–6':''}</small>`:p.rest?' <small>after a rest</small>':''}</span>${pips('used',k+'|'+p.name,p.name,p.count,used)}</li>`)
  }
  rows.push(`<li><span>Reaction</span><button type="button" data-war="react" data-key="${e(k)}" aria-pressed="${!!c.unit.reacted}">${c.unit.reacted?'Used':'Ready'}</button></li>`)
  return `<section><h3>Actions with limits</h3><ul class="limited">${rows.join('')}</ul></section>`
}
const deathView=(c:Combatant)=>!c.saves||c.hp>0?'':`<section class="death"><h3>Death saves</h3><p class="line"><span>Saved</span>${pips('saves',c.key+'|good','Success',3,c.successes)}
  <span>Failed</span>${pips('saves',c.key+'|bad','Failure',3,c.failures)}</p>${c.state==='dying'?`<div class="actions">${war('death-roll','Roll for them',c.key)}${war('death-20','Natural 20',c.key)}${war('death-1','Natural 1',c.key)}${war('stable','Stabilise',c.key)}</div>`:''}</section>`
const soft=(c:Combatant)=>([['Vulnerable to',c.stats?.vulnerabilities],['Resists',c.stats?.resistances],['Immune to',c.stats?.immunities]] as const)
  .filter(x=>x[1]).map(([k,v])=>`${k} ${v}`).join('. ')
export function panelView(s:Scene){
  if(s.chosen===lairKey)return lairView(s)
  const c=combatant(s.state,s.cast,s.chosen)
  if(!c)return '<p class="empty">Choose someone from the list.</p>'
  const k=c.key,sheet=!!c.hero?.limits,home=c.hero||c.foe
  return `<header class="portrait-head" data-side="${c.party?'party':'foe'}">${s.faces.of(c)}<div><h2>${e(c.name)}</h2>
      <p>${e([stateOf(c),c.hero?.about??(c.unit.is==='guest'?c.party?'Ally':'Foe':c.stats?.cr?'CR '+c.stats.cr:'')].filter(Boolean).join(' · '))}</p></div></header>
    <div class="vital"><p class="hp" data-state="${c.state}"><b>${e(c.hp)}</b> / ${e(c.max)}${c.temp?` <span>+${e(c.temp)} temporary</span>`:''}</p>${bar(c)}
    <p class="about">AC ${e(c.ac??'?')} · Initiative ${placed(c.unit)?e(c.unit.initiative):'not rolled'}${c.stats?.speed?' · Speed '+e(c.stats.speed):''}</p></div>
    <form class="hit" data-form="hit"><label>Points<input name="points" inputmode="text" autocomplete="off" placeholder="12 or 8d6" data-keep></label>
      <div class="hit-buttons"><button name="do" value="hurt" class="primary">Damage</button><button name="do" value="half" title="Half, rounded down">Half</button><button name="do" value="double">Double</button>
      <button name="do" value="heal">Heal</button><button name="do" value="temp">Temporary</button></div>
      ${c.saves&&c.hp<=0?'<label><input type="checkbox" name="critical"> Critical hit, or a hit from within 5 feet</label>':''}
      ${soft(c)?`<p class="soft">${e(soft(c))}</p>`:''}</form>
    ${deathView(c)}${conditionsView(s,c)}${concentrationView(c)}${powersView(s,c)}
    <details class="war-edit" data-fold="edit"><summary>Change this fighter</summary><form class="form-grid" data-form="edit">
      ${c.hero?'':`<label>Name<input name="name" value="${e(c.name)}" maxlength="120"></label>`}
      ${number('initiative','Initiative',placed(c.unit)?c.unit.initiative:'','min="-99" max="99"')}${number('hp','Hit Points now',c.hp,'min="0"')}
      ${sheet?'':number('max','Hit Point maximum',c.max,'min="1"')}${number('ac','Armor Class',c.ac,'min="0"')}
      <label class="hero-wide">Note<input name="note" value="${e(c.unit.note??'')}" maxlength="300"></label><button>Save the changes</button></form>
      ${sheet?'<p><small>The maximum comes from the character sheet.</small></p>':c.foe?'<p><small>Only this fighter changes. The library stays as it is.</small></p>':''}
      <div class="actions">${war('up','Earlier in the order',k)}${war('down','Later in the order',k)}
      ${c.unit.gone?war('return','Back into the fight',k):war('leave','Leaves the fight',k)}${home&&c.hero?war('open','Open the entry',idOf(k)):''}</div></details>
    ${c.unit.note?`<p class="note">${e(c.unit.note)}</p>`:''}`
}
function lairView({state:s,cast}:Scene){
  const own=lairActions(s,cast)
  return `<header class="portrait-head"><span class="face"><span class="sigil">${icon('flame')}</span></span><div><h2>The lair</h2><p>Acts on initiative 20, after everyone else with a 20</p></div></header>
    ${own.map(p=>`<p><b class="run">${e(p.name)}</b> <small>${e(p.of)}</small><br>${e(p.text.replace(/[_*]/g,''))}</p>`).join('')}
    <form data-form="lair" class="stack"><label>Your own lair actions<textarea name="lair" maxlength="4000" placeholder="Stalactites fall: DC 15 Dexterity, 10 (3d6) Bludgeoning damage.">${e(s.fight.lairText??'')}</textarea></label><button>Save the lair</button></form>`
}

// ---- The page beside
function heroPage(c:Combatant){
  const h=c.hero,saves=h?.saves
  const facts=[['Passive Perception',h?.passive],['Spell save DC',h?.dc],['Level',h?.level]].filter(x=>x[1]!==undefined)
  return `<article class="creature"><header><h2>${e(c.name)}</h2><p class="kind">${e(h?.about??(c.unit.is==='guest'?'Joined for this fight only':''))}</p></header>
    ${saves?`<table class="abilities"><thead><tr><td></td>${abilityKeys.map(a=>`<th scope="col">${e(a[0]+a.slice(1).toLowerCase())}</th>`).join('')}</tr></thead>
      <tbody><tr><th scope="row">Save</th>${abilityKeys.map(a=>`<td>${bonusRoll(abilityNames[a]+' save',saves[a]??0)}</td>`).join('')}</tr></tbody></table>`:''}
    <dl class="facts"><div><dt>Initiative</dt><dd>${bonusRoll('Initiative',c.bonus)}</dd></div>${facts.map(([k,v])=>`<div><dt>${e(k)}</dt><dd>${e(v)}</dd></div>`).join('')}</dl>
    ${h?.limits?'<p>Hit points, conditions and death saves here are the ones on the character sheet. Spell slots and counters stay on the sheet.</p>':
      h?'<p>This character has no sheet yet, so the hit points count for this fight only. Build a sheet in Characters to keep them.</p>':''}</article>`
}
export function pageView(s:Scene){
  const c=combatant(s.state,s.cast,s.chosen)
  return s.chosen===lairKey||!c?'':c.foe?stagePage(c):heroPage(c)
}
export const diceView=()=>`${trayView(tray)}<form class="free-dice" data-form="dice"><label class="sr" for="war-dice">Dice</label><input id="war-dice" name="dice" placeholder="2d6 + 3" autocomplete="off" data-keep><button>Roll</button>
  ${/damage/i.test(tray.log[0]?.label??'')?war('deal','Deal this damage',String(tray.log[0].total)):''}</form>`

export function fightView(s:Scene){
  return `${barView(s)}<div class="field"><section class="war-list" aria-label="Turn order">${orderView(s)}</section>
    <div class="war-side"><section class="war-panel" tabindex="-1" aria-label="Fighter"><button type="button" class="quiet war-back" data-war="list" data-key="">‹ Turn order</button>
      ${promptsView(s)}<div class="chosen">${panelView(s)}</div></section>
    <section class="war-page" aria-label="Stat block and dice"><div class="war-text">${pageView(s)}</div><div class="tray" id="war-tray">${diceView()}</div></section></div></div>`
}
export const chosenIn=(s:State,cast:Cast,wanted?:string)=>
  wanted&&(wanted===lairKey?hasLair(s,cast):unitOf(s,wanted))?wanted:s.fight.turn??s.fight.units[0]?.key??''

