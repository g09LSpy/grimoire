// The character as stored: its shape, validation and the records and files made from it. No DOM.
import {entry,revise} from '../../core/journal.ts'
import type {VaultRecord as Row} from '../../sync/vault.ts'
import {derive} from './engine.ts'
import {referencesFor,type Catalog} from './lists.ts'
import type {ChoiceKind} from './choices.ts'
import {limits,readTrackers,storedTrackers} from './trackers.ts'

export const standard=[15,14,13,12,10,8]
export const groups=['classes','subclasses','species','backgrounds','feats','spells','features']
export type Brew={group:string,title:string,body:string,parent:string}

/** One choice and what it gave. `raise` is what it added to the six scores, `had` what the sheet had already. */
export type Growth={kind:ChoiceKind,picks:string[],raise?:number[],had?:string[]}

export const blank=()=>({
  type:'PC',player:'',levels:['Fighter'],species:'Human',background:'Soldier',subclass:'',scores:standard.slice(),
  bonus:[2,1,0,0,0,0],armor:'Unarmored',shield:false,shieldItem:'',shieldBonus:2,weapon:'Longsword',weaponAbility:'STR',casting:'INT',
  portrait:'',temporary:'',movement:'',hitDice:'',progress:'',attuned:'',defenses:'',goals:'',relationships:'',
  equipment:'',mastery:'',languages:'Common',conditions:'',resources:'',features:'',current:'',secrets:'',hooks:'',beats:'',
  proficient:[] as string[],expertise:[] as string[],feats:[] as string[],spells:[] as string[],history:[] as string[],
  overrides:{} as Record<string,number>,rolls:[0],brew:[] as Brew[],method:'Standard array',
  // Since 0.13.0. What a choice gives stands in the fields above, so an older version still counts right without these.
  paths:{} as Record<string,string>,growth:{} as Record<string,Growth>,/** Levels whose choices were made by hand. */ settled:0,
  wishes:'',spotlight:''
})
export type Hero=ReturnType<typeof blank>

function readBrew(r:any):Brew{
  if(!r||!groups.includes(r.group)||typeof r.title!=='string'||typeof r.body!=='string')throw Error('Invalid homebrew.')
  return {group:r.group,title:r.title,body:r.body,parent:String(r.parent||'')}
}

function readList(key:string,v:unknown):unknown[]{
  if(!Array.isArray(v)||v.length>2000)throw Error('Invalid '+key)
  if(key==='brew')return v.map(readBrew)
  if(['scores','bonus','rolls'].includes(key)){
    if(v.some(n=>!Number.isInteger(n)||Math.abs(n)>1000))throw Error('Invalid scores.')
  }else if(v.some(n=>typeof n!=='string'))throw Error('Invalid '+key)
  return v.slice()
}

const reserved=(k:string)=>Object.hasOwn(Object.prototype,k)
const own=(v:unknown)=>v&&typeof v==='object'&&!Array.isArray(v)?Object.entries(v).filter(([k])=>!reserved(k)).slice(0,500):[]
const kinds:ChoiceKind[]=['feat','skill','expertise','option','spell','language','subclass','mastery','raise']
const texts=(v:unknown)=>Array.isArray(v)?v.filter(x=>typeof x==='string').slice(0,50) as string[]:[]
function readGrowth(v:unknown):Record<string,Growth>{
  return Object.fromEntries(own(v).flatMap(([id,g]):[string,Growth][]=>{
    if(!kinds.includes(g?.kind)||!texts(g.picks).length)return []
    const raise=Array.isArray(g.raise)&&g.raise.length===6&&g.raise.every((n:unknown)=>Number.isInteger(n)&&Math.abs(n as number)<=30)?g.raise.slice():undefined
    const had=texts(g.had)
    return [[id,{kind:g.kind,picks:texts(g.picks),...(raise?{raise}:{}),...(had.length?{had}:{})}]]
  }))
}

// Accept only known keys with the expected types. Stored and imported heroes are untrusted.
export function read(raw:any):Hero{
  const c:any=blank()
  if(!raw||typeof raw!=='object')throw Error('Missing character data.')
  for(const key of Object.keys(c)){
    const v=raw[key]
    if(v===undefined)continue
    if(Array.isArray(c[key]))c[key]=readList(key,v)
    else if(key==='overrides'){
      c.overrides=Object.fromEntries(Object.entries(v).filter(([k,n])=>Number.isFinite(n)&&!reserved(k)))
    }else if(key==='paths')c.paths=Object.fromEntries(own(v).filter(([,n])=>typeof n==='string'))
    else if(key==='growth')c.growth=readGrowth(v)
    else if(typeof v===typeof c[key])c[key]=v
  }
  if(c.scores.length!==6||c.bonus.length!==6||!c.levels.length||c.levels.length>20||c.levels.some(reserved)){
    throw Error('Invalid scores or levels.')
  }
  // Before 0.13.0 nothing was remembered, so every level counts as done by hand.
  c.settled=Number.isInteger(raw.settled)?Math.max(0,Math.min(c.levels.length,raw.settled)):c.levels.length
  return c
}

export type Draft={hero:Hero,title:string,body:string,existing?:Row,data:Catalog}

// The entry to store. A converted journal entry keeps its original fields.
export function heroRecord({hero:c,title,body,existing,data}:Draft):Row{
  const d=derive(c),kind=c.type==='NPC'?'NPCs':'Characters'
  const converted=existing&&!existing.fields.hero
  // From here on the trackers are the sheet's own, whatever the original fields say.
  const trackers=converted?storedTrackers(readTrackers(existing,c,limits(c,d))):existing?.fields.trackers
  const fields={
    ...existing?.fields,references:referencesFor(data,c),...(converted?{originalCharacter:existing.fields,...(existing.body===body?{}:{originalBody:existing.body})}:{}),
    ...(trackers?{trackers}:{}),
    hero:read(c),Player:c.player,Species:c.species,Background:c.background,
    'Class and levels':c.levels.join(', '),AC:d.ac,'Current HP':c.current||d.hp,'Max HP':d.hp,'Weapon mastery':c.mastery
  }
  return existing?revise(existing,{title:title.trim(),body,fields,kind}):entry(kind,title.trim(),body,fields)
}

export const exportJson=({hero,title,body}:Draft)=>JSON.stringify({format:'grimoire-hero-1',title,body,hero},null,2)

export function importJson(text:string){
  const record=JSON.parse(text)
  if(record.format!=='grimoire-hero-1'||typeof record.title!=='string')throw Error('Choose a Grimoire character JSON.')
  return {...record,hero:read(record.hero)}
}
