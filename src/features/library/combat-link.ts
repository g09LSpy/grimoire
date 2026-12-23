// From the bestiary into the fight tracker of Prep, in one step.
import {entry,revise} from '../../core/journal.ts'
import type {VaultRecord as Row} from '../../sync/vault.ts'
import {fightOf,lineUp,rollMissing} from '../campaign/encounter.ts'
import {foes,type Foe} from '../campaign/engine.ts'
import {foe,type Item} from './data.ts'

export const mostFoes=100
export function countOf(text:string){
  const n=text.trim()===''?1:Number(text)
  if(!Number.isSafeInteger(n)||n<1||n>mostFoes)throw Error('Choose between 1 and '+mostFoes+' creatures.')
  return n
}

const plain=({count:_,...rest}:Foe)=>JSON.stringify(Object.entries(rest).sort(([a],[b])=>a<b?-1:1))
/** Adds creatures to a list. The same creature joins the row it already has. */
export function withFoes(list:unknown,x:Item,count:number):Foe[]{
  const all=(Array.isArray(list)?[...list]:[]) as Foe[],added:Foe={...foe(x),count}
  // Fighters are numbered in the order of the list. Only the last row of a creature can grow without giving somebody else's hit points away.
  const at=all.findLastIndex(f=>f&&typeof f==='object'&&f.id===added.id)
  if(at<0||plain(all[at])!==plain(added)||all[at].count+count>mostFoes)return [...all,added]
  all[at]={...all[at],count:all[at].count+count}
  return all
}

/** "Ogre encounter", or "Ogre encounter 2" when there is one already. */
export function encounterName(x:Item,rows:Row[]){
  const name=x.title+' encounter',taken=new Set(rows.filter(r=>r.kind==='Prep').map(r=>r.title))
  let n=1
  while(taken.has(n>1?name+' '+n:name))n++
  return n>1?name+' '+n:name
}

const under=(r:Row)=>{
  const units=(r.fields.fight as {units?:unknown}|undefined)?.units
  return !r.fields.done&&Array.isArray(units)&&units.some(u=>u&&u.hp>0&&(u.placed||u.initiative))
}
/** The encounter that is being fought: someone has an initiative and someone still stands. The one touched last wins. */
export const runningFight=(prep:Row[])=>prep.filter(under).sort((a,b)=>b.updatedAt.localeCompare(a.updatedAt))[0]

/** Puts creatures into a fight and rolls for everyone who has no place yet. Those already fighting are not touched. */
export function fightNow(x:Item,count:number,prep:Row|undefined,rows:Row[],rng:()=>number=Math.random):Row{
  const row=prep??entry('Prep',encounterName(x,rows))
  const list=withFoes(row.fields.foes,x,count)
  const next={...row,fields:{...row.fields,foes:list}}
  const fight=fightOf(next,rows),kinds=foes(next)
  const {units}=lineUp(kinds,fight.units)
  rollMissing(units,kinds,rng)
  // A resolved encounter that is fought again is open again.
  const fields={...next.fields,...(row.fields.done?{done:false}:{}),fight:{...fight,units}}
  return prep?revise(prep,{fields}):{...row,fields}
}
