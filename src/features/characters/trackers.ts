// What changes at the table: hit points, spell slots, Hit Dice, death saves and counters.
// Pure functions: they return new values and never touch the page. Rules: SRD 5.2.1, playing the game.
import {revise} from '../../core/journal.ts'
import type {VaultRecord as Row} from '../../sync/vault.ts'
import {custom} from '../library/data.ts'
import {classFacts,type derive} from './engine.ts'
import type {Hero} from './draft.ts'
import {resourcesOf,type Resource} from './resources.ts'

export type Reset='none'|'short'|'long'
/** `regain` comes back on a Short Rest when that does not bring back all. An id that starts with `res:` belongs to a class,
 * species or feat, and its name and maximum follow the level.
 * `field` is the workbench field the counter came from. `text` is a value that is not a number. */
export type Counter={id:string,name:string,current:number,max:number|null,reset:Reset,regain?:number,field?:string,text?:string}
export type Trackers={
  // null means full, as an empty "Current HP" always has.
  hp:number|null,temp:number,conditions:string,
  slots:number[],pact:number,dice:Record<string,number>,
  successes:number,failures:number,inspired:boolean,exhaustion:number,counters:Counter[]
}
export type Limits={hp:number,slots:number[],pact:number,pactLevel:number,dice:Record<string,number>,resources?:Resource[],
  /** A Ranger of level 10 loses a level of Exhaustion on a Short Rest too. */ tireless?:boolean}

export const conditionNames=['Blinded','Charmed','Deafened','Frightened','Grappled','Incapacitated','Invisible','Paralyzed',
  'Petrified','Poisoned','Prone','Restrained','Stunned','Unconscious']
/** Every condition the tracker offers: the rules' own, then the campaign's. `id` opens a homebrew entry.
 * A sheet stores conditions as one line with commas, so a comma inside a name has to go. */
export function conditionChoices(rows:Row[]):{name:string,id?:string}[]{
  const all:{name:string,id?:string}[]=conditionNames.map(name=>({name}))
  const taken=new Set(conditionNames.map(name=>name.toLowerCase()))
  for(const row of rows){
    if(row.kind!=='Homebrew'||custom(row).group!=='conditions')continue
    const name=row.title.replace(/\s*,\s*/g,' ').trim(),key=name.toLowerCase()
    if(name&&!taken.has(key))all.push({name,id:row.id})
    taken.add(key)
  }
  return all
}
// The workbench's own fields that have no rule behind them. They become counters.
const ownFields=['AP','Ascension']

const clamp=(n:number,min:number,max:number)=>Math.max(min,Math.min(max,n))
const whole=(v:unknown,max=99999)=>{
  const n=typeof v==='number'?v:typeof v==='string'&&v.trim()?Number(v):0
  return Number.isFinite(n)?clamp(Math.trunc(n),0,max):0
}
const words=(list:string)=>list.split(',').map(s=>s.trim()).filter(Boolean)
const text=(v:unknown)=>typeof v==='string'||typeof v==='number'?String(v):''

export function hitDice(levels:string[]){
  const pool:Record<string,number>={}
  for(const name of levels){
    const key='d'+(classFacts(name)?.die??8)
    pool[key]=(pool[key]||0)+1
  }
  return pool
}

export function limits(hero:Hero,d:ReturnType<typeof derive>):Limits{
  const pact=/^(\d+) × level (\d+)/.exec(d.pact)
  return {hp:d.hp,slots:d.slots,pact:Number(pact?.[1]||0),pactLevel:Number(pact?.[2]||0),dice:hitDice(hero.levels),
    resources:resourcesOf(hero,d),tireless:hero.levels.filter(l=>l==='Ranger').length>=10}
}

const pools=(max:Limits)=>Object.entries(max.dice).sort(([a],[b])=>+b.slice(1)-+a.slice(1))
/** The Hit Dice still available, as the sheet's own text field has always held them. */
export const diceLeft=(t:Trackers,max:Limits)=>
  pools(max).map(([die,n])=>Math.max(0,n-(t.dice[die]||0))+die).join(' + ')

// "3", "3/5" or "3d10 + 1d8" written by hand. Anything else is a note, not a number of dice.
export function readDice(value:string,max:Limits):Record<string,number>|undefined{
  const all=pools(max),clean=value.trim().toLowerCase()
  const plain=/^(\d+)(?:\s*\/\s*\d+)?$/.exec(clean)
  if(plain&&all.length===1)return {[all[0][0]]:clamp(all[0][1]-Number(plain[1]),0,all[0][1])}
  const parts=clean.split(/\s*[+,]\s*/).map(p=>/^(\d+)(d\d+)$/.exec(p))
  if(!clean||parts.some(p=>!p||!Object.hasOwn(max.dice,p[2])))return
  return Object.fromEntries(parts.map(p=>[p![2],clamp(max.dice[p![2]]-Number(p![1]),0,max.dice[p![2]])]))
}

export function counterFrom(name:string,value:string):Counter{
  const match=/^\s*(\d{1,6})(?:\s*\/\s*(\d{1,6}))?\s*$/.exec(value)
  const base={id:'field:'+name,name,reset:'none' as Reset,field:name}
  if(match)return {...base,current:Number(match[1]),max:match[2]?Number(match[2]):null}
  return {...base,current:0,max:null,...(value.trim()?{text:value}:{})}
}

function readCounter(raw:any):Counter|undefined{
  if(!raw||typeof raw.id!=='string'||typeof raw.name!=='string')return
  return {
    id:raw.id,name:raw.name,current:whole(raw.current),max:raw.max===null||raw.max===undefined?null:whole(raw.max),
    reset:['short','long'].includes(raw.reset)?raw.reset:'none',
    ...(typeof raw.field==='string'?{field:raw.field}:{}),...(typeof raw.text==='string'?{text:raw.text}:{})
  }
}

export const isResource=(c:Counter)=>c.id.startsWith('res:')
/** The counters of the class first, then the DM's own. What was spent stays spent when the maximum changes. */
function withResources(kept:Counter[],resources:Resource[]=[]):Counter[]{
  const plain=(name:string)=>name.trim().toLowerCase().replace(/ \(d\d+\)$| · [^·]+$/,'')
  const own=kept.filter(c=>!isResource(c)),taken=new Set(own.map(c=>plain(c.name)))
  // A counter the DM made by hand under the same name goes first.
  return [...resources.filter(r=>!taken.has(plain(r.name))).map(r=>{
    const before=kept.find(c=>c.id===r.id),spent=before?Math.max(0,(before.max??r.max)-before.current):0
    return {id:r.id,name:r.name,max:r.max,reset:r.reset as Reset,current:Math.max(0,r.max-spent),...(r.regain?{regain:r.regain}:{})}
  }),...own]
}

type Fields=Record<string,unknown>
type Stored=Partial<Record<keyof Trackers,any>>&{schema?:number,diceText?:string,burst?:{at:string,revision:number}}
const storedOf=(fields:Fields):Stored|undefined=>
  fields.trackers&&typeof fields.trackers==='object'?fields.trackers as Stored:undefined

const isYes=(v:unknown)=>!['','0','no','none','false','nee'].includes(text(v).trim().toLowerCase())

// First use: take over what the workbench sheet already says.
function seed(fields:Fields,max:Limits):Stored{
  const spent=Array.from({length:9},(_,i)=>whole(fields['Spent '+(i+1)],99))
  const pactSlot=max.pactLevel-1
  const onlyPact=max.pact>0&&!max.slots[pactSlot]
  const pact=onlyPact?spent[pactSlot]:0
  if(onlyPact)spent[pactSlot]=0
  return {
    slots:spent,pact,successes:fields['Death successes'],failures:fields['Death failures'],
    inspired:isYes(fields.Inspiration),
    counters:ownFields.filter(k=>k in fields).map(k=>counterFrom(k,text(fields[k])))
  }
}

export function readTrackers(row:Row|undefined,hero:Hero,max:Limits):Trackers{
  const fields=row?.fields??{},known=storedOf(fields),s=known??seed(fields,max)
  const typedDice=hero.hitDice!==(known?.diceText??'')?readDice(hero.hitDice,max):undefined
  const dice=typedDice??Object.fromEntries(Object.keys(max.dice).map(k=>[k,whole(s.dice?.[k],20)]))
  const counters=Array.isArray(s.counters)?s.counters:[]
  return {
    hp:hero.current.trim()&&Number.isFinite(+hero.current)?whole(hero.current):null,
    temp:whole(hero.temporary||(known?'':fields['Temp HP'])),
    conditions:hero.conditions||(known?'':text(fields.Conditions)),
    slots:Array.from({length:9},(_,i)=>whole(s.slots?.[i],99)),pact:whole(s.pact,99),dice,
    successes:whole(s.successes,3),failures:whole(s.failures,3),inspired:s.inspired===true,
    exhaustion:whole(s.exhaustion,6),
    counters:withResources(counters.slice(0,120).map(readCounter).filter(c=>c!==undefined),max.resources)
  }
}

export const hitPoints=(t:Trackers,max:Limits)=>t.hp??max.hp

function setHp(t:Trackers,max:Limits,n:number):Trackers{
  const now=hitPoints(t,max),next=clamp(n,0,Math.max(now,max.hp))
  // Regaining any hit points clears the death saves.
  const saved=now===0&&next>0?{successes:0,failures:0}:{}
  return {...t,...saved,hp:next===max.hp?null:next}
}
export const heal=(t:Trackers,max:Limits,n:number)=>setHp(t,max,Math.max(hitPoints(t,max),Math.min(max.hp,hitPoints(t,max)+n)))
export function damage(t:Trackers,max:Limits,n:number){
  const soaked=Math.min(t.temp,n)
  const left=hitPoints(t,max)-(n-soaked),next=setHp({...t,temp:t.temp-soaked},max,left)
  // Damage that goes past 0 by the whole maximum kills at once.
  return left<=-max.hp?{...next,failures:3}:next
}

export const hasCondition=(t:Trackers,name:string)=>words(t.conditions).some(w=>w.toLowerCase()===name.toLowerCase())
export function toggleCondition(t:Trackers,name:string):Trackers{
  const rest=words(t.conditions).filter(w=>w.toLowerCase()!==name.toLowerCase())
  return {...t,conditions:(hasCondition(t,name)?rest:[...rest,name]).join(', ')}
}

/** Pips show what is left. Tapping a full one spends a slot, tapping an empty one brings a slot back. */
export function togglePip(spent:number,max:number,index:number){
  const used=Math.min(spent,max)
  return clamp(index<max-used?used+1:used-1,0,max)
}
export const setSlot=(t:Trackers,level:number,spent:number)=>({...t,slots:t.slots.map((n,i)=>i===level?spent:n)})

export const setCounter=(t:Trackers,id:string,patch:Partial<Counter>):Trackers=>
  ({...t,counters:t.counters.map(c=>c.id===id?{...c,...patch}:c)})
export const stepCounter=(t:Trackers,id:string,by:number):Trackers=>
  ({...t,counters:t.counters.map(c=>c.id===id?{...c,current:clamp(c.current+by,0,c.max===null?999999:Math.max(c.max,c.current))}:c)})

export type Rest={kind:'short'|'long',next:Trackers,changes:string[],problem:string}
const awake='A rest needs at least 1 Hit Point to start.'

function describe(before:Trackers,after:Trackers,max:Limits){
  const out:string[]=[]
  const say=(label:string,a:unknown,b:unknown)=>{if(a!==b)out.push(label+' '+a+' → '+b)}
  say('Hit Points',hitPoints(before,max),hitPoints(after,max))
  say('Temporary Hit Points',before.temp,after.temp)
  const left=(spent:number,n:number)=>Math.max(0,n-spent)
  for(const [die,n] of pools(max))say('Hit Dice '+die,left(before.dice[die]||0,n),left(after.dice[die]||0,n))
  max.slots.forEach((n,i)=>say('Level '+(i+1)+' slots',left(before.slots[i],n),left(after.slots[i],n)))
  say('Pact Magic slots',left(before.pact,max.pact),left(after.pact,max.pact))
  say('Exhaustion',before.exhaustion,after.exhaustion)
  if(before.successes+before.failures&&!(after.successes+after.failures))out.push('Death saves cleared')
  if(!before.inspired&&after.inspired)out.push('Heroic Inspiration gained (Human, Resourceful)')
  after.counters.forEach((c,i)=>say(c.name,before.counters[i].current,c.current))
  return out
}
const renew=(t:Trackers,resets:Reset[])=>t.counters.map(c=>resets.includes(c.reset)?{...c,current:c.max??0}:
  // Rage, Channel Divinity and their like bring back one use on a Short Rest.
  c.regain?{...c,current:Math.max(c.current,Math.min(c.max??0,c.current+c.regain))}:c)

/** One hour. Hit Dice are spent by choice, `healed` is what they brought back. */
export function shortRest(t:Trackers,max:Limits,spend:Record<string,number>={},healed=0):Rest{
  const dice={...t.dice}
  for(const [die,n] of pools(max))dice[die]=clamp((dice[die]||0)+whole(spend[die],20),0,Math.max(n,dice[die]||0))
  const next={...heal(t,max,whole(healed)),dice,pact:0,counters:renew(t,['short']),
    exhaustion:Math.max(0,t.exhaustion-(max.tireless?1:0))}
  return {kind:'short',next,changes:describe(t,next,max),problem:hitPoints(t,max)?'':awake}
}

/** Eight hours. In the 2024 rules every spent Hit Die comes back and one level of Exhaustion goes. */
export function longRest(t:Trackers,max:Limits,species=''):Rest{
  const next:Trackers={
    ...t,hp:null,temp:0,slots:t.slots.map(()=>0),pact:0,dice:{},successes:0,failures:0,
    exhaustion:Math.max(0,t.exhaustion-1),inspired:t.inspired||species==='Human',counters:renew(t,['short','long'])
  }
  return {kind:'long',next,changes:describe(t,next,max),problem:hitPoints(t,max)?'':awake}
}

/** Rolls Hit Dice: each brings back its roll plus the Constitution modifier, and never less than 1. */
export function rollDice(spend:Record<string,number>,con:number,rng=Math.random){
  return Object.entries(spend).reduce((sum,[die,n])=>{
    for(let i=0;i<n;i++)sum+=Math.max(1,1+Math.floor(rng()*Number(die.slice(1)))+con)
    return sum
  },0)
}

// Taps within this time count as one change in the version history.
export const burstMinutes=10
// Older versions that differ only in tracker values give way, so real edits stay in the history of twelve.
const trackerVersions=2

/** True for a version that changed nothing but tracker values compared with the version before it. */
export function isTrackerVersion(v:Pick<Row,'fields'|'revision'>){
  return storedOf(v.fields??{})?.burst?.revision===v.revision
}

// A tracker version may only go while an older version, with the same text and choices, stays below it.
function thin(history:Row[]){
  let kept=0
  return history.filter((v,i)=>!isTrackerVersion(v)||i===history.length-1||++kept<=trackerVersions).slice(0,12)
}

// Workbench fields the entry still shows are kept in step, so the entry never contradicts the sheet.
function mirrored(fields:Fields,t:Trackers,max:Limits):Fields{
  const values:Fields={
    'Temp HP':t.temp,'Death successes':t.successes,'Death failures':t.failures,
    ...Object.fromEntries(t.slots.map((n,i)=>['Spent '+(i+1),n]))
  }
  if(t.pact&&!max.slots[max.pactLevel-1])values['Spent '+max.pactLevel]=t.pact
  const out:Fields={...fields,'Current HP':hitPoints(t,max)}
  for(const [k,v] of Object.entries(values))if(k in fields&&whole(fields[k])!==v)out[k]=String(v)
  if('Inspiration' in fields&&isYes(fields.Inspiration)!==t.inspired)out.Inspiration=t.inspired?'1':'0'
  if('Conditions' in fields)out.Conditions=t.conditions
  for(const c of t.counters)if(c.field&&c.field in fields){
    out[c.field]=c.text??(c.max===null?String(c.current):c.current+' / '+c.max)
  }
  return out
}

/** What is kept in `fields.trackers`. Hit points, temporary hit points and conditions stay on the sheet itself. */
export function storedTrackers({hp,temp,conditions,...rest}:Trackers){
  return {schema:1,...rest}
}

/** The entry with new tracker values. Changes shortly after one another share one entry in its history. */
export function recordTrackers(row:Row,t:Trackers,max:Limits,now=new Date()):Row{
  const previous=storedOf(row.fields)?.burst
  const since=now.getTime()-Date.parse(previous?.at??'')
  const running=isTrackerVersion(row)&&since>=0&&since<burstMinutes*60000
  const old=row.fields.hero as Hero,{hp,temp,conditions}=t
  // A remark in the Hit Dice field is the DM's own text and stays there.
  const remark=old.hitDice!==(storedOf(row.fields)?.diceText??'')&&!!old.hitDice.trim()&&!readDice(old.hitDice,max)
  const diceText=!remark&&Object.values(t.dice).some(Boolean)?diceLeft(t,max):''
  const hero={
    ...old,current:hp===null?'':String(hp),temporary:temp?String(temp):'',conditions,hitDice:remark?old.hitDice:diceText
  }
  const next=revise(row,{})
  const {history=[],...last}=row
  next.history=running?history as Row[]:thin([last as Row,...history as Row[]])
  next.updatedAt=now.toISOString()
  next.fields={
    ...mirrored(row.fields,t,max),hero,
    trackers:{...storedTrackers(t),diceText,burst:{at:running?previous!.at:next.updatedAt,revision:next.revision}}
  }
  return next
}
