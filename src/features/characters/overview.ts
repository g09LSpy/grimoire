// The party in numbers: who is with it, what each can take and notice, and who is best at what. No DOM.
import type {VaultRecord as Row} from '../../sync/vault.ts'
import {revise} from '../../core/journal.ts'
import {plates,shown,slug,type Plate} from '../../ui/art.ts'
import {statusOf} from '../campaign/status.ts'
import {pictureOf,plateOf} from '../campaign/ui.ts'
import {read,type Hero} from './draft.ts'
import {countLevels,derive} from './engine.ts'
import {levelFor,xpOf,addXp} from './growth.ts'
import {rosterRows} from './roster.ts'
import {hitPoints,limits,longRest,readTrackers,recordTrackers,rollDice,shortRest,type Limits,type Rest,type Trackers} from './trackers.ts'

export type Member={row:Row,hero:Hero,d:ReturnType<typeof derive>,max:Limits,t:Trackers,hp:number}
/** A character with a sheet that can be read. */
export function memberOf(row:Row):Member|undefined{
  if(!row.fields.hero)return
  try{
    const hero=read(row.fields.hero),d=derive(hero),max=limits(hero,d),t=readTrackers(row,hero,max)
    return {row,hero,d,max,t,hp:hitPoints(t,max)}
  }catch{/* A damaged sheet still stands in the ledger. */}
}
/** Players' characters travel with the party, and others only when the DM says so. */
export function withParty(row:Row){
  if(typeof row.fields.withParty==='boolean')return row.fields.withParty
  const hero=row.fields.hero as {type?:unknown}|undefined
  return row.kind==='Characters'&&(!hero||(hero.type??'PC')==='PC')&&statusOf(row.tags)!=='Discarded'
}
/** A switch is no version to go back to: the history keeps its room for real edits. */
export const quietly=(row:Row,fields:Row['fields']):Row=>({...row,fields,updatedAt:new Date().toISOString(),revision:row.revision+1})
export const setParty=(row:Row,on:boolean)=>quietly(row,{...row.fields,withParty:on})
export const partyRows=(rows:Row[])=>rosterRows(rows).filter(withParty)

/** The painting for a character without a picture of its own: the same people first, then the same calling. */
export function plateFor(row:Row):Plate|undefined{
  const own=plateOf(row)
  if(own)return own
  const hero=row.fields.hero as {levels?:unknown,species?:unknown}|undefined
  const calling=slug(String(Array.isArray(hero?.levels)?hero.levels[0]??'':row.fields.Class??'')),kin=slug(String(hero?.species??row.fields.Species??''))
  let best:Plate[]=[],most=0
  for(const p of plates){
    if(!p.people||p.sitter?.child||p.id.startsWith('creature-'))continue
    // A goliath is shown as a goliath of another calling rather than as a human of the same.
    const points=(kin&&p.sitter?.species.includes(kin)?4:0)+(calling&&p.people.includes(calling)?3:0)+(p.id==='portrait-'+calling?.5:0)
    if(points>most){most=points;best=[p]}else if(points&&points===most)best.push(p)
  }
  return shown(best[[...row.id].reduce((n,x)=>n+x.charCodeAt(0),0)%Math.max(1,best.length)])
}
export const pictureFor=(row:Row)=>pictureOf(row)??plateFor(row)?.file

/** "Fighter 3 (Champion) / Wizard 2". */
export const callingOf=(h:Hero,sub:(klass:string)=>string)=>Object.entries(countLevels(h.levels))
  .map(([k,n])=>k+' '+n+(sub(k)?' ('+sub(k)+')':'')).join(' / ')

/** The level its Experience Points allow, when that is higher than the level it has. */
export function readyFor(h:Hero){
  const xp=xpOf(h.progress),to=xp===undefined?0:levelFor(xp)
  return to>h.levels.length?h.levels.length+1:0
}
export const award=(row:Row,xp:number)=>{
  const hero=read(row.fields.hero)
  return revise(row,{fields:{...row.fields,hero:{...hero,progress:addXp(hero.progress,xp,hero.levels.length)}}})
}

export type Ranked={name:string,values:number[],best:number}
/** For each skill or save everybody's bonus, and the highest. */
export function ranking(party:Member[],names:string[],of:(m:Member,name:string)=>number):Ranked[]{
  return names.map(name=>{
    const values=party.map(m=>of(m,name))
    return {name,values,best:Math.max(...values)}
  })
}

// ---- A rest for everybody
export type Night={kind:'short'|'long',/** Hit Dice to spend, by character and die. */ spend:Record<string,Record<string,number>>,healed:Record<string,number>,/** Whose total came from the dice of the app. */ rolled?:Record<string,boolean>}
export const restFor=(m:Member,n:Night):Rest=>n.kind==='short'?shortRest(m.t,m.max,n.spend[m.row.id],n.healed[m.row.id]??0):longRest(m.t,m.max,m.hero.species)
export const rollFor=(m:Member,spend:Record<string,number>={},rng=Math.random)=>rollDice(spend,m.d.mods.CON,rng)
/** The character after its rest, worked out from the entry as it is in the vault now. */
export function rested(row:Row,n:Night):Row{
  const m=memberOf(row)
  if(!m)return row
  const rest=restFor(m,n)
  return rest.problem?row:recordTrackers(row,rest.next,m.max)
}
/** What a character had before a rest and right after it. */
export type Slept={id:string,was:Trackers,after:Trackers}
/** Takes the rest back, unless something happened to the character since, in another window for example. */
export function unrested(row:Row,s:Slept):Row{
  const m=memberOf(row)
  return m&&JSON.stringify(m.t)===JSON.stringify(s.after)?recordTrackers(row,s.was,m.max):row
}
