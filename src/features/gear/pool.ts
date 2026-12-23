// Which goods a shop can stock and a treasure can hold: the rule book and the DM's own items, on equal terms.
import type {VaultRecord as Row} from '../../sync/vault.ts'
import {statusOf} from '../campaign/status.ts'
import type {Item} from '../library/data.ts'
import {readLines,resolve,roll,type Library} from '../tables/roll.ts'
import {starters} from '../tables/starter.ts'
import {basesOf,isSpent,madeFrom,versions,worthOf,type Tier,type Version} from './worth.ts'
import {isMagic} from './kinds.ts'

export type Source='mixed'|'own'|'book'
export const sources:[Source,string][]=[['mixed','Rule book and homebrew'],['own','Only my homebrew'],['book','Only the rule book']]
export type Chance={library:Library,/** Every item there is, homebrew first. */ items:Item[],/** The items of the rule book that magic weapons are made from. */ equipment:Item[],
  source?:Source,rng?:()=>number,/** What came up lately, so that it does not come again soon. */ recent?:string[]}
export const dice=(c:Chance)=>c.rng??Math.random
export const between=(c:Chance,least:number,most:number)=>least+Math.floor(dice(c)()*(most-least+1))
export function weighted<T>(c:Chance,list:[T,number][]):T|undefined{
  const open=list.filter(([,w])=>w>0)
  let at=dice(c)()*open.reduce((n,[,w])=>n+w,0)
  return (open.find(([,w])=>(at-=w)<0)??open.at(-1))?.[0]
}
const remember=(c:Chance,what:string)=>{if(c.recent){c.recent.unshift(what);c.recent.length=Math.min(c.recent.length,60)}}

/** Things that belong to somebody already, and ideas that were dropped, do not turn up by chance. */
export function isFree(x:Item,row?:Row){
  if(!x.custom)return true
  return !String(row?.fields.Owner??x.Owner??'').trim()&&statusOf(row?.tags??(x.status?[String(x.status)]:[]))!=='Discarded'
}
/** A trade good such as salt, or something that only makes sense as a service. */
const service=/stabling|^feed per day/i

export type Offer={item:Item,version:Version,/** In copper, or undefined when nobody can say. */ worth?:number}
export type Wish={/** How well it suits. 0 leaves it out. */ suits:(x:Item,v:Version)=>number,least?:number,most?:number,tier?:Tier,/** Ids that are there already. */ not?:Set<string>,
  /** Things without a known value may come too. */ unknown?:boolean}
const ownFactor=3
const known=new WeakMap<Item[],Set<string>>()
const titles=(list:Item[])=>{let set=known.get(list);if(!set)known.set(list,set=new Set(list.map(x=>x.title)));return set}
/** One item with its strength, picked by chance. A magic weapon is made from an ordinary one, "+1 Longsword". */
export function pick(c:Chance,w:Wish):Offer|undefined{
  const recent=new Set(c.recent??[]),plain=titles(c.equipment),list:[Offer,number][]=[]
  for(const item of c.items){
    if(c.source==='own'&&!item.custom||c.source==='book'&&item.custom||w.not?.has(item.id)||service.test(item.title))continue
    const all=versions(item)
    let share=0
    const fits=all.flatMap((version):[Offer,number][]=>{
      // The rule book has the Potion of Healing among the equipment and among the magic items.
      if(version.as&&!item.custom&&plain.has(version.as))return []
      if(w.tier&&version.tier!==w.tier)return []
      const worth=worthOf(item,version)
      if(worth===undefined?!w.unknown:worth<(w.least??0)||worth>(w.most??Infinity))return []
      const n=w.suits(item,version)
      share=Math.max(share,n)
      return n>0?[[{item,version,worth},n]]:[]
    })
    // An entry with ten strengths is no more likely to come up than one with a single one.
    for(const [offer,n] of fits)list.push([offer,n/fits.length*(item.custom&&c.source!=='own'?ownFactor:1)*(recent.has(item.id)?.1:1)])
  }
  const found=weighted(c,list)
  if(!found)return
  remember(c,found.item.id)
  const bases=basesOf(found.item,c.equipment)
  // A Javelin of Lightning needs no telling that it is a javelin.
  if(!bases.length||bases.length===1&&found.item.title.includes(bases[0].title))return found
  const open=bases.filter(b=>(found.worth??0)+(b.price??0)<=(w.most??Infinity)),base=(open.length?open:bases)[between(c,0,(open.length||bases.length)-1)]
  const version=madeFrom(found.item,found.version,base)
  return {item:found.item,version,worth:worthOf(found.item,version)}
}
export {isMagic,isSpent}

/** A line of a table, not the one that stands there now. The DM's own table of that name goes first. */
export function draw(c:Chance,title:string,now='',swap:(line:string)=>string=s=>s):string{
  const own=c.library.title(title),built=starters.find(s=>s.title===title)
  let last='',from=''
  for(const source of new Set([own,built])){
    if(!source)continue
    const lines=source.table?[]:readLines(source.body??'')
    for(let tries=0;tries<16;tries++){
      const line=lines.length?weighted(c,lines.map((l):[string,number]=>[l.text,l.weight]))!:''
      const text=(lines.length?resolve(swap(line),c.library,dice(c)):roll(source,c.library,dice(c)).text).trim()
      if(!text||text===now)continue
      last=text
      from=line||text
      if(!c.recent?.includes(from))break
    }
    if(last){remember(c,from);return last}
  }
  return now
}
/** A line of a table that runs from plain to precious, by where a value from 0 to 1 falls. */
export function graded(c:Chance,title:string,at:number,not:string[]=[]):string{
  const all=readLines(c.library.title(title)?.body??''),lines=all.filter(l=>!not.includes(l.text.toLowerCase()))
  if(!lines.length)return all.length?weighted(c,all.map((l):[string,number]=>[l.text,l.weight]))!:''
  const place=Math.round(at*(lines.length-1)+(dice(c)()*3-1.5))
  return lines[Math.min(lines.length-1,Math.max(0,place))].text
}
