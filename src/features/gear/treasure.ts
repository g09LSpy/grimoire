// Makes up a treasure. How much there is follows from the party's levels and, for a fight, from what it was worth.
// The amounts are Grimoire's own. They are worked out from the table for characters who start at a higher level, SRD 5.2.1.
import {coins} from '../campaign/totals.ts'
import {experience} from '../characters/growth.ts'
import {oneLine} from '../session/plan.ts'
import type {Item} from '../library/data.ts'
import {looseId,nameOf,stackIn,type Stack} from './holding.ts'
import {gearKind,isMagic,shelfOf} from './kinds.ts'
import {between,dice,draw,graded,pick,weighted,type Chance} from './pool.ts'
import {findsTable,places,type Place} from './words.ts'
import {tierWorth,tiers,type Tier} from './worth.ts'

export type LineKind='coins'|'gem'|'art'|'thing'|'magic'
export const lineKinds:[LineKind,string,string][]=[['coins','Coins','gear-coins'],['gem','Gem','gear-gem'],['art','Art object','gear-art'],['thing','Useful thing','gear-bag'],['magic','Magic item','gear-orb']]
/** `worth` is in copper, each. Coins are one line whose worth is the whole sum. */
export type Line=Stack&{key:string,kind:LineKind,locked?:boolean,tier?:string}

export const sizes=[['pockets','Pockets and pouches'],['chest','A chest'],['hoard','A hoard'],['fight','What a fight left behind']] as const
export type Size=typeof sizes[number][0]
export type Ask={place:Place,size:Size,/** Levels of the characters. */ party:number[],/** Of the fight. */ xp?:number,/** Percent of the usual amount. */ generosity:number}
// How much of one level's gains a treasure of this size is.
const part:Record<Exclude<Size,'fight'>,number>={pockets:.04,chest:.25,hoard:1}

// ---- How much
type Pace={until:number,/** Gold for one character over one level. */ gold:number,/** Magic items for one character over one level. */ magic:number,/** Which rarities they have. */ rarity:Partial<Record<Tier,number>>}
// The rule book gives a character who starts at level 5 about 640 GP, at 11 about 6,400 and at 17 about 21,000. Spread over the
// levels between them that is 150, 950 and 2,500 for each level. Past 17 it says nothing, so 5,000 is an estimate.
const paces:Pace[]=[
  {until:4,gold:150,magic:.5,rarity:{Common:3,Uncommon:3}},
  {until:10,gold:950,magic:.65,rarity:{Common:2,Uncommon:4,Rare:1.5}},
  {until:16,gold:2500,magic:.65,rarity:{Uncommon:2,Rare:4,'Very Rare':1.5}},
  {until:20,gold:5000,magic:.8,rarity:{Rare:2,'Very Rare':3,Legendary:1}}]
const paceOf=(level:number)=>paces.find(p=>level<=p.until)??paces.at(-1)!
const need=(level:number)=>level>=20?30000:experience[level]-experience[level-1]
/** Far more than twelve heroes find, and few enough to read. */
const mostMagic=30
export type Budget={/** In copper. */ value:number,magic:number,rarity:[Tier,number][],share:number,level:number}
export function budgetOf({party,size,xp=0,generosity}:Ask):Budget{
  const levels=party.length?party:[1],level=Math.round(levels.reduce((a,b)=>a+b,0)/levels.length)
  const share=(size==='fight'?xp/levels.reduce((n,l)=>n+need(l),0):part[size])*generosity/100
  const total=(of:(p:Pace)=>number)=>levels.reduce((n,l)=>n+of(paceOf(l)),0)*share
  return {value:Math.round(total(p=>p.gold)*100),magic:Math.min(mostMagic,total(p=>p.magic)),rarity:Object.entries(paceOf(level).rarity) as [Tier,number][],share,level}
}
const often=(n:number)=>n>=.95?`about ${Math.round(n)} magic item${Math.round(n)===1?'':'s'}`:n<.03?'hardly ever a magic item':`a magic item about one time in ${Math.max(2,Math.round(1/n))}`
/** The reasoning in words, so that the DM can disagree with it. */
export function explained(ask:Ask,b=budgetOf(ask)){
  const heads=ask.party.length||1,who=`${heads} character${heads===1?'':'s'} of about level ${b.level}`
  const of=ask.size==='fight'?`The fight is worth ${(ask.xp??0).toLocaleString('en-GB')} XP, which is ${percent(b.share)} of a level for ${who}.`:
    `${sizes.find(([s])=>s===ask.size)![1]} ${ask.size==='pockets'?'hold':'holds'} ${b.share===1?'all':percent(b.share)} of what ${who} gain${heads===1?'s':''} over one level.`
  return `${of} That makes about ${coins(rounded(b.value))} and ${often(b.magic)}.`
}
const percent=(n:number)=>n*100<1?'less than 1%':Math.round(n*100)+'%'

/** A sum that somebody would name: 3, 25, 400 or 7,500 of a coin. */
export function rounded(copper:number,digits=2){
  if(copper<10)return Math.max(0,Math.round(copper))
  const step=10**Math.max(0,Math.floor(Math.log10(copper))-digits+1)
  return Math.round(copper/step)*step
}

// ---- What it is
const tastes:Record<Place,string[]>={'':[],tomb:['ring','amulet','sword','mace','shield','helm','figurine','scroll'],bandits:['dagger','crossbow','bow','cloak','boots','potion','rope','gloves'],
  tower:['scroll','wand','staff','book','orb','rod','hat','lamp','ring'],lair:['armor','shield','axe','sword','polearm','helm','horn','mount'],shrine:['holy','amulet','potion','staff','lamp','mace','bottle'],
  wreck:['polearm','rope','ship','map','mirror','bottle','chest','figurine'],court:['ring','hat','cloak','mirror','book','instrument','sword','amulet']}
const taste=(place:Place,x:Item)=>tastes[place].includes(gearKind(x))?5:1
// Nobody hides a horse in a chest, and what is sold by the plate or the night is not found.
const portable=(x:Item)=>!['mount','other'].includes(shelfOf(x))||Boolean(x.custom)
const newKey=()=>crypto.randomUUID()
export const precious=(copper:number)=>Math.min(1,Math.max(0,(Math.log10(Math.max(1000,copper))-3)/3))
const capital=(s:string)=>s?s[0].toUpperCase()+s.slice(1):s

function coinLine(copper:number):Line{return {key:newKey(),kind:'coins',id:looseId(),title:'Coins',qty:1,worth:Math.max(1,rounded(copper))}}
function gemLine(c:Chance,each:number,qty:number,there:Line[]=[]):Line{
  const name=graded(c,'Gemstone',precious(each),there.map(l=>l.title.toLowerCase()))||draw(c,'Gemstone')
  return {key:newKey(),kind:'gem',id:looseId(),title:capital(name||'gemstone'),qty,worth:Math.max(10,rounded(each,1))}
}
function artLine(c:Chance,each:number,place:Place,now=''):Line{
  // Theirs and the general table: a tomb also holds things that lie anywhere.
  const table=place&&dice(c)()<.75?findsTable(place):findsTable('')
  const name=draw(c,table,now,line=>line.replace(/\[\[Treasure material\]\]/gi,()=>graded(c,'Treasure material',precious(each))||'silver'))
  return {key:newKey(),kind:'art',id:looseId(),title:capital(oneLine(name)||'silver cup'),qty:1,worth:Math.max(10,rounded(each,1))}
}
function itemLine(kind:LineKind,o:ReturnType<typeof pick>,qty=1):Line|undefined{
  // What an entry is worth is looked up when it is shown, so a change of the homebrew counts here too.
  return o&&{key:newKey(),kind,id:o.item.id,title:o.item.title,qty,...o.version.as?{as:o.version.as,...o.version.base?{worth:o.worth}:{}}:{},...o.version.tier?{tier:o.version.tier}:{}}
}
function thingLine(c:Chance,most:number,place:Place,not:Set<string>):Line|undefined{
  const o=pick(c,{suits:x=>isMagic(x)||!portable(x)?0:taste(place,x),most:Math.max(most,100),not,unknown:true})
  return itemLine('thing',o,o&&(o.worth??1e9)<200?between(c,1,3):1)
}
function magicLine(c:Chance,tier:Tier,place:Place,not:Set<string>):Line|undefined{
  const at=tiers.indexOf(tier),suits=(x:Item)=>isMagic(x)&&portable(x)?taste(place,x):0
  // With homebrew alone a rarity may be missing. Then the nearest one below comes, and after that the nearest above.
  const order=[...tiers.slice(0,at+1).reverse(),...c.source==='own'?tiers.slice(at+1):[]]
  for(const tier of order){
    const o=pick(c,{suits,tier,not,unknown:true})
    if(o)return itemLine('magic',o)
  }
  return itemLine('magic',pick(c,{suits,not,most:tierWorth[tier]?tierWorth[tier]!*3:undefined,unknown:c.source==='own'}))
}

export const worthOfLine=(l:Line,value:(s:Stack)=>number|undefined)=>(l.worth??value(l)??0)*l.qty
const ids=(list:Line[])=>new Set(list.map(l=>l.id))
/** A whole treasure. What is locked stays where it is, and counts. */
export function rollTreasure(c:Chance,ask:Ask,before:Line[]=[],value:(s:Stack)=>number|undefined=()=>undefined):Line[]{
  const b=budgetOf(ask),kept=before.filter(l=>l.locked),made:Line[]=[],rng=dice(c)
  const spent=kept.filter(l=>l.kind!=='magic').reduce((n,l)=>n+worthOfLine(l,value),0)
  // No two hoards are alike.
  const free=Math.max(0,b.value*(.8+rng()*.4)-spent),has=(k:LineKind)=>kept.some(l=>l.kind===k)
  const gems=has('gem')?0:rng()<.5?.2:.12,art=has('art')?0:.35-(gems||.15),things=has('thing')?0:.1
  let left=free
  const take=(n:number)=>{left-=n;return n}
  if(gems&&free*gems>=500){
    const count=between(c,1,free>2e5?3:2)
    for(let i=0;i<count;i++){const qty=between(c,1,4),l=gemLine(c,free*gems/count/qty,qty,made);take(l.worth!*qty);made.push(l)}
  }
  if(art&&free*art>=1000){
    const count=between(c,1,free>2e5?3:2)
    for(let i=0;i<count;i++){const l=artLine(c,free*art/count*(.7+rng()*.6),ask.place);take(l.worth!);made.push(l)}
  }
  if(things){
    const count=ask.size==='pockets'?between(c,1,2):between(c,1,3)
    for(let i=0;i<count;i++){
      const l=thingLine(c,Math.max(200,free*things),ask.place,ids([...kept,...made]))
      if(l){take(worthOfLine(l,value));made.push(l)}
    }
  }
  const wanted=Math.max(0,Math.floor(b.magic)+(rng()<b.magic%1?1:0)-kept.filter(l=>l.kind==='magic').length)
  for(let i=0;i<wanted;i++){
    const l=magicLine(c,weighted(c,b.rarity)!,ask.place,ids([...kept,...made]))
    if(l)made.push(l)
  }
  const money=has('coins')||left<1?[]:[coinLine(left)]
  return ordered([...money,...made,...kept])
}
const place=(l:Line)=>lineKinds.findIndex(([k])=>k===l.kind)
export const ordered=(list:Line[])=>[...list].sort((a,b)=>place(a)-place(b))
/** Another of the same kind, worth about the same. */
export function rerollLine(c:Chance,list:Line[],key:string,ask:Ask,value:(s:Stack)=>number|undefined):Line[]{
  const old=list.find(l=>l.key===key)
  if(!old||old.locked)return list
  const each=(old.worth??value(old)??5000),not=ids(list)
  const next=old.kind==='coins'?coinLine(each*(.6+dice(c)()*.8)):old.kind==='gem'?gemLine(c,each*(.6+dice(c)()*.8),old.qty,list):old.kind==='art'?artLine(c,each*(.6+dice(c)()*.8),ask.place,old.title):
    old.kind==='thing'?thingLine(c,Math.max(each*2,500),ask.place,not):magicLine(c,(tiers as readonly string[]).includes(old.tier??'')?old.tier as Tier:'Uncommon',ask.place,not)
  return next?list.map(l=>l===old?{...next,key}:l):list
}
/** One more line of a kind, as large as suits this treasure. */
export function oneMore(c:Chance,list:Line[],kind:LineKind,ask:Ask):Line|undefined{
  const b=budgetOf(ask),some=Math.max(1000,b.value*.12),not=ids(list)
  return kind==='coins'?coinLine(some):kind==='gem'?gemLine(c,some,1,list):kind==='art'?artLine(c,some,ask.place):kind==='thing'?thingLine(c,Math.max(500,some),ask.place,not):magicLine(c,weighted(c,b.rarity)!,ask.place,not)
}

// ---- As an entry that waits to be found
export type Hoard={lines:Line[],place:Place,/** When it was handed out. */ given?:string,/** The list as it was last written into the entry. */ text?:string}
const isPlain=(v:unknown):v is Record<string,unknown>=>!!v&&typeof v==='object'&&!Array.isArray(v)
export function hoardOf(r:{kind:string,fields:Record<string,unknown>}):Hoard|undefined{
  const h=r.fields.hoard
  if(r.kind!=='Notes'||!isPlain(h)||!Array.isArray(h.lines))return
  const lines=h.lines.flatMap((v,i):Line[]=>{
    const s=stackIn(v) as Line|undefined
    return s?[{...s,key:typeof s.key==='string'?s.key:String(i),kind:lineKinds.some(([k])=>k===s.kind)?s.kind:'thing'}]:[]
  })
  return {lines,place:places.some(([p])=>p===h.place)?h.place as Place:'',...typeof h.given==='string'?{given:h.given}:{},...typeof h.text==='string'?{text:h.text}:{}}
}
export const lineText=(l:Line,value:(s:Stack)=>number|undefined=()=>undefined)=>{
  const each=l.worth??value(l)
  return l.kind==='coins'?coins(l.worth??0):(l.qty>1?l.qty+' × ':'')+nameOf(l)+(each?` (${coins(each)}${l.qty>1?' each':''})`:'')
}
/** The same words for older versions and for print. */
export const hoardText=(lines:Line[],value?:(s:Stack)=>number|undefined)=>lines.map(l=>'- '+lineText(l,value)).join('\n')
export const purseOf=(lines:Line[])=>lines.filter(l=>l.kind==='coins').reduce((n,l)=>n+(l.worth??0)*l.qty,0)
export const goodsOf=(lines:Line[])=>lines.filter(l=>l.kind!=='coins')
export const stackOf=({id,title,qty,as,worth,note,kind}:Line):Stack=>({id,title,qty,...as?{as}:{},...worth!==undefined?{worth}:{},...note?{note}:{},...kind==='gem'||kind==='art'?{look:kind}:{}})
