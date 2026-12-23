// A fight as plain data, and everything that can happen in it. Pure functions: each returns a new state and never
// touches the page or the vault. Rules: SRD 5.2.1, Playing the Game (Combat, Damage and Healing) and Rules Glossary.
import type {Foe} from '../campaign/engine.ts'
import {lineUp,withRoster,type Fight as SavedFight,type Unit} from '../campaign/encounter.ts'
import {mostFoes,withFoes} from '../library/combat-link.ts'
import type {Item} from '../library/data.ts'
import {bounds,rollDice} from '../../homebrew/calc.ts'
import type {Limits,Trackers} from '../characters/trackers.ts'
import type {Stats} from './stats.ts'

// ---- What is stored. Everything beyond Unit and SavedFight is optional, so fights of older versions open as they are.
/** `who` is the fighter whose turn ends it. 'save' only reminds: a saving throw at the end of each of its own turns. */
export type Timer={name:string,who:string,when:'start'|'end'|'save',round:number}
export type Fighter=Unit&{
  /** Characters have the key <record id>#1. Guests were typed in by hand. Everyone else comes from the list of foes. */
  is?:'hero'|'guest',
  /** Guests and allies: which side they are on. */ side?:'party'|'foe',
  max?:number,ac?:number,/** Initiative bonus of a guest. */ bonus?:number,
  /** Decides between equal initiatives, the higher first. */ tie?:number,
  surprised?:boolean,/** Left the fight. */ gone?:boolean,
  concentration?:string,/** Damage taken while concentrating: the DC of each save still to be made. */ checks?:number[],
  reacted?:boolean,/** Legendary actions and resistances that are used up. */ legendary?:number,resisted?:number,
  /** Uses spent, by the name of the power. Recharging powers count here too. */ used?:Record<string,number>,
  /** Legendary actions that wait for the start of its next turn. */ once?:string[],
  /** Death saves of those without a character sheet. Three successes mean stable, three failures dead. */ successes?:number,failures?:number,
  timers?:Timer[],/** Reminders of this turn that were dealt with, by what they are about. */ answered?:string[],note?:string
}
export type Line={round:number,text:string}
export type Fight=Omit<SavedFight,'units'>&{
  units:Fighter[],
  /** Whose turn it is. Without it the fight has not begun. */ turn?:string,/** Whose turn it was when the fight ended. */ last?:string,
  /** Characters who are not at the table. */ absent?:string[],
  lair?:boolean,/** Lair actions written by the DM. */ lairText?:string,
  log?:Line[],ended?:boolean
}
/** Hit points of characters with a sheet live on the sheet. `heroes` holds those of everyone in this fight. */
export type State={fight:Fight,foes:Foe[],heroes:Record<string,Trackers>}

// ---- What is looked up and not stored here
export type Hero={id:string,name:string,limits?:Limits,max:number,hp:number,ac?:number,bonus:number,level?:number,
  saves?:Record<string,number>,passive?:number,dc?:number,about?:string}
export type Cast={heroes:Map<string,Hero>,stats:(foe:Foe)=>Stats}

export const lairKey='lair'
export const lairCount=20
export const idOf=(key:string)=>key.slice(0,Math.max(0,key.lastIndexOf('#')))
const clamp=(n:number,min:number,max:number)=>Math.max(min,Math.min(max,n))
/** Conditions are kept as one text with commas, so a name cannot hold one. */
export const plainName=(name:string)=>name.replace(/[,;]/g,' ').replace(/\s+/g,' ').trim()
const conditionList=(text:string)=>text.split(/[,;]/).map(x=>x.trim()).filter(Boolean)

const kinds=new WeakMap<Foe[],Map<string,Foe>>()
/** The creature behind a fighter. */
export function foeOf(s:Pick<State,'foes'>,key:string):Foe|undefined{
  let map=kinds.get(s.foes)
  if(!map){
    const {units,kinds:list}=lineUp(s.foes,[])
    kinds.set(s.foes,map=new Map(units.map((u,i)=>[u.key,list[i]])))
  }
  return map.get(key)
}
export const unitOf=(s:State,key?:string)=>s.fight.units.find(u=>u.key===key)

// ---- One fighter, with everything known about them
export type Combatant={
  key:string,name:string,unit:Fighter,foe?:Foe,hero?:Hero,stats?:Stats,party:boolean,
  hp:number,max:number,temp:number,ac?:number,bonus:number,conditions:string[],exhaustion:number,
  /** Makes death saves instead of dying at 0. */ saves:boolean,/** Stays in the fight at 0 until its turn begins, like a troll. */ lasts:boolean,successes:number,failures:number,
  state:'up'|'bloodied'|'dying'|'stable'|'dead'|'gone'
}
/** "Goblin Warrior 1" is just "Goblin Warrior" while there is one of them. */
function nameOf(s:State,u:Fighter,foe?:Foe){
  if(!foe)return u.name
  const only=s.foes.filter(f=>f.id===foe.id).reduce((n,f)=>n+f.count,0)===1
  return only&&u.name===foe.name+' 1'?foe.name:u.name
}
export function combatant(s:State,cast:Cast,key:string):Combatant|undefined{
  const unit=unitOf(s,key)
  if(!unit)return
  const hero=unit.is==='hero'?cast.heroes.get(idOf(key)):undefined,foe=unit.is?undefined:foeOf(s,key)
  const stats=foe&&cast.stats(foe),t=s.fight.ended?undefined:hero?.limits&&s.heroes[hero.id],party=unit.is==='hero'||unit.is==='guest'&&unit.side!=='foe'
  // A finished fight keeps the numbers of its end, whatever happened to the sheet since.
  const max=(t?hero?.max:undefined)??unit.max??hero?.max??foe?.hp??unit.hp
  const listed=conditionList(t?t.conditions:unit.conditions)
  const levels=listed.map(x=>/^exhaustion(?: (\d))?$/i.exec(x)).find(Boolean)
  const c={
    key,unit,foe,hero,stats,party,name:nameOf(s,unit,foe),max,
    hp:t?t.hp??max:unit.hp,temp:t?t.temp:unit.temp,
    ac:unit.ac??hero?.ac??(foe as {ac?:number}|undefined)?.ac??stats?.ac,
    bonus:unit.bonus??hero?.bonus??(foe as {initiative?:number}|undefined)?.initiative??stats?.initiative??0,
    conditions:t?listed:listed.filter(x=>!/^exhaustion(?: \d)?$/i.test(x)),exhaustion:t?t.exhaustion:levels?Number(levels[1]||1):0,
    saves:party,lasts:!party&&!!stats?.regeneration?.lasts,successes:(t?t.successes:unit.successes)??0,failures:(t?t.failures:unit.failures)??0
  }
  // The sixth level of Exhaustion kills, whatever the hit points say.
  const state:Combatant['state']=unit.gone?'gone':c.exhaustion>=6?'dead':c.hp>0?c.hp<=max/2?'bloodied':'up':
    !party&&!c.lasts||c.failures>=3?'dead':c.successes>=3?'stable':'dying'
  return {...c,state}
}
export const everyone=(s:State,cast:Cast)=>s.fight.units.map(u=>combatant(s,cast,u.key)!)
/** Still a danger, or still able to act. */
export const standing=(c:Combatant)=>c.state==='up'||c.state==='bloodied'
const takesTurn=(c:Combatant)=>standing(c)||c.state==='dying'

// ---- Changing a state
const patch=(s:State,key:string,change:Partial<Fighter>):State=>
  ({...s,fight:{...s.fight,units:s.fight.units.map(u=>u.key===key?{...u,...change}:u)}})
const mostLines=400
export const note=(s:State,text:string):State=>
  ({...s,fight:{...s.fight,log:[...(s.fight.log??[]),{round:s.fight.turn?s.fight.round:0,text}].slice(-mostLines)}})
type Vital=Pick<Combatant,'hp'|'temp'|'successes'|'failures'|'exhaustion'>&{conditions:string[]}
// Death saves are kept for the end of the fight too, but only once there are any.
const marks=(c:Combatant,successes:number,failures:number)=>c.party&&!c.hero?.limits||successes||failures||c.unit.successes||c.unit.failures?{successes,failures}:{}
/** Writes to the sheet of a character, and always to the fighter, so that older versions show the same numbers. */
function setVital(s:State,c:Combatant,v:Partial<Vital>):State{
  const next={hp:c.hp,temp:c.temp,successes:c.successes,failures:c.failures,exhaustion:c.exhaustion,conditions:c.conditions,...v}
  const t=c.hero?.limits&&s.heroes[c.hero.id],text=next.conditions.join(', ')
  const out=t?{...s,heroes:{...s.heroes,[c.hero!.id]:{...t,hp:next.hp===c.hero!.max?null:next.hp,temp:next.temp,
    successes:next.successes,failures:next.failures,exhaustion:next.exhaustion,
    // The words on a sheet are the player's own, so they only change when a condition does.
    ...(v.conditions?{conditions:text}:{})}}}:s
  const listed=[...next.conditions,...(next.exhaustion?['Exhaustion '+next.exhaustion]:[])].join(', ')
  return patch(out,c.key,{hp:next.hp,temp:next.temp,conditions:listed,...marks(c,next.successes,next.failures)})
}

// ---- Damage and healing
export type Blow={critical?:boolean}
export const checkDC=(damage:number)=>Math.min(30,Math.max(10,Math.floor(damage/2)))
const release=(s:State,c:Combatant,why:string)=>c.unit.concentration?
  note(patch(s,c.key,{concentration:undefined,checks:undefined}),c.name+' stops concentrating on '+c.unit.concentration+why):s

export function hurt(s:State,cast:Cast,key:string,amount:number,{critical}:Blow={}):State{
  const c=combatant(s,cast,key),n=Math.max(0,Math.trunc(amount))
  if(!c||!n||c.state==='dead'||c.state==='gone')return s
  const soaked=Math.min(c.temp,n),left=n-soaked,temp=c.temp-soaked
  const told=c.name+' takes '+n+' damage'+(soaked?' ('+soaked+' from temporary Hit Points)':'')
  if(c.hp<=0){
    if(!left||c.lasts)return note(setVital(s,c,{temp}),told)
    // Becoming stable cleared the marks, so someone stable starts again from nothing.
    const stable=c.state==='stable',failures=left>=c.max?3:Math.min(3,(stable?0:c.failures)+(critical?2:1))
    const out=setVital(s,c,{temp,failures,successes:stable?0:c.successes})
    return note(out,told+(failures>=3?' and dies':', '+failures+' failed death saves'))
  }
  const hp=c.hp-left
  if(hp>0){
    const out=setVital(s,c,{temp,hp})
    return note(c.unit.concentration?patch(out,key,{checks:[...(c.unit.checks??[]),checkDC(n)]}):out,told)
  }
  const dies=!c.saves||-hp>=c.max
  const out=setVital(s,c,{temp,hp:0,successes:0,failures:c.saves&&dies?3:0})
  return release(note(out,told+(!dies?' and falls unconscious':c.saves?' and dies at once':c.lasts?' and drops to 0 Hit Points':' and is defeated')),c,'')
}
export function heal(s:State,cast:Cast,key:string,amount:number):State{
  const c=combatant(s,cast,key),n=Math.max(0,Math.trunc(amount))
  if(!c||!n||c.state==='gone'||c.exhaustion>=6)return s
  const hp=Math.max(c.hp,Math.min(c.max,c.hp+n))
  if(hp===c.hp)return s
  return note(setVital(s,c,{hp,successes:0,failures:0}),c.name+' regains '+(hp-c.hp)+' Hit Points'+(c.hp<=0?' and is back up':''))
}
/** Temporary hit points do not add up. The larger number stays. */
export function shield(s:State,cast:Cast,key:string,amount:number):State{
  const c=combatant(s,cast,key),n=Math.max(0,Math.trunc(amount))
  if(!c||c.state==='gone'||n&&n<=c.temp||n===c.temp)return s
  return note(setVital(s,c,{temp:n}),n?c.name+' has '+n+' temporary Hit Points':c.name+' loses their temporary Hit Points')
}
/** One total for a crowd: what one of them does not need carries over to the next. */
export function spill(s:State,cast:Cast,keys:string[],amount:number):State{
  let left=Math.max(0,Math.trunc(amount))
  for(const key of keys){
    const c=combatant(s,cast,key)
    if(!left)break
    if(!c||!standing(c))continue
    const takes=Math.min(left,c.hp+c.temp)
    s=hurt(s,cast,key,takes)
    left-=takes
  }
  return s
}

// ---- Death saves and concentration
/** `roll` is the number on the die. Exhaustion counts against it, as with every D20 Test, but a 1 or 20 stays what it is. */
export function deathSave(s:State,cast:Cast,key:string,roll:number):State{
  const c=combatant(s,cast,key)
  if(c?.state!=='dying'||!Number.isInteger(roll)||roll<1||roll>20)return s
  if(roll===20)return note(setVital(s,c,{hp:1,successes:0,failures:0}),c.name+' rolls a 20 and is back up with 1 Hit Point')
  const less=2*c.exhaustion,good=roll-less>=10,successes=Math.min(3,c.successes+(good?1:0)),failures=Math.min(3,c.failures+(good?0:roll===1?2:1))
  const end=failures>=3?'. '+c.name+' dies':successes>=3?'. '+c.name+' is stable':''
  return note(setVital(s,c,{successes,failures:successes>=3?0:failures}),c.name+' rolls '+roll+(less?' - '+less+' for Exhaustion':'')+' on a death save: '+successes+' saved, '+failures+' failed'+end)
}
/** A creature that starts its turn at 0 and does not regenerate. */
export function perish(s:State,cast:Cast,key:string):State{
  const c=combatant(s,cast,key)
  return c?.lasts&&c.state==='dying'?note(setVital(s,c,{failures:3}),c.name+' does not regenerate and dies'):s
}
/** First aid, or a mistake put right: sets the marks directly. */
export function setSaves(s:State,cast:Cast,key:string,successes:number,failures:number):State{
  const c=combatant(s,cast,key)
  if(!c?.saves||c.hp>0)return s
  const out=setVital(s,c,{successes:clamp(successes,0,3),failures:clamp(failures,0,3)})
  return note(out,c.name+(failures>=3?' is dead':successes>=3?' is stable':': '+successes+' saved, '+failures+' failed'))
}
export function concentrate(s:State,cast:Cast,key:string,on?:string):State{
  const c=combatant(s,cast,key)
  if(!c)return s
  const what=on?.trim()
  if(!what)return release(s,c,'')
  return note(patch(s,key,{concentration:what,checks:undefined}),c.name+' concentrates on '+what+(c.unit.concentration?' instead of '+c.unit.concentration:''))
}
/** Answers the oldest save. */
export function keepConcentration(s:State,cast:Cast,key:string,kept:boolean,roll=''):State{
  const c=combatant(s,cast,key)
  if(!c?.unit.checks?.length)return s
  if(!kept)return release(s,c,roll&&' ('+roll+')')
  const [dc,...rest]=c.unit.checks
  return note(patch(s,key,{checks:rest.length?rest:undefined}),c.name+' keeps concentrating, DC '+dc+(roll&&' ('+roll+')'))
}

// ---- Conditions
const helpless=['incapacitated','paralyzed','petrified','stunned','unconscious']
const same=(a:string,b:string)=>a.toLowerCase()===b.toLowerCase()
/** Adds a condition, or takes it away when they have it. A timer says when it ends by itself. */
export function toggleCondition(s:State,cast:Cast,key:string,name:string,timer?:Omit<Timer,'name'>):State{
  const c=combatant(s,cast,key)
  name=plainName(name)
  if(!c||!name)return s
  const has=c.conditions.some(x=>same(x,name)),timers=(c.unit.timers??[]).filter(t=>!same(t.name,name))
  if(!has&&timer)timers.push({name,...timer})
  let out=setVital(s,c,{conditions:has?c.conditions.filter(x=>!same(x,name)):[...c.conditions,name]})
  out=note(patch(out,key,{timers:timers.length?timers:undefined}),c.name+(has?' is no longer ':' is ')+name)
  return !has&&helpless.includes(name.toLowerCase())?release(out,c,''):out
}
export function setExhaustion(s:State,cast:Cast,key:string,level:number):State{
  const c=combatant(s,cast,key),exhaustion=clamp(Math.trunc(level),0,6)
  if(!c||exhaustion===c.exhaustion)return s
  const out=setVital(s,c,{exhaustion})
  return note(exhaustion===6?release(out,c,''):out,c.name+' has '+(exhaustion?'Exhaustion '+exhaustion+(exhaustion===6?', which is death':''):'no Exhaustion left'))
}
/** The round in which this fighter's next turn starts or ends. During their own turn that is the turn after it: a breath that
 * blinds "until the end of the mephit's next turn" lasts past the turn in which the mephit breathed. */
export function nextRound(s:State,cast:Cast,who:string,_when:'start'|'end'){
  const keys=order(s,cast),now=keys.indexOf(s.fight.turn??''),at=keys.indexOf(who)
  return at>now?s.fight.round:s.fight.round+1
}

// ---- Initiative
export const placed=(u:Unit)=>!!(u.placed||u.initiative)
export function hasLair(s:State,cast:Cast){
  return !!s.fight.lair&&(!!s.fight.lairText?.trim()||s.foes.some(f=>cast.stats(f).powers.some(p=>p.section==='lairActions')))
}
/** Highest first. A tie goes to the higher `tie`, then to the party, then to who was there first. */
export function order(s:State,cast:Cast):string[]{
  const place=(u:Fighter)=>placed(u)?u.initiative:-Infinity,friend=(u:Fighter)=>Number(u.is==='hero'||u.is==='guest'&&u.side!=='foe')
  const list=s.fight.units.map((u,i)=>({u,i})).sort((a,b)=>(place(b.u)===place(a.u)?0:place(b.u)-place(a.u))||(b.u.tie??0)-(a.u.tie??0)||
    friend(b.u)-friend(a.u)||a.i-b.i).map(x=>x.u)
  const keys=list.map(u=>u.key)
  // A lair acts on initiative 20 and loses ties.
  if(hasLair(s,cast)){
    const at=list.findIndex(u=>place(u)<lairCount)
    keys.splice(at<0?keys.length:at,0,lairKey)
  }
  return keys
}
export function setInitiative(s:State,key:string,value?:number):State{
  if(value===undefined||!Number.isFinite(value))return patch(s,key,{initiative:0,placed:undefined,tie:undefined})
  return patch(s,key,{initiative:clamp(Math.trunc(value),-99,99),placed:true,tie:undefined})
}
/** Moves someone past their neighbour by giving them the same initiative and winning or losing the tie. */
export function shift(s:State,cast:Cast,key:string,by:1|-1):State{
  const keys=order(s,cast).filter(k=>k!==lairKey&&placed(unitOf(s,k)!)),at=keys.indexOf(key),other=keys[at+by]
  if(at<0||!other)return s
  const next=keys.filter(k=>k!==key)
  next.splice(at+by,0,key)
  const initiative=unitOf(s,other)!.initiative
  const tied=next.filter(k=>k===key||unitOf(s,k)!.initiative===initiative)
  return {...s,fight:{...s.fight,units:s.fight.units.map(u=>tied.includes(u.key)?{...u,initiative,placed:true,tie:tied.length-tied.indexOf(u.key)}:u)}}
}
const d20=(rng:()=>number)=>1+Math.floor(rng()*20)
/** Rolls or sets scores for those without a place. Identical creatures share one roll, as the rules have it. */
export function rollInitiative(s:State,cast:Cast,{who='foes',score=false}:{who?:'foes'|'all',score?:boolean}={},rng:()=>number=Math.random):State{
  const groups=new Map<string,number>()
  const units=s.fight.units.map(u=>{
    const c=combatant(s,cast,u.key)!
    if(placed(u)||c.state==='gone'||who==='foes'&&c.party)return u
    const group=c.foe?c.foe.id+(u.surprised?'!':''):u.key
    if(!groups.has(group)){
      const base=score?10-(u.surprised?5:0):u.surprised?Math.min(d20(rng),d20(rng)):d20(rng)
      groups.set(group,base+c.bonus)
    }
    return {...u,initiative:groups.get(group)!,placed:true}
  })
  return {...s,fight:{...s.fight,units}}
}

// ---- Turns
function expire(s:State,cast:Cast,who:string,when:'start'|'end'):State{
  for(const u of s.fight.units){
    const over=(u.timers??[]).filter(t=>t.when===when&&t.who===who&&t.round<=s.fight.round)
    for(const t of over){
      const c=combatant(s,cast,u.key)!
      // Without the condition only the timer is left to clear.
      s=c.conditions.some(x=>same(x,t.name))?toggleCondition(s,cast,u.key,t.name):
        patch(s,u.key,{timers:(unitOf(s,u.key)!.timers??[]).filter(x=>x!==t)})
    }
  }
  return s
}
function beginTurn(s:State,key:string):State{
  const u=unitOf(s,key)
  if(!u)return s
  const {reacted:_r,legendary:_l,once:_o,answered:_a,...rest}=u
  return {...s,fight:{...s.fight,units:s.fight.units.map(x=>x===u?rest:x)}}
}
/** Notes that a reminder of this turn was dealt with, so that it does not ask twice. */
export function answer(s:State,key:string,what:string):State{
  const u=unitOf(s,key)
  return !u||s.fight.turn!==key||u.answered?.includes(what)?s:patch(s,key,{answered:[...(u.answered??[]),what]})
}
/** The next turn. Those who cannot act are passed over, but what ends on their turn still ends. */
export function advance(s:State,cast:Cast):State{
  const keys=order(s,cast),able=(key:string)=>key===lairKey||takesTurn(combatant(s,cast,key)!)
  if(!keys.some(k=>k!==lairKey&&able(k)))return s
  let at=keys.indexOf(s.fight.turn??''),{round}=s.fight
  if(s.fight.turn)s=expire(s,cast,s.fight.turn,'end')
  for(let i=0;i<=keys.length;i++){
    if(++at>=keys.length){at=0;round++}
    const key=keys[at]
    s={...s,fight:{...s.fight,round}}
    s=expire(s,cast,key,'start')
    if(able(key))return beginTurn({...s,fight:{...s.fight,turn:key}},key)
    // Their turn passes all the same, so whoever is healed later has their Reaction back.
    s=expire(beginTurn(s,key),cast,key,'end')
  }
  return s
}
/** The first turn. Foes without an initiative are rolled for. */
export function begin(s:State,cast:Cast,rng:()=>number=Math.random):State{
  s=rollInitiative(s,cast,{},rng)
  const {ended:_ended,last:_last,...fight}=s.fight,round=Math.max(1,fight.round)
  const first=order({...s,fight},cast).find(k=>k===lairKey||takesTurn(combatant(s,cast,k)!))
  if(!first||first===lairKey&&!everyone(s,cast).some(takesTurn))return s
  return beginTurn(note({...s,fight:{...fight,round,turn:first}},'The fight begins'),first)
}

/** Goes on after the fight was ended, in the turn it stopped in. */
export function resume(s:State,cast:Cast):State{
  const {ended:_ended,last,...fight}=s.fight,next={...s,fight}
  const there=last&&(last===lairKey?hasLair(next,cast):takesTurn(combatant(next,cast,last)??{state:'gone'} as Combatant))
  return there?note({...next,fight:{...fight,turn:last}},'The fight goes on'):begin(s,cast)
}

// ---- Powers with limits
export const legendaryUses=(c:Combatant,lair=false)=>c.stats?.legendary?(lair&&c.stats.legendary.lair||c.stats.legendary.uses):0
export const resistUses=(c:Combatant,lair=false)=>c.stats?.resist?(lair&&c.stats.resist.lair||c.stats.resist.count):0
export const usesOf=(p:{uses?:{count:number,lair?:number}},lair=false)=>p.uses?(lair&&p.uses.lair||p.uses.count):1
export function useLegendary(s:State,cast:Cast,key:string,name=''):State{
  const c=combatant(s,cast,key),used=c?.unit.legendary??0
  if(!c||used>=legendaryUses(c,s.fight.lair))return s
  const once=c.stats?.powers.find(p=>p.section==='legendaryActions'&&p.name===name)?.once
  if(once&&c.unit.once?.includes(name))return s
  return note(patch(s,key,{legendary:used+1,...(once?{once:[...(c.unit.once??[]),name]}:{})}),c.name+' uses a legendary action'+(name&&': '+name))
}
export function setLegendary(s:State,cast:Cast,key:string,used:number):State{
  const c=combatant(s,cast,key)
  return c?patch(s,key,{legendary:clamp(used,0,legendaryUses(c,s.fight.lair))||undefined}):s
}
export function setResisted(s:State,cast:Cast,key:string,used:number):State{
  const c=combatant(s,cast,key)
  if(!c)return s
  const next=clamp(used,0,resistUses(c,s.fight.lair)),out=patch(s,key,{resisted:next||undefined})
  return next>(c.unit.resisted??0)?note(out,c.name+' uses Legendary Resistance'):out
}
export function setUsed(s:State,cast:Cast,key:string,name:string,count:number):State{
  const c=combatant(s,cast,key)
  if(!c)return s
  const used={...c.unit.used},before=used[name]??0
  if(count>0)used[name]=count
  else delete used[name]
  const out=patch(s,key,{used:Object.keys(used).length?used:undefined})
  return count>before?note(out,c.name+' uses '+name):count<before?note(out,name+' of '+c.name+' is ready again'):s
}
export const setReacted=(s:State,key:string,reacted:boolean)=>patch(s,key,{reacted:reacted||undefined})

// ---- Who is in the fight
export function addFoes(s:State,cast:Cast,x:Item,count:number):State{
  const foes=withFoes(s.foes,x,count),others=s.fight.units.filter(u=>u.is)
  const {units}=lineUp(foes,s.fight.units)
  const out={...s,foes,fight:{...s.fight,units:[...units as Fighter[],...others]}}
  return s.fight.turn?note(out,(count>1?count+' × ':'')+x.title+' joined'):out
}
/** Changes how many there are of one row of the list. Nought takes the row away. The others keep everything about them. */
export function setCount(s:State,row:number,count:number):State{
  const n=clamp(Math.trunc(count)||0,0,mostFoes)
  if(!s.foes[row]||s.foes[row].count===n)return s
  const foes=s.foes.flatMap((f,i)=>i!==row?[f]:n?[{...f,count:n}]:[]),{id}=s.foes[row]
  // The same creature can stand in two rows, when its page changed in between. They are numbered through, so the later
  // row gets other numbers and has to take its fighters along.
  if(s.foes.filter(f=>f.id===id).length<2)return {...s,foes,fight:withRoster(s.fight,foes)}
  const old=s.foes.map(()=>[] as (Fighter|undefined)[]),{units,kinds}=lineUp(foes,[])
  let at=0
  for(const u of lineUp(s.foes,[]).units){
    while(old[at].length>=s.foes[at].count)at++
    old[at].push(unitOf(s,u.key))
  }
  const mine=n?old:old.filter((_,i)=>i!==row),taken=new Map<Foe,number>()
  const moved=(units as Fighter[]).map((u,i)=>{
    const k=taken.get(kinds[i])??0,was=mine[foes.indexOf(kinds[i])]?.[k]
    taken.set(kinds[i],k+1)
    return was?{...was,key:u.key,name:/ \d+$/.test(was.name)?u.name:was.name}:u
  })
  return {...s,foes,fight:{...s.fight,units:[...moved,...s.fight.units.filter(u=>u.is)]}}
}
export function addHero(s:State,hero:Hero,trackers?:Trackers):State{
  const key=hero.id+'#1',known=unitOf(s,key),absent=(s.fight.absent??[]).filter(id=>id!==hero.id)
  const heroes=trackers&&!s.heroes[hero.id]?{...s.heroes,[hero.id]:trackers}:s.heroes
  const conditions=[trackers?.conditions,trackers?.exhaustion?'Exhaustion '+trackers.exhaustion:''].filter(Boolean).join(', ')
  const unit:Fighter={key,is:'hero',name:hero.name,hp:hero.hp,temp:trackers?.temp??0,initiative:0,conditions,...(hero.limits?{max:hero.max}:{})}
  const units=known?s.fight.units.map(u=>{if(u!==known)return u;const {gone:_gone,...rest}=u;return rest}):[...s.fight.units,unit]
  return {...s,heroes,fight:{...s.fight,units,absent:absent.length?absent:undefined}}
}
/** Not at the table tonight. Before the fight they simply are not in it. */
export function dropHero(s:State,id:string):State{
  const key=id+'#1',absent=[...new Set([...(s.fight.absent??[]),id])]
  if(s.fight.turn)return {...patch(s,key,{gone:true}),fight:{...patch(s,key,{gone:true}).fight,absent}}
  return {...s,fight:{...s.fight,absent,units:s.fight.units.filter(u=>u.key!==key)}}
}
export type Guest={name:string,hp:number,ac?:number,bonus?:number,side:'party'|'foe'}
export function addGuest(s:State,g:Guest,id:string=crypto.randomUUID()):State{
  const unit:Fighter={key:'guest-'+id+'#1',is:'guest',side:g.side,name:g.name.trim()||'Stranger',hp:g.hp,max:g.hp,temp:0,initiative:0,conditions:'',
    ...(g.ac===undefined?{}:{ac:g.ac}),...(g.bonus===undefined?{}:{bonus:g.bonus})}
  const out={...s,fight:{...s.fight,units:[...s.fight.units,unit]}}
  return s.fight.turn?note(out,unit.name+' joined'):out
}
/** Fled, captured or put there by mistake. Their numbers stay, so they can come back. */
export function setGone(s:State,cast:Cast,key:string,gone:boolean):State{
  const c=combatant(s,cast,key)
  if(!c)return s
  const out=patch(s,key,{gone:gone||undefined})
  return note(gone?release(out,c,''):out,c.name+(gone?' left the fight':' is back in the fight'))
}
export type Edit={name?:string,max?:number,ac?:number,note?:string,hp?:number}
/** Changes one fighter for this fight only. The library and the character sheet stay as they are. */
export function editFighter(s:State,cast:Cast,key:string,edit:Edit):State{
  const c=combatant(s,cast,key)
  if(!c)return s
  const change:Partial<Fighter>={}
  if(edit.name!==undefined&&!c.hero&&edit.name.trim()&&edit.name.trim()!==c.name)change.name=edit.name.trim()
  if(edit.ac!==undefined&&edit.ac!==c.ac)change.ac=clamp(Math.trunc(edit.ac),0,99)
  if(edit.note!==undefined)change.note=edit.note.trim()||undefined
  // The maximum of a character with a sheet belongs to the sheet.
  const max=edit.max!==undefined&&!c.hero?.limits?Math.max(1,Math.trunc(edit.max)):undefined
  if(max!==undefined&&max!==c.max)change.max=max
  const out=patch(s,key,change),now=combatant(out,cast,key)!
  if(edit.hp!==undefined){
    const hp=clamp(Math.trunc(edit.hp),0,now.max)
    if(hp===c.hp)return out
    const changed=setVital(out,now,{hp,...(c.hp<=0||hp<=0?{successes:0,failures:0}:{})})
    return hp?changed:release(changed,now,'')
  }
  if(change.max===undefined)return out
  // Someone unhurt stays unhurt. Anyone else keeps the damage they have taken.
  return setVital(out,now,{hp:c.hp>=c.max?max!:c.hp<=0?0:clamp(max!-(c.max-c.hp),1,max!)})
}
export type Toughness='weak'|'average'|'strong'|'roll'
/** Gives every unhurt creature of a kind the least, usual or most hit points, or rolls for each. */
export function toughen(s:State,cast:Cast,id:string,how:Toughness,rng:()=>number=Math.random):State{
  for(const u of s.fight.units){
    const c=combatant(s,cast,u.key)!,formula=c.stats?.hpFormula
    if(c.foe?.id!==id||c.hp<c.max)continue
    const range=bounds(formula)
    const max=how==='average'||!range?c.foe.hp:how==='weak'?range[0]:how==='strong'?range[1]:rollDice(formula,rng)
    s=editFighter(s,cast,u.key,{max:Math.max(1,max)})
  }
  return s
}

/** For a creature whose page names no Hit Points: gives every one of its kind this many. */
export function giveHp(s:State,cast:Cast,id:string,hp:number):State{
  for(const u of s.fight.units)if(foeOf(s,u.key)?.id===id)s=editFighter(s,cast,u.key,{max:hp,hp})
  return s
}
/** Takes their place in the order away, so that they roll again. */
export const unplace=(s:State,keys:string[]):State=>
  ({...s,fight:{...s.fight,units:s.fight.units.map(u=>keys.includes(u.key)?{...u,initiative:0,placed:undefined,tie:undefined}:u)}})
/** Surprise counts for the initiative roll, so an earlier roll no longer holds. */
export const setSurprised=(s:State,keys:string[],surprised:boolean):State=>
  ({...s,fight:{...s.fight,units:unplace(s,keys).fight.units.map(u=>keys.includes(u.key)?{...u,surprised:surprised||undefined}:u)}})
/** Whether the fight is in the lair of one of the creatures, and what the DM's own lair does on initiative 20. */
export function setLair(s:State,cast:Cast,lair:boolean,text=s.fight.lairText??''):State{
  if(lair===!!s.fight.lair&&text.trim()===(s.fight.lairText??'').trim())return s
  const change={lair:lair||undefined,lairText:text.trim()?text:undefined},next=(x:State)=>({...x,fight:{...x.fight,...change}})
  // A lair that is gone in the middle of its own turn hands the turn on.
  return next(s.fight.turn===lairKey&&!hasLair(next(s),cast)?advance(s,cast):s)
}

// ---- The end
export type Summary={rounds:number,defeated:{name:string,count:number}[],xp:number,each:number,fallen:string[],dying:string[],text:string}
export function summary(s:State,cast:Cast):Summary{
  const all=everyone(s,cast),beaten=all.filter(c=>c.foe&&(c.state==='dead'||c.state==='dying')),counts=new Map<string,number>()
  for(const c of beaten)counts.set(c.foe!.name,(counts.get(c.foe!.name)??0)+1)
  const defeated=[...counts].map(([name,count])=>({name,count}))
  const xp=beaten.reduce((n,c)=>n+(s.fight.lair&&c.stats?.xpLair||c.foe!.xp),0)
  const party=all.filter(c=>c.hero&&c.state!=='gone'),each=party.length?Math.floor(xp/party.length):0
  const fallen=all.filter(c=>c.party&&c.state==='dead').map(c=>c.name),dying=all.filter(c=>c.party&&c.state==='dying').map(c=>c.name)
  const rounds=s.fight.round
  const text=[rounds+(rounds===1?' round':' rounds'),defeated.length?'Defeated: '+defeated.map(d=>(d.count>1?d.count+' × ':'')+d.name).join(', '):'Nobody was defeated',
    xp?xp.toLocaleString('en-GB')+' XP'+(each?', '+each.toLocaleString('en-GB')+' each':''):'',fallen.length?'Fallen: '+fallen.join(', '):''].filter(Boolean).join('. ')+'.'
  return {rounds,defeated,xp,each,fallen,dying,text}
}
export function finish(s:State):State{
  const {turn:last,...fight}=note(s,'The fight ends').fight
  return {...s,fight:{...fight,ended:true,last}}
}
/** Everyone at full strength again, without a place in the order. Characters keep the hit points they have. */
export function again(s:State):State{
  const units=s.fight.units.map((u):Fighter=>({
    key:u.key,name:u.name,hp:u.is==='hero'?u.hp:u.max??foeOf(s,u.key)?.hp??u.hp,temp:u.is==='hero'?u.temp:0,initiative:0,conditions:u.is==='hero'?u.conditions:'',
    ...(u.is?{is:u.is}:{}),...(u.side?{side:u.side}:{}),...(u.max===undefined?{}:{max:u.max}),...(u.ac===undefined?{}:{ac:u.ac}),
    ...(u.bonus===undefined?{}:{bonus:u.bonus}),...(u.note?{note:u.note}:{}),
    // Without a sheet these marks are all that tells a dead character from a dying one.
    ...(u.is==='hero'&&u.successes?{successes:u.successes}:{}),...(u.is==='hero'&&u.failures?{failures:u.failures}:{})}))
  const {turn:_t,ended:_e,log:_l,last:_last,...fight}=s.fight
  return {...s,fight:{...fight,round:1,units}}
}
