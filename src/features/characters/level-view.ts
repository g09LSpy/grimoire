// Going up a level on one page: which class, how many hit points, what it brings and what there is to choose.
import {escape as e} from '../../core/journal.ts'
import {icon} from '../../ui/components.ts'
import {classFacts,countLevels,derive} from './engine.ts'
import {choicePanel} from './choice-view.ts'
import {act,face} from './company-view.ts'
import type {Hero} from './draft.ts'
import {featuresOf} from './features.ts'
import {gainLevel,keepWounds,multiclassProblem,type HitPoints} from './growth.ts'
import {list,names,type Catalog} from './lists.ts'
import {featureList} from './page-view.ts'
import {resourcesOf} from './resources.ts'
import type {Builder} from './state.ts'
import {overrideName} from './steps/homebrew.ts'
import {spellCounts} from './steps/spells.ts'
import {spellPlan} from './spell-plan.ts'
import {plus} from './ui.ts'

/** The sheet before the level, and how the level is taken. `rolled` keeps a roll when the DM looks at another way. */
export type Rise={base:Hero,klass:string,mode:HitPoints['mode'],typed:number,rolled:number}
export const riseFrom=(c:Hero):Rise=>({base:structuredClone(c),klass:c.levels.at(-1)!,mode:'Average',typed:0,rolled:0})
const dieOf=(r:Rise)=>classFacts(r.klass)?.die??8
/** What stands in the way of a number typed for the die. */
export const typedProblem=(r:Rise)=>r.mode==='Typed'&&!(r.typed>=1&&r.typed<=dieOf(r))?`Type what the d${dieOf(r)} showed: a number from 1 to ${dieOf(r)}.`:''
const value=(r:Rise)=>r.mode==='Roll'?r.rolled:r.mode==='Typed'&&!typedProblem(r)?r.typed:0

/** The sheet with its new level. Choices of an earlier look at another class are gone. */
export function raised(r:Rise,data:Catalog):Hero{
  const c=structuredClone(r.base)
  gainLevel(c,data,r.klass,value(r))
  return c
}
export function setRoll(c:Hero,r:Rise){
  const before=derive(c).hp
  c.rolls=[...c.rolls.slice(0,-1),value(r)]
  keepWounds(c,before)
}

function classCards(b:Builder,r:Rise){
  const have=countLevels(r.base.levels),others=names(list(b.data,r.base,'classes')).filter(k=>!have[k])
  const now=Object.entries(have).map(([k,n])=>`<button type="button" class="option${k===r.klass?' on':''}" data-hero="rise-class:${e(encodeURIComponent(k))}" aria-pressed="${k===r.klass}"><b>${e(k)}</b><span>Level ${n} becomes ${n+1}</span></button>`).join('')
  const taken=have[r.klass]?'':r.klass,problem=taken?multiclassProblem(r.base,b.data,taken):''
  return `<div class="cards">${now}</div><details class="other-class" data-open="other-class"${taken?' open':''}><summary>Begin another class</summary>
    <label>Class<select data-rise="klass"><option value="">Choose…</option>${others.map(k=>{const p=multiclassProblem(r.base,b.data,k);return `<option value="${e(k)}"${k===taken?' selected':''}>${e(k)}${p?' (needs '+p.replace(/^.*? needs /,'')+')':''}</option>`}).join('')}</select></label>
    ${problem?`<p class="call">${e(problem)}. The rules ask for this, and you may allow it all the same.</p>`:''}</details>`
}
function hitPoints(c:Hero,r:Rise){
  const die=classFacts(r.klass)?.die??8,con=derive(c).mods.CON,gain=derive(c).hp-derive(r.base).hp
  const way=(mode:Rise['mode'],text:string,note:string)=>`<button type="button" class="option${r.mode===mode?' on':''}" data-hero="rise-hp:${mode}" aria-pressed="${r.mode===mode}"><b>${text}</b><span>${note}</span></button>`
  return `<div class="cards">${way('Average','The average',`${die/2+1} on a d${die}`)}${way('Roll',r.rolled?'Roll again':'Roll here',r.rolled?`The d${die} showed ${r.rolled}`:`One d${die}`)}${way('Typed','Rolled at the table','Type what the player rolled')}</div>
    ${r.mode==='Typed'?`<label class="typed">The d${die} showed<input type="number" min="1" max="${die}" inputmode="numeric" data-rise="typed" value="${r.typed||''}"></label>`:''}
    <p class="gain" id="gain">${typedProblem(r)||gainWords(gain,con)}</p>${byHand(c)}`
}
/** Numbers the DM wrote over the rules do not grow with a level. */
function byHand(c:Hero){
  const keys=Object.keys(c.overrides).filter(k=>/^(hp|pb|ac|dc|attack|speed|passive|insight|investigation|initiative|save:.+|skill:.+|slot:.+)$/.test(k))
  return keys.length?`<div class="call"><p>Written by hand, so this level does not change ${keys.length===1?'it':'them'}:</p><div class="chips">${keys.map(k=>
    act('rise-free:'+k,`${e(overrideName(k))} ${c.overrides[k]} · let the rules count`,'chip')).join('')}</div></div>`:''
}
const gainWords=(gain:number,con:number)=>`<strong>+${gain}</strong> Hit Points, with ${plus(con)} for Constitution`
export const gainText=(c:Hero,r:Rise)=>typedProblem(r)||gainWords(derive(c).hp-derive(r.base).hp,derive(c).mods.CON)

/** Every number that is not what it was. */
export function differences(before:Hero,after:Hero):[string,string,string][]{
  const facts=(c:Hero)=>{
    const d=derive(c)
    return new Map<string,string>([
      ['Hit Points',String(d.hp)],['AC',String(d.ac)],['Proficiency Bonus',plus(d.pb)],['Speed',d.speed+' ft.'],['Initiative',plus(d.initiative)],['Attack',plus(d.attack)],
      ['Passive Perception',String(d.passive)],...d.casters.map((k):[string,string]=>[k.name+' spell DC',String(k.dc)]),
      ...d.slots.flatMap((n,i):[string,string][]=>n?[['Level '+(i+1)+' slots',String(n)]]:[]),...(d.pact?[['Pact Magic',d.pact] as [string,string]]:[]),
      ...resourcesOf(c,d).map((r):[string,string]=>[r.name,String(r.max)])])
  }
  const a=facts(before),b=facts(after)
  return [...new Set([...a.keys(),...b.keys()])].filter(k=>a.get(k)!==b.get(k)).map(k=>[k,a.get(k)??'',b.get(k)??''])
}
export const changeList=(r:Rise,c:Hero)=>differences(r.base,c).map(([k,a,b])=>`<div><dt>${e(k)}</dt><dd>${a?`<s>${e(a)}</s> `:''}<b>${b?e(b):'gone'}</b>${a?'':' <small>new</small>'}</dd></div>`).join('')

export function levelView(b:Builder,r:Rise){
  const c=b.hero,n=c.levels.length,at=countLevels(c.levels)[r.klass],gained=featuresOf(c,b.data,r.klass,at)
  const step=(title:string,body:string,id='')=>`<section class="step"${id?` id="${id}"`:''}><h3>${title}</h3>${body}</section>`
  return `<div class="rise"><header class="rise-head"><div class="face">${b.existing?face(b.existing):''}</div><div><p class="eyebrow">${e(r.klass)} ${at}</p><h2 tabindex="-1">${e(b.title)} reaches level ${n}</h2></div></header>
    ${step('Class',classCards(b,r))}${step('Hit Points',hitPoints(c,r))}
    ${step('What this level brings',gained.length?featureList(gained):'<p class="hint">No new feature at this level. Hit Points, slots and uses may still grow: see below.</p>')}
    ${step('Choices',choicePanel(c,b.data,n),'rise-choices')}
    ${spellPlan(c,b.data).length?step('Spells','<div id="spell-counts">'+spellCounts(b)+'</div><details data-open="spells" class="rise-spells"><summary>Open the spell list</summary><div id="spellbook"></div></details>'):''}
    ${step('Numbers that change',`<dl class="differences" id="differences">${changeList(r,c)}</dl>`)}
    <div class="keep-bar">${act('rise-save',icon('star')+'Keep level '+n,'primary')}${act('rise-cancel','Not yet')}<p class="hint" id="left-open"></p></div></div>`
}
