// Between the vault and a fight: who can take part, how a stored fight opens, and what is written back.
// Pure functions. Opening a fight never changes an entry.
import {revise} from '../../core/journal.ts'
import type {VaultRecord as Row} from '../../sync/vault.ts'
import {fightOf,lineUp,type Unit} from '../campaign/encounter.ts'
import {dossier,foes as foesOf} from '../campaign/engine.ts'
import {read} from '../characters/draft.ts'
import {derive} from '../characters/engine.ts'
import {rosterRows} from '../characters/roster.ts'
import {absentOf,inPlay,tonight} from '../session/plan.ts'
import {burstMinutes,hitPoints,limits,readTrackers,recordTrackers,type Trackers} from '../characters/trackers.ts'
import {summary} from '../characters/ui.ts'
import {addHero,idOf,type Cast,type Fight,type Fighter,type Hero,type State} from './model.ts'
import {statsOf} from './stats.ts'

type Fields=Record<string,unknown>
const isPlain=(v:unknown):v is Fields=>!!v&&typeof v==='object'&&!Array.isArray(v)

// ---- Who can take part
// The first number of "16 (chain shirt)", from the first of these fields that has one.
function numberIn(fields:Fields,names:string[]){
  const keys=Object.keys(fields)
  for(const name of names){
    const key=keys.find(k=>k.toLowerCase()===name)
    const match=key===undefined?null:/^\s*([+-]?\d{1,5})(?!\d)/.exec(String(fields[key]??''))
    if(match)return Number(match[1])
  }
}
function levelIn(fields:Fields){
  const parts=String(fields['Class and levels']??'').match(/\d+/g)??[]
  const level=numberIn(fields,['level'])??parts.reduce((n,x)=>n+Number(x),0)
  return level>=1&&level<=20?level:undefined
}
// A journal entry without a sheet, or with one that cannot be read, says what it can.
function plainHero(row:Row):Hero{
  const fields:Fields={...dossier(row),...row.fields}
  const now=numberIn(fields,['current hp','hp','hit points']),most=numberIn(fields,['max hp','hp','hit points'])
  const max=Math.max(1,most??now??1),level=levelIn(fields),ac=numberIn(fields,['ac','armor class','armour class'])
  return {
    id:row.id,name:row.title,max,hp:Math.max(0,now??max),bonus:numberIn(fields,['initiative bonus','initiative'])??0,
    ...(ac===undefined?{}:{ac}),...(level===undefined?{}:{level})
  }
}
// The trackers as they were read with each hero. The entry of someone who joins later is not at hand any more.
const sheets=new WeakMap<Hero,Trackers>()
function sheetHero(row:Row):Hero{
  const h=read(row.fields.hero),d=derive(h),max=limits(h,d),t=readTrackers(row,h,max)
  const hero:Hero={id:row.id,name:row.title,limits:max,max:max.hp,hp:hitPoints(t,max),ac:d.ac,bonus:d.initiative,level:d.level,
    saves:d.saves,passive:d.passive,dc:d.dc,about:summary(h)}
  sheets.set(hero,t)
  return hero
}
function heroOf(row:Row):Hero{
  if(row.fields.hero)try{return sheetHero(row)}catch{/* A damaged sheet fights with what the entry itself says. */}
  return plainHero(row)
}
/** Everyone the journal knows who can join. Homebrew must be registered first (see `registerHomebrew`). */
export const castOf=(rows:Row[]):Cast=>
  ({heroes:new Map(rosterRows(rows).map(r=>[r.id,heroOf(r)])),stats:foe=>statsOf(String(foe.actions))})
/** The trackers of a character with a sheet that can be read. */
export function trackersOf(row:Row,cast:Cast):Trackers|undefined{
  const max=cast.heroes.get(row.id)?.limits
  if(max)try{return readTrackers(row,read(row.fields.hero),max)}catch{/* No sheet to keep hit points on. */}
}
/** The trackers this character had when the cast was made. */
export function sheetOf(cast:Cast,id:string):Trackers|undefined{
  const hero=cast.heroes.get(id)
  return hero&&sheets.get(hero)
}

// ---- What a fight may change on a character sheet. Spell slots, Hit Dice and counters belong to the sheet alone.
export type Vital=Pick<Trackers,'hp'|'temp'|'conditions'|'successes'|'failures'|'exhaustion'>
export const vitalOf=({hp,temp,conditions,successes,failures,exhaustion}:Vital):Vital=>
  ({hp,temp,conditions,successes,failures,exhaustion})
/** The character with these hit points and conditions, and everything else as the entry has it now.
 * Undefined when there is no sheet that can take them. */
export function withVital(row:Row,vital:Vital,now=new Date()):Row|undefined{
  try{
    const hero=read(row.fields.hero),max=limits(hero,derive(hero)),raw=row.fields.hero as Fields
    // Imported sheets may lack this field, and writing trackers needs it.
    const whole=typeof raw.hitDice==='string'?row:{...row,fields:{...row.fields,hero:{...raw,hitDice:''}}}
    return recordTrackers(whole,{...readTrackers(row,hero,max),...vitalOf(vital)},max,now)
  }catch{/* The fight still holds these numbers itself. */}
}

// ---- Opening
const numeric=(v:unknown,otherwise=0)=>Number.isFinite(Number(v??NaN))?Number(v):otherwise
function readUnit(u:Fighter):Fighter{
  return {...u,name:String(u.name??''),hp:numeric(u.hp),temp:numeric(u.temp),initiative:numeric(u.initiative),conditions:String(u.conditions??'')}
}
function readFight(row:Row,rows:Row[]):Fight{
  const raw=isPlain(row.fields.fight)?structuredClone(row.fields.fight):{}
  const fight={...raw,...fightOf(row,rows)} as Fight&{burst?:unknown}
  delete fight.burst
  fight.round=Math.max(1,Math.trunc(numeric(fight.round,1)))
  fight.units=(fight.units as Fighter[]).filter(u=>typeof u.key==='string').map(readUnit)
  if(fight.absent)fight.absent=Array.isArray(fight.absent)?fight.absent.filter(x=>typeof x==='string'):undefined
  if(fight.log)fight.log=Array.isArray(fight.log)?fight.log.filter(l=>typeof l?.text==='string'):undefined
  if(fight.turn!==undefined&&typeof fight.turn!=='string')delete fight.turn
  return fight
}
// Who was missing in the last fight is probably missing now too.
function lastAbsent(row:Row,rows:Row[]):string[]{
  // The plan of tonight knows it better, as soon as somebody was ticked off or it has begun.
  const evening=tonight(rows)
  if(evening&&(inPlay(evening)||absentOf(evening).length))return absentOf(evening)
  const others=rows.filter(r=>r.kind==='Prep'&&r.id!==row.id&&isPlain(r.fields.fight))
  const last=others.sort((a,b)=>b.updatedAt.localeCompare(a.updatedAt))[0]?.fields.fight as Fight|undefined
  return Array.isArray(last?.absent)?last.absent.filter(id=>typeof id==='string'):[]
}
// The fighter repeats what the sheet says. It is all that is left when the character is deleted.
function mirrored(u:Fighter,hero:Hero,t:Trackers):Fighter{
  const conditions=[t.conditions,t.exhaustion?'Exhaustion '+t.exhaustion:''].filter(Boolean).join(', ')
  const marks=t.successes||t.failures||u.successes||u.failures?{successes:t.successes,failures:t.failures}:{}
  return {...u,hp:hitPoints(t,hero.limits!),max:hero.max,temp:t.temp,conditions,...marks}
}
/** The fight of an entry, ready to play. The entry itself stays as it is. */
export function openState(row:Row,rows:Row[],cast:Cast):State{
  const fight=readFight(row,rows),foes=structuredClone(foesOf(row))
  if(!fight.absent&&!fight.turn&&!fight.ended&&fight.round<=1){
    // Someone who already has a place in this fight is here.
    const absent=lastAbsent(row,rows).filter(id=>!fight.units.some(u=>u.key===id+'#1'))
    if(absent.length)fight.absent=absent
  }
  const {units}=lineUp(foes,fight.units.filter(u=>!u.is) as Unit[])
  let state:State={foes,heroes:{},fight:{...fight,units:[...units as Fighter[],...fight.units.filter(u=>u.is)]}}
  const known=new Map(rows.map(r=>[r.id,r])),absent=new Set(fight.absent)
  if(!fight.turn&&!fight.ended)for(const r of rows){
    const hero=r.kind==='Characters'&&!absent.has(r.id)?cast.heroes.get(r.id):undefined
    if(hero&&!state.fight.units.some(u=>u.key===r.id+'#1'))state=addHero(state,hero,trackersOf(r,cast))
  }
  const heroes:Record<string,Trackers>={}
  const present=state.fight.units.map(u=>{
    const id=idOf(u.key),hero=u.is==='hero'?cast.heroes.get(id):undefined
    if(!hero)return u
    const trackers=hero.limits&&known.has(id)?trackersOf(known.get(id)!,cast):undefined
    if(trackers)heroes[id]=trackers
    const named={...u,name:hero.name}
    // The numbers of a finished fight stay what they were at its end.
    return trackers&&!fight.ended?mirrored(named,hero,trackers):named
  })
  return {...state,heroes,fight:{...state.fight,units:present}}
}

// ---- Writing back
type Burst={at:string,revision:number}
const burstOf=(fields?:Fields)=>(fields?.fight as {burst?:Burst}|undefined)?.burst
/** True for a version that changed nothing but the fight compared with the version before it. */
export const isFightVersion=(v:Pick<Row,'fields'|'revision'>)=>burstOf(v.fields)?.revision===v.revision
// The history holds twelve versions. Fights get at most two of them, and only places that no real edit needs.
// The oldest version always counts as an edit: nothing below it holds its text.
function thin(history:Row[]){
  const plays=(v:Row,i:number)=>isFightVersion(v)&&i<history.length-1
  let room=Math.min(2,Math.max(0,12-history.filter((v,i)=>!plays(v,i)).length))
  return history.filter((v,i)=>!plays(v,i)||room-->0).slice(0,12)
}
function partyOf(state:State,cast:Cast){
  const {units,absent=[],party}=state.fight
  const levels=units.filter(u=>u.is==='hero'&&!absent.includes(idOf(u.key))).map(u=>cast.heroes.get(idOf(u.key))?.level)
  return levels.length&&levels.every(n=>n!==undefined)?levels.join(', '):party
}
/** The entry with this fight in it. Changes shortly after one another share one entry in its history. */
export function recordFight(row:Row,state:State,cast:Cast,now=new Date()):Row{
  const previous=burstOf(row.fields),since=now.getTime()-Date.parse(previous?.at??'')
  const running=isFightVersion(row)&&since>=0&&since<burstMinutes*60000
  const next=revise(row,{}),{history=[],...last}=row
  next.history=running?history as Row[]:thin([last as Row,...history as Row[]])
  next.updatedAt=now.toISOString()
  const burst:Burst={at:running?previous!.at:next.updatedAt,revision:next.revision}
  // An encounter that is fought again is not done any more.
  const again=row.fields.done&&!state.fight.ended?{done:false}:{}
  next.fields={...row.fields,...again,foes:state.foes,fight:{...state.fight,party:partyOf(state,cast),burst}}
  return next
}
