// The company at a glance: one painted card for each character, and tables that say who is best at what.
import {escape as e} from '../../core/journal.ts'
import type {VaultRecord as Row} from '../../sync/vault.ts'
import {icon,emptyState} from '../../ui/components.ts'
import {emptyFor} from '../../ui/art.ts'
import {abilities as A,skills} from './engine.ts'
import {openChoices,words} from './choices.ts'
import type {Catalog} from './lists.ts'
import {callingOf,partyRows,memberOf,pictureFor,ranking,readyFor,restFor,type Member,type Night} from './overview.ts'
import {exhaustionText} from './tracker-panel.ts'
import {plus} from './ui.ts'

export type View='party'|'hooks'|'ledger'
export const act=(key:string,labelHtml:string,cls='',name='')=>
  `<button type="button"${cls?` class="${cls}"`:''} data-hero="${e(key)}"${name?` aria-label="${e(name)}"`:''}>${labelHtml}</button>`

export function frame(view:View|'',counts:{party:number,all:number},body:string){
  const tab=(id:View,label:string,n?:number)=>`<button type="button" data-hero="view:${id}"${id===view?' aria-current="true"':''}>${label}${n===undefined?'':`<span class="count">${n}</span>`}</button>`
  return `<nav class="tabs company-tabs" aria-label="Parts of Characters">${tab('party','The party',counts.party)}${tab('hooks','Hooks and goals')}${tab('ledger','Everybody',counts.all)}
    <span class="makers">${act('guided',icon('plus')+'<span>New character</span>','','New character')}${act('quick',icon('dice')+'<span>Quick roll</span>','','Quick roll')}</span></nav>${body}`
}

const letter=(r:Row)=>`<span class="faceless">${icon('characters')}<b>${e([...r.title.trim()][0]??'')}</b></span>`
export const face=(r:Row)=>{const src=pictureFor(r);return src?`<img src="${e(src)}" alt="" loading="lazy" decoding="async">`:letter(r)}

export function health(m:Member){
  const share=Math.max(0,Math.min(100,m.hp/Math.max(1,m.max.hp)*100)),state=m.hp<=0?'down':share<=50?'hurt':'well'
  return `<div class="health" data-state="${state}"><span class="gauge"><i style="width:${share.toFixed(1)}%"></i></span>
    <span class="words"><span><strong>${m.hp}</strong> / ${m.max.hp} HP${m.t.temp?` <em>+${m.t.temp} temporary</em>`:''}</span>${m.hp<=0?`<b>${m.t.failures>=3?'Dead':m.t.successes>=3?'Stable':'Down'}</b>`:share<=50?'<b>Bloodied</b>':''}</span></div>`
}
const figure=(label:string,value:unknown,cls='',title='')=>`<div${cls?` class="${cls}"`:''}><dt${title?` title="${e(title)}"`:''}>${label}</dt><dd>${e(value)}</dd></div>`
/** Armour Class and what a character notices without a roll come first: the DM needs those without asking. */
export const vitals=(m:Member)=>`<dl class="vitals">${figure('AC',m.d.ac,'ac','Armor Class')}${figure('Perception',m.d.passive,'','Passive Perception')}${figure('Insight',m.d.insight,'','Passive Insight')}${figure('Investigation',m.d.investigation,'','Passive Investigation')}</dl>`
const lesser=({d}:Member)=>`<dl class="lesser">${figure('Initiative',plus(d.initiative))}${figure('Speed',d.speed+' ft.')}${d.casters.length?figure('Spell DC',[...new Set(d.casters.map(c=>c.dc))].join(' / ')):''}</dl>`

function troubles(m:Member){
  const list=[...words(m.t.conditions),...(m.t.exhaustion?['Exhaustion '+m.t.exhaustion]:[])]
  return [...list.map(s=>`<span class="badge trouble"${/^Exhaustion/.test(s)?` title="${e(exhaustionText(m.t.exhaustion))}"`:''}>${e(s)}</span>`),m.t.inspired?`<span class="badge">Heroic Inspiration</span>`:''].join('')
}
/** What can still be used: "Rage 2/3". Full pools stay quiet. */
function spent({t,max}:Member){
  const left=(name:string,n:number,most:number)=>n<most?[`${name} ${n}/${most}`]:[]
  return [...max.slots.flatMap((n,i)=>n?left('Level '+(i+1)+' slots',Math.max(0,n-t.slots[i]),n):[]),...(max.pact?left('Pact slots',Math.max(0,max.pact-t.pact),max.pact):[]),
    ...t.counters.flatMap(c=>c.max===null||c.text!==undefined?[]:left(c.name,c.current,c.max))]
}

function card(m:Member,data?:Catalog){
  const {row,hero:h}=m,ready=readyFor(h),open=data?openChoices(h,data).length:0,used=spent(m)
  return `<li class="hero-banner-card" data-id="${e(row.id)}"><button type="button" class="face" data-hero="show:${e(row.id)}" tabindex="-1" aria-hidden="true">${face(row)}</button>
    <div class="banner-words"><h3>${act('open:'+row.id,e(row.title||'Unnamed adventurer'),'name')}</h3>
    <p class="kind">${e([h.species,callingOf(h,()=>'')].filter(Boolean).join(' · '))}${h.player?` <span class="player">${e(h.player)}</span>`:''}</p>
    ${health(m)}${vitals(m)}${lesser(m)}
    ${troubles(m)?`<p class="line">${troubles(m)}</p>`:''}
    ${used.length?`<p class="used"><span>Used</span> ${e(used.slice(0,4).join(' · '))}${used.length>4?` and ${used.length-4} more`:''}</p>`:''}
    ${ready||open?`<p class="line">${ready?act('level-up:'+row.id,'Ready for level '+ready,'primary small',row.title+' is ready for level '+ready):''}${open?act('choices:'+row.id,open===1?'1 choice open':open+' choices open','small',row.title+': '+open+' to choose'):''}</p>`:''}
    </div></li>`
}
/** A journal entry without a sheet belongs to the party as well. */
const plain=(r:Row,button:string)=>`<li class="hero-banner-card bare"><span class="face">${face(r)}</span><div class="banner-words"><h3>${e(r.title)}</h3><p class="kind">${r.fields.hero?'This sheet cannot be read. Its history may hold a version that can.':'No sheet yet, so nothing to count.'}</p><div class="line">${button}</div></div></li>`

/** The first name, or the whole one when somebody else in the party has the same. */
const nameIn=(party:Member[])=>(m:Member)=>{
  const first=(x:Member)=>x.row.title.trim().split(/\s+/)[0]||'?'
  return party.some(x=>x!==m&&first(x)===first(m))?m.row.title.trim()||'?':first(m)
}
const names=(party:Member[])=>party.map(m=>`<th scope="col" title="${e(m.row.title)}">${e(nameIn(party)(m))}</th>`).join('')
function table(party:Member[],caption:string,list:string[],of:(m:Member,name:string)=>number,trained:(m:Member,name:string)=>string){
  const rows=ranking(party,list,of).map(r=>`<tr><th scope="row">${e(r.name)}</th>${r.values.map((v,i)=>{
    const mark=trained(party[i],r.name)
    return `<td class="${[v===r.best&&party.length>1?'best':'',mark].filter(Boolean).join(' ')}">${plus(v)}${v===r.best&&party.length>1?'<span class="sr"> highest</span>':''}</td>`}).join('')}</tr>`).join('')
  return `<div class="ranks" tabindex="0" role="region" aria-label="${e(caption)}"><table><caption>${e(caption)}</caption><thead><tr><td></td>${names(party)}</tr></thead><tbody>${rows}</tbody></table></div>`
}
function compared(party:Member[]){
  const half=Math.ceil(Object.keys(skills).length/2),all=Object.keys(skills)
  const mark=(m:Member,s:string)=>m.hero.expertise.includes(s)?'expert':m.hero.proficient.includes(s)?'trained':''
  const skill=(caption:string,list:string[])=>table(party,caption,list,(m,s)=>m.d.skills[s],mark)
  return `<section class="compare"><div class="section-head"><h2>Who is best at what</h2><span class="note">The highest bonus is marked. A dot means proficiency, two mean Expertise.</span></div>
    <div class="rank-row">${skill('Skills',all.slice(0,half))}${skill('More skills',all.slice(half))}${table(party,'Saving throws',A,(m,a)=>m.d.saves[a],(m,a)=>m.d.saves[a]>m.d.mods[a]?'trained':'')}</div></section>`
}
function tongues(party:Member[]){
  const who=new Map<string,string[]>()
  for(const m of party)for(const l of words(m.hero.languages))who.set(l,[...who.get(l)??[],nameIn(party)(m)])
  const list=[...who].filter(([l])=>l!=='Common').sort((a,b)=>a[0].localeCompare(b[0]))
  return list.length?`<section class="tongues"><div class="section-head"><h2>Languages</h2></div><ul>${list.map(([l,p])=>`<li><b>${e(l)}</b> <span>${e(p.join(', '))}</span></li>`).join('')}</ul></section>`:''
}

export function headline(party:Member[]){
  if(!party.length)return ''
  const low=party.reduce((a,b)=>b.d.ac<a.d.ac?b:a),eyes=party.reduce((a,b)=>b.d.passive>a.d.passive?b:a),slow=party.reduce((a,b)=>b.d.speed<a.d.speed?b:a)
  const levels=[...new Set(party.map(m=>m.d.level))].sort((a,b)=>a-b),first=(m:Member)=>e(nameIn(party)(m))
  return `<p class="headline">Level ${levels.length>1?levels[0]+' to '+levels.at(-1):levels[0]}. ${party.length>1?`${first(eyes)} notices most, at ${eyes.d.passive}. ${first(low)} is easiest to hit, at AC ${low.d.ac}. The slowest walks ${slow.d.speed} feet.`:`Notices ${eyes.d.passive} without looking.`}</p>`
}

export type Panel={rest?:Night,xp?:boolean,undo?:string}
function restPanel(party:Member[],n:Night){
  const rows=party.map(m=>{
    const r=restFor(m,n),id=m.row.id
    const dice=n.kind==='short'&&!r.problem?Object.entries(m.max.dice).map(([die,most])=>{
      const left=Math.max(0,most-(m.t.dice[die]||0))
      return `<label>${e(die)} · ${left} left<input type="number" min="0" max="${left}" inputmode="numeric" aria-label="${e(die)} to spend for ${e(m.row.title)}, ${left} left" data-rest="${e(id)}|${e(die)}" value="${n.spend[id]?.[die]??0}"></label>`
    }).join('')+`<label>Regains<input type="number" min="0" inputmode="numeric" aria-label="Hit Points ${e(m.row.title)} regains" data-healed="${e(id)}" value="${n.healed[id]??0}"></label>`:''
    return `<li><b>${e(m.row.title)}</b>${dice?`<span class="dice">${dice}</span>`:''}<span class="what" data-changes="${e(id)}">${changes(r)}</span></li>`
  }).join('')
  return `<section class="gathering" aria-label="Rest for the party"><h2 tabindex="-1">${n.kind==='short'?'Short Rest · 1 hour':'Long Rest · 8 hours'}</h2><ul>${rows}</ul>
    <div class="actions">${n.kind==='short'?act('party-roll',icon('dice')+'Roll the Hit Dice'):''}${act('party-apply','Everybody rests','primary')}${act('party-cancel','Not now')}</div></section>`
}
export const changes=(r:{changes:string[],problem:string})=>e(r.problem?'Stays behind: '+r.problem:r.changes.join(' · ')||'Nothing changes')
const xpPanel=(party:Member[])=>`<section class="gathering" aria-label="Experience for the party"><h2 tabindex="-1">Experience Points</h2>
    <p>Goes to ${e(party.map(m=>m.row.title).join(', '))}.</p><div class="toolbar"><label>Points<input id="xp-amount" type="number" min="1" max="999999" inputmode="numeric"></label>
    ${act('party-share','Share it out','primary')}${act('party-each','Give each this much')}${act('party-cancel','Not now')}</div></section>`

export function companyView(rows:Row[],data:Catalog|undefined,panel:Panel,opener:(r:Row)=>string){
  const all=partyRows(rows),party=all.map(memberOf).filter(m=>m!==undefined),bare=all.filter(r=>!party.some(m=>m.row===r))
  if(!all.length)return emptyState({title:'Nobody has set out yet',text:'Make the characters of your players here, or roll one to try things out.',plate:emptyFor('characters'),
    actionsHtml:act('guided','New character','primary')+act('quick','Quick roll')+act('import','Import a character')})
  return `<div class="company-top">${headline(party)}${party.length?`<div class="actions">${act('party-short','Short Rest')}${act('party-long','Long Rest')}${act('party-xp','Award XP')}<button type="button" data-action="ledger">Gear & coin</button>${panel.undo?act('party-undo','Undo: '+e(panel.undo)):''}</div>`:''}</div>
    ${panel.rest?restPanel(party,panel.rest):panel.xp?xpPanel(party):''}
    <ul class="banners">${party.map(m=>card(m,data)).join('')}${bare.map(r=>plain(r,r.fields.hero?act('notes:'+r.id,'Full entry and history'):opener(r))).join('')}</ul>${party.length?compared(party)+tongues(party):''}`
}
