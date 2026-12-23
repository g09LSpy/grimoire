// Makes up a person, one field at a time or all at once. Pure: chance and the entries of the campaign come from outside.
import type {VaultRecord as Row} from '../../sync/vault.ts'
import {plates,type Plate} from '../../ui/art.ts'
import {roll,type Library} from '../tables/roll.ts'
import {starters} from '../tables/starter.ts'
import {newBond,type Bond} from './bonds.ts'
import {familyTable,nameTable,species} from './names.ts'
import {callingTable,trades,traitTables} from './words.ts'

export const keys=['name','species','who','age','calling','look','habit','voice','words','motive','secret','stats','face'] as const
export type Key=typeof keys[number]
export type Values=Record<Key,string>
export type Draft={
  values:Values,locks:Key[],bonds:Bond[],
  /** Where they are met. Empty means anywhere. */ where:string,
  /** What kind of work the calling is. */ trade:string,
  /** What the DM wrote here by hand. */ typed?:Key[],
  /** An entry that is being filled in, and what it held. */ from?:string,base?:Values
}
export const pronouns=['she/her','he/him','they/them']
export const ages=['Young','Middle-aged','Old']
const ageOf:Record<string,string>={young:'Young',grown:'Middle-aged',old:'Old'}
/** The DM's own picture, by the id of its attachment. */
export const ownFace=(imageId:string)=>'own:'+imageId
export const ownId=(face:string)=>face.startsWith('own:')?face.slice(4):undefined

export type Chance={
  library:Library,rows:Row[],/** Species of the DM's own homebrew. */ homebrew?:string[],
  /** What came up lately, by table, so that it does not come again soon. */ recent?:Map<string,string[]>,rng?:()=>number
}
const dice=(c:Chance)=>c.rng??Math.random
function weighted<T>(c:Chance,list:[T,number][]):T|undefined{
  let at=dice(c)()*list.reduce((n,[,w])=>n+w,0)
  return (list.find(([,w])=>(at-=w)<0)??list.at(-1))?.[0]
}
const remember=(c:Chance,key:string,value:string,most:number)=>{
  if(c.recent)c.recent.set(key,[value,...c.recent.get(key)??[]].slice(0,most))
}
/** A line of a table: the DM's own table of that name, or else the one that comes with the app. */
function draw(c:Chance,title:string,now='',most=12):string{
  const own=c.library.title(title),built=starters.find(s=>s.title===title),old=new Set([now,...c.recent?.get(title)??[]])
  let last=''
  for(const source of [own,own===built?undefined:built]){
    if(!source)continue
    // In a short table everything has been seen before long. Then only the value that stands there now is avoided.
    for(let tries=0;tries<24;tries++){
      const text=roll(source,c.library,dice(c)).text.trim()
      if(!text)break
      if(text!==now)last=text
      if(tries<16?!old.has(text):text!==now){remember(c,title,text,most);return text}
    }
    if(last)return last
  }
  return now
}

const common:Record<string,number>={Human:40,Elf:12,Dwarf:12,Halfling:12,Gnome:6,Orc:6,Tiefling:4,Goliath:4,Dragonborn:4,Goblin:2}
function newSpecies(c:Chance,now:string){
  const list=species.map((s):[string,number]=>[s,common[s]]),own=(c.homebrew??[]).filter(s=>!species.includes(s))
  return weighted(c,[...list,...own.map((s):[string,number]=>[s,12/own.length])].filter(([s])=>s!==now))!
}
const kindOf=(v:Values)=>species.find(s=>s.toLowerCase()===v.species.trim().toLowerCase())
function newName(c:Chance,v:Values){
  const own=c.library.title(v.species.trim()+' name')
  if(own)return draw(c,own.title,v.name)
  const kind=kindOf(v)??'Human',she=v.who.startsWith('she')||!v.who.startsWith('he')&&dice(c)()<.5
  const first=draw(c,nameTable(kind,she?'she':'he')),family=dice(c)()<(kind==='Goblin'?.4:.85)
  return family?first+' '+draw(c,familyTable(kind)):first
}
const statBlocks:Record<string,[string,number][]>={
  market:[['Commoner',5],['Spy',1]],inn:[['Commoner',4],['Tough',1]],craft:[['Commoner',5],['Tough',1]],farm:[['Commoner',5],['Scout',1]],
  road:[['Commoner',2],['Scout',2],['Bandit',1]],water:[['Commoner',2],['Pirate',2],['Pirate Captain',.4]],court:[['Noble',4],['Commoner',2],['Spy',1],['Knight',.6]],
  temple:[['Priest Acolyte',4],['Priest',2],['Cultist',.5]],guard:[['Guard',5],['Warrior Infantry',2],['Warrior Veteran',1],['Guard Captain',1]],
  scholar:[['Commoner',4],['Mage',1]],underworld:[['Bandit',3],['Spy',2],['Tough',2],['Bandit Captain',.6],['Assassin',.2]],wild:[['Scout',4],['Commoner',2],['Druid',1]]}
const newStats=(c:Chance,d:Draft)=>weighted(c,(statBlocks[d.trade]??[['Commoner',4],['Scout',1],['Tough',1]] as [string,number][]).filter(([s])=>s!==d.values.stats))!

// ---- Faces
export const faces=plates.filter(p=>p.sitter)
export const faceOf=(id:string):Plate|undefined=>faces.find(p=>p.id===id)
/** How well a picture suits somebody. 0 means another species, or plainly somebody else. */
export function suits(p:Plate,d:Draft,strictAge=false):number{
  const s=p.sitter!,{species:kind,who,age}=d.values
  if(s.child||!s.species.includes(kind.trim().toLowerCase()))return 0
  if(s.who!=='any'&&!who.startsWith('they')&&who&&!who.startsWith(s.who+'/'))return 0
  const sameAge=ageOf[s.age]===age
  if(strictAge&&!sameAge)return 0
  return (s.trades.includes(d.trade)?6:1)*(sameAge?3:1)
}
export function newFace(c:Chance,d:Draft,strictAge=false):string{
  const worn=new Set(c.rows.map(r=>(r.fields.face as {plate?:unknown}|undefined)?.plate)),recent=c.recent?.get('face')??[]
  const score=(p:Plate)=>p.id===d.values.face?0:suits(p,d,strictAge)*(worn.has(p.id)?.12:1)*(recent.includes(p.id)?.12:1)
  const list=faces.map((p):[string,number]=>[p.id,score(p)]).filter(([,w])=>w>0)
  if(!list.length){
    // Only this one fits, or none of this age does.
    if(strictAge)return newFace(c,d)
    const now=faceOf(d.values.face)
    return now&&suits(now,d)?now.id:''
  }
  const id=weighted(c,list)!
  remember(c,'face',id,30)
  return id
}

// ---- The whole person
const tradeIds=trades.map(([id])=>id)
const empty=():Values=>Object.fromEntries(keys.map(k=>[k,''])) as Values
/** What kind of work a calling is, when it stands in one of the tables. */
export function tradeOf(library:Library,calling:string){
  const wanted=calling.trim().toLowerCase()
  return wanted?tradeIds.find(t=>library.title(callingTable(t))?.body?.toLowerCase().split('\n').some(l=>l.trim()===wanted))??'':''
}
export const blankDraft=(where=''):Draft=>({values:empty(),locks:[],bonds:[],where,trade:''})

function set(c:Chance,d:Draft,key:Key){
  const v=d.values
  switch(key){
    case 'species':v.species=newSpecies(c,v.species);break
    case 'who':v.who=weighted(c,([[pronouns[0],46],[pronouns[1],46],[pronouns[2],8]] as [string,number][]).filter(([x])=>x!==v.who))!;break
    case 'age':v.age=weighted(c,([['Young',3],['Middle-aged',5],['Old',2]] as [string,number][]).filter(([x])=>x!==v.age))!;break
    case 'calling':
      d.trade=d.where||weighted(c,tradeIds.map((t):[string,number]=>[t,1]))!
      v.calling=draw(c,callingTable(d.trade),v.calling)
      break
    case 'name':{
      // Two people of one name would make every link to them unclear.
      const taken=new Set(c.rows.map(r=>r.title.toLowerCase()))
      for(let tries=0;tries<30;tries++){v.name=newName(c,v);if(!taken.has(v.name.toLowerCase()))break}
      break
    }
    case 'stats':v.stats=newStats(c,d);break
    case 'face':v.face=newFace(c,d);break
    default:v[key]=draw(c,traitTables[key],v[key],20)
  }
}
/** Somebody of the same people who does not exist yet, so the name may not be that of an entry. */
function stranger(c:Chance,d:Draft){
  const table=nameTable(kindOf(d.values)??'Human',dice(c)()<.5?'she':'he'),taken=new Set([d.values.name,...c.rows.map(r=>r.title)].map(s=>s.toLowerCase()))
  let name=draw(c,table)
  for(let tries=0;tries<8&&taken.has(name.toLowerCase());tries++)name=draw(c,table)
  return name
}
const bondNeeds=(c:Chance,d:Draft)=>({rows:c.rows,rng:dice(c),self:d.from,stranger:()=>stranger(c,d)})
const copy=(d:Draft):Draft=>({...d,values:{...d.values},locks:[...d.locks],bonds:d.bonds.map(b=>({...b}))})

// What no longer fits when something else changes: a dwarf with an elf's name, or a grandmother with a young face.
const follows:Partial<Record<Key,Key[]>>={species:['name','face'],who:['name','face'],age:['face'],calling:['stats','face']}
/** Puts what follows from a field in step with it, except what is locked. Used after a roll and after the DM's own choice. */
export function follow(c:Chance,from:Draft,key:Key):Draft{
  const d=copy(from)
  for(const k of follows[key]??[]){
    // No list has names for a talking fox, so it keeps the one it has.
    if(d.locks.includes(k)||k==='name'&&key==='species'&&!kindOf(d.values)&&!c.library.title(d.values.species.trim()+' name'))continue
    if(k!=='face'){set(c,d,k);continue}
    const now=faceOf(d.values.face)
    // A face that still fits may stay.
    if(!now||!suits(now,d,key==='age'))d.values.face=newFace(c,d,key==='age')
  }
  return d
}
/** Another roll for one field. What is locked stays, here too. */
export function reroll(c:Chance,from:Draft,key:Key):Draft{
  const d=copy(from)
  if(d.locks.includes(key))return d
  d.typed=d.typed?.filter(k=>k!==key)
  set(c,d,key)
  return follow(c,d,key)
}
/** Brings species, pronouns and age in step with a portrait that is kept, as far as they are free. */
export function sit(c:Chance,from:Draft):Draft{
  const d=copy(from),s=faceOf(d.values.face)?.sitter,v=d.values,free=(k:Key)=>!d.locks.includes(k),was=v.species+v.who
  if(!s)return d
  if(free('species')&&!s.species.includes(v.species.toLowerCase()))
    v.species=weighted(c,species.filter(x=>s.species.includes(x.toLowerCase())).map((x):[string,number]=>[x,common[x]]))??v.species
  if(free('who')&&s.who!=='any'&&!v.who.startsWith(s.who+'/'))v.who=pronouns.find(p=>p.startsWith(s.who+'/'))!
  if(free('age'))v.age=ageOf[s.age]
  if(free('name')&&v.species+v.who!==was)set(c,d,'name')
  return d
}
export function rollAll(c:Chance,from:Draft,ties=from.bonds.length):Draft{
  let d=copy(from)
  const free=(k:Key)=>!d.locks.includes(k)
  d.typed=d.typed?.filter(k=>!free(k))
  for(const k of ['species','who','age'] as Key[])if(free(k))set(c,d,k)
  if(!free('face'))d=sit(c,d)
  for(const k of ['calling','name','look','habit','voice','words','motive','secret','stats','face'] as Key[])if(free(k))set(c,d,k)
  const sitter=faceOf(d.values.face)?.sitter
  if(free('face')&&free('age')&&sitter)d.values.age=ageOf[sitter.age]
  const kept=d.bonds.filter(b=>b.locked)
  let made=[...kept]
  d.bonds=d.bonds.map(b=>{
    if(b.locked)return b
    const next=newBond(bondNeeds(c,d),[...made,b])
    made=[...made,next]
    return next
  })
  while(d.bonds.length<ties){const next=newBond(bondNeeds(c,d),d.bonds);d.bonds.push(next)}
  return d
}
export function rerollBond(c:Chance,from:Draft,key:string):Draft{
  const d=copy(from)
  d.bonds=d.bonds.map(b=>b.key===key&&!b.locked?{...newBond(bondNeeds(c,d),d.bonds),key}:b)
  return d
}
export function addBond(c:Chance,from:Draft):Draft{
  const d=copy(from)
  d.bonds.push(newBond(bondNeeds(c,d),d.bonds))
  return d
}
export function lock(from:Draft,key:string,on:boolean):Draft{
  const d=copy(from),bond=d.bonds.find(b=>b.key===key)
  if(bond)bond.locked=on
  else d.locks=on?[...new Set([...d.locks,key as Key])]:d.locks.filter(k=>k!==key)
  return d
}
export const newPerson=(c:Chance,where='')=>rollAll(c,blankDraft(where),2)
