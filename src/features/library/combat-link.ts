// From the bestiary into an encounter of Prep, in one step.
import {entry,revise} from '../../core/journal.ts'
import type {VaultRecord as Row} from '../../sync/vault.ts'
import {fightOf,rollMissing,withRoster} from '../campaign/encounter.ts'
import {foes,type Foe} from '../campaign/engine.ts'
import {foe,type Item} from './data.ts'
import type {Fight} from '../combat/model.ts'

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
  const fight=r.fields.fight as Partial<Fight>|null|undefined
  if(r.fields.done||!fight||fight.ended)return false
  // Characters and guests roll early and stay on their feet, so only foes tell whether an encounter without a turn is being fought.
  return !!fight.turn||Array.isArray(fight.units)&&fight.units.some(u=>u&&!u.is&&!u.gone&&u.hp>0&&(u.placed||u.initiative))
}
/** The encounter that is being fought: it is somebody's turn, or a foe has an initiative and still stands. The one touched last wins. */
export const runningFight=(prep:Row[])=>prep.filter(under).sort((a,b)=>b.updatedAt.localeCompare(a.updatedAt))[0]

/** Puts creatures into a fight and rolls for every foe without a place. Those already fighting are not touched. */
export function fightNow(x:Item,count:number,prep:Row|undefined,rows:Row[],rng:()=>number=Math.random):Row{
  const row=prep??entry('Prep',encounterName(x,rows))
  const list=withFoes(row.fields.foes,x,count)
  const next={...row,fields:{...row.fields,foes:list}}
  // A resolved or ended encounter that is fought again is open again.
  const kinds=foes(next),{ended:_ended,...fight}=withRoster(fightOf(next,rows),kinds)
  rollMissing(fight.units,kinds,rng)
  const fields={...next.fields,...(row.fields.done?{done:false}:{}),fight}
  return prep?revise(prep,{fields}):{...row,fields}
}
