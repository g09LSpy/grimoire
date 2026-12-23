// What an item is worth and in which strengths it comes, read from the rule book's own tables and lines.
import type {Item} from '../library/data.ts'
import {gearKind,isMagic} from './kinds.ts'

export const tiers=['Common','Uncommon','Rare','Very Rare','Legendary','Artifact'] as const
export type Tier=typeof tiers[number]
/** Magic Item Values by Rarity, SRD 5.2.1, in copper. An artifact is priceless. */
export const tierWorth:Record<Tier,number|undefined>={Common:1e4,Uncommon:4e4,Rare:4e5,'Very Rare':4e6,Legendary:2e7,Artifact:undefined}
// Scribing Spell Scrolls, SRD 5.2.1: a scroll is worth double what it costs to scribe. In gold, by spell level.
const scribing=[15,25,100,150,1000,1500,10000,12500,15000,50000]

/** One strength of an item: "+1 Longsword" of the entry "Weapon, +1, +2, or +3". `as` is left out when there is only one. */
export type Version={as?:string,tier?:Tier,/** Added to its value: the plain thing it is made from. */ base?:number,/** In copper, where the entry gives each its own. */ price?:number}
const tierWord='Very Rare|Common|Uncommon|Rare|Legendary|Artifact'
const isTier=(s:string):s is Tier=>(tiers as readonly string[]).includes(s)
const known=new WeakMap<Item,Version[]>()
const cellsOf=(line:string)=>line.trim().slice(1,-1).split('|').map(c=>c.trim())

function read(x:Item):Version[]{
  const lines=x.body.split('\n'),first=lines[0]??''
  // "Uncommon (+1), Rare (+2), or Very Rare (+3)" and "Rare (Silver or Brass), Very Rare (Bronze)"
  const steps=[...first.matchAll(new RegExp('\\b('+tierWord+') \\(([^()]+)\\)','g'))].filter(m=>!/attunement/i.test(m[2]))
  if(steps.length>1){
    const plus=x.title.replace(/, \+1.*$/,'')
    return steps.map(m=>({as:/^\+\d$/.test(m[2])?m[2]+' '+plus:x.title+' ('+m[2]+')',tier:m[1] as Tier}))
  }
  // A table with a column for the rarity.
  const head=lines.findIndex(l=>l.startsWith('|')&&cellsOf(l).includes('Rarity'))
  if(head>=0){
    const columns=cellsOf(lines[head]),at=columns.indexOf('Rarity'),name=/^1?d\d+$/i.test(columns[0])?1:0,found:Version[]=[]
    for(const line of lines.slice(head+2)){
      if(!line.startsWith('|'))break
      const cells=cellsOf(line),tier=cells[at]
      if(!isTier(tier))continue
      const label=cells[name],spell=columns[name]==='Spell Level'
      found.push({as:spell?x.title+(label==='Cantrip'?' (Cantrip)':' (Level '+label+')'):x.title.toLowerCase().startsWith(label.split(' ')[0].toLowerCase())?label:x.title+' ('+label+')',tier})
    }
    if(found.length)return found
  }
  // "_**Bronze Griffon (Rare).**_" heads a passage of its own.
  const passages=[...x.body.matchAll(new RegExp('^_?\\*\\*_?([^*\\n]+?) \\(('+tierWord+')\\)\\.?_?\\*\\*','gm'))]
  if(passages.length>1)return passages.map(m=>({as:x.title+' ('+m[1]+')',tier:m[2] as Tier}))
  const tier=String(x.rarity??'').split(', ').find(isTier)
  return [{tier}]
}
const units:Record<string,number>={CP:1,SP:10,EP:50,GP:100,PP:1000}
const cost=(text:string)=>{const m=/(\d[\d,]*) ([CSEGP]P)\b/.exec(text);return m?Number(m[1].replaceAll(',',''))*units[m[2]]:undefined}
const sentence=(s:string)=>s[0].toUpperCase()+s.slice(1)
/** The rule book lists instruments, focuses, holy symbols and ammunition as one entry whose cost "varies". */
function plainly(x:Item):Version[]{
  if(x.custom||x.price!==undefined)return [{}]
  const variants=/^- \*\*Variants:\*\* (.+)$/m.exec(x.body)?.[1]
  if(variants)return [...variants.matchAll(/([^,()]+) \(([^()]+)\)/g)].map(m=>({as:sentence(m[1].trim()),price:cost(m[2])}))
  const lines=x.body.split('\n'),head=lines.findIndex(l=>l.startsWith('|')&&cellsOf(l).includes('Cost'))
  if(head<0)return [{}]
  const columns=cellsOf(lines[head]),at=columns.indexOf('Cost'),many=columns.indexOf('Amount'),found:Version[]=[]
  for(const line of lines.slice(head+2)){
    if(!line.startsWith('|'))break
    const cells=cellsOf(line),name=cells[0].replace(/ \(.*\)$/,'')
    found.push({as:many>=0?name+' ('+cells[many]+')':x.title+' ('+name+')',price:cost(cells[at])})
  }
  return found.length?found:[{}]
}
/** The strengths an item comes in. An entry with one strength has one version without a name of its own. */
export function versions(x:Item):Version[]{
  let list=known.get(x)
  if(!list)known.set(x,list=isMagic(x)?read(x):plainly(x))
  return list
}
export const tiersOf=(x:Item)=>[...new Set(versions(x).map(v=>v.tier).filter(t=>t!==undefined))]

const usedUp=/^(Bead of|Dust of|Oil of|Philter of|Elemental Gem|Feather Token|Necklace of Fireballs|Candle of Invocation|Sovereign Glue|Universal Solvent|Marvelous Pigments|Restorative Ointment)/
/** Potions, magic dust and magic ammunition are gone after use, so the rule book halves their value. Ten pieces of ammunition count as one potion. */
export const isSpent=(x:Item)=>/^potion/i.test(String(x.group??''))||isMagic(x)&&(['ammunition','potion'].includes(gearKind(x))||!x.custom&&usedUp.test(x.title))
/** The strength that a name stands for. A "+1 Longsword" is the +1 of its entry. */
export function versionOf(x:Item,as?:string):Version|undefined{
  const list=versions(x)
  if(!as)return list.length===1?list[0]:undefined
  return list.find(o=>o.as===as)??list.find(o=>o.as&&(as.startsWith(o.as)||/^\+\d /.test(as)&&o.as.slice(0,3)===as.slice(0,3)))??(list.length===1?list[0]:undefined)
}
export const tierOf=(x:Item,as?:string)=>versionOf(x,as)?.tier
/** In copper, or undefined when nobody can say. A price in the entry itself goes before the table. */
export function worthOf(x:Item,version?:Version|string):number|undefined{
  const v=typeof version==='string'?versionOf(x,version):version??versions(x)[0]
  if(typeof x.price==='number'&&x.price>0)return Math.round(x.price)
  // The original workbench wrote a value in gold.
  const gold=x.custom&&x.price===undefined?Number(String(x.Value??'').trim().replace(/^(\d+),(\d{1,2})$/,'$1.$2').replaceAll(',','')||NaN):NaN
  if(gold>=0)return Math.round(gold*100)
  if(!isMagic(x))return x.price===0?0:v?.price
  const spell=/^Spell Scroll \((?:Level (\d)|Cantrip)\)$/.exec(v?.as??'')
  if(spell&&!x.custom)return scribing[Number(spell[1]??0)]*200
  const tier=v?.tier,full=tier&&tierWorth[tier]
  if(!full)return undefined
  const spent=isSpent(x)?gearKind(x)==='ammunition'?full/20:full/2:full
  return spent+(v?.base??0)
}

// ---- The plain thing that a magic weapon or armor is made from
const split=(text:string)=>text.split(/,\s*(?:or |and )?|\s+or\s+/).map(s=>s.trim()).filter(Boolean)
/** Weapons and armor of the rule book that this magic item can be. Empty when its entry names none, or is one thing only. */
export function basesOf(x:Item,equipment:Item[]):Item[]{
  const said=/^_(Weapon|Armor) \(([^()]+)\)/.exec(x.body)
  if(!said||x.custom)return []
  const [,what,text]=said,[wanted,except='']=text.split(/,? except /i),not=split(except),words=split(wanted.replace(/^Any /,'')).map(w=>w.replace(/^Any /,''))
  const fits=(item:Item)=>words.some(w=>w===item.title||w+' Armor'===item.title||
    (what==='Weapon'?/^(Simple|Martial|Melee|Ranged)/.test(w)&&w.split(' ').every(p=>['Weapon','Weapons'].includes(p)||item.group.includes(p)):item.group.startsWith(w+' Armor')))
  const own=what==='Weapon'?/Weapons$/:/Armor \(/
  return equipment.filter(i=>own.test(i.group)&&fits(i)&&!not.includes(i.title))
}
/** "+1 Weapon" made from a longsword is a "+1 Longsword", and a Flame Tongue a "Flame Tongue (Longsword)". */
export function madeFrom(x:Item,v:Version,base:Item):Version{
  const plus=/^(\+\d) /.exec(v.as??'')?.[1]
  return {tier:v.tier,as:plus?plus+' '+base.title:(v.as??x.title)+' ('+base.title+')',base:(v.base??0)+(base.price??0)}
}
