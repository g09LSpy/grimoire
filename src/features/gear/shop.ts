// Shops: what they are, what they sell and how a new one is made up. A shop is a place of the campaign, so it can lie on a
// map, be planned for tonight and be linked like any other. What it sells stands in `fields.shop` of that entry.
import {entry} from '../../core/journal.ts'
import type {VaultRecord as Row} from '../../sync/vault.ts'
import {dossier,links} from '../campaign/engine.ts'
import type {Item} from '../library/data.ts'
import {looseId,quietly,stackIn,type Stack} from './holding.ts'
import {gearKind,isMagic,shelfOf} from './kinds.ts'
import {between,dice,draw,graded,pick,weighted,sources,type Chance,type Offer,type Source} from './pool.ts'
import {precious,rounded} from './treasure.ts'
import {shopKinds,shopTable,type ShopKind} from './words.ts'
import {isSpent,tierWorth,worthOf,type Tier} from './worth.ts'

/** One line on the shelf. `price` is what it costs before haggling, in copper each. Without one the DM names it. */
export type Good=Stack&{price?:number,/** Put there by the DM or the party. New stock leaves it alone. */ kept?:boolean}
export const towns=[['village','Village'],['town','Town'],['city','City']] as const
export type Town=typeof towns[number][0]
export type Shop={kind:ShopKind,town:Town,stock:Good[],/** Percent of the listed price, after haggling. */ rate:number,/** The coins it has to buy things with, in copper. */ till:number,/** What the party notices. */ oddity?:string,/** Where new stock comes from. */ source?:Source}

const isPlain=(v:unknown):v is Record<string,unknown>=>!!v&&typeof v==='object'&&!Array.isArray(v)
const whole=(v:unknown,or=0)=>Number.isSafeInteger(v)&&Number(v)>=0?Number(v):or
export const leastRate=50,mostRate=200
export function shopOf(r:Row):Shop|undefined{
  const s=r.fields.shop
  if(r.kind!=='Places'||!isPlain(s))return
  const stock=(Array.isArray(s.stock)?s.stock:[]).flatMap((v):Good[]=>{
    const g=stackIn(v) as Good|undefined
    if(!g)return []
    const {price,...rest}=g
    return [typeof price==='number'&&price>=0?{...rest,price:Math.round(price)}:rest]
  })
  return {kind:shopKinds.some(([k])=>k===s.kind)?s.kind as ShopKind:'general',town:towns.some(([t])=>t===s.town)?s.town as Town:'town',stock,
    rate:Math.min(mostRate,Math.max(leastRate,whole(s.rate,100))),till:whole(s.till),...typeof s.oddity==='string'&&s.oddity?{oddity:s.oddity}:{},...sources.some(([k])=>k===s.source)?{source:s.source as Source}:{}}
}
export const isShop=(r:Row)=>shopOf(r)!==undefined
export function setShop(r:Row,change:Partial<Shop>,how:{whole?:boolean}={}):Row{
  const old=isPlain(r.fields.shop)?r.fields.shop:{},lost=change.stock&&Array.isArray(old.stock)?old.stock.filter(g=>!stackIn(g)):[]
  return quietly(r,{shop:{...old,...change,...change.stock?{stock:[...change.stock,...lost]}:{}}},how)
}
export const keeperRole='Keeper'
export const keeperOf=(r:Row,rows:Row[])=>{const id=links(r).find(l=>l.role===keeperRole)?.id;return id?rows.find(x=>x.id===id):undefined}
export function setKeeper(r:Row,id?:string):Row{
  const rest=(Array.isArray(r.fields.relations)?r.fields.relations:[]).filter(l=>l?.role!==keeperRole)
  return quietly(r,{relations:id?[...rest,{role:keeperRole,id}]:rest})
}
export const kindName=(k:ShopKind)=>shopKinds.find(([id])=>id===k)![1]
export const townName=(t:Town)=>towns.find(([id])=>id===t)![1]

// ---- What each kind sells. The weight says how much it belongs there; 0 is never.
const cloth=/\b(clothes|costume|robe|blanket|bedroll|tent|backpack|pouch|sack)\b/i,trail=/\b(rations|torch|rope|oil|lamp|lantern|candle|waterskin|tinderbox|crowbar|shovel|ladder|sack|bucket|pole|chain|lock|pack|spikes)\b/i
const healing=/\bhealing\b|healer/i,odd=/thieves|poison|disguise|forgery|manacles|caltrops|hunting trap|ball bearings|crowbar|lock\b/i
const kindIn=(x:Item,...list:string[])=>list.includes(gearKind(x))
const tastes:Record<ShopKind,(x:Item)=>number>={
  general:x=>isMagic(x)?0:shelfOf(x)==='gear'?(trail.test(x.title)?5:3):shelfOf(x)==='tool'?1:kindIn(x,'food','rope','lamp')?3:x.custom&&shelfOf(x)==='other'?3:0,
  smithy:x=>['weapon','armor'].includes(shelfOf(x))?4:/smith|chain|manacles|crowbar|spikes|caltrops|hammer/i.test(x.title)&&!isMagic(x)?1:0,
  alchemist:x=>gearKind(x)==='potion'?5:/acid|alchemist|oil\b|herbalism|vial|antitoxin|glue|solvent|perfume|dust of|holy water/i.test(x.title)?3:0,
  arcane:x=>isMagic(x)?(['weapon','armor'].includes(shelfOf(x))?1:gearKind(x)==='scroll'?8:4):/arcane focus|component pouch|spellbook|\bbook\b|\bink\b|parchment|paper|magnifying|calligrapher|crystal/i.test(x.title)?3:0,
  temple:x=>healing.test(x.title)?6:kindIn(x,'holy')?5:/holy|priest|candle|lamp|incense|druidic|prayer/i.test(x.title)?3:isMagic(x)&&kindIn(x,'amulet','scroll')?2:0,
  tailor:x=>kindIn(x,'cloak','boots','gloves','belt','hat')?5:cloth.test(x.title)||/weaver|cobbler|leatherworker|disguise/i.test(x.title)?3:0,
  jeweller:x=>kindIn(x,'ring','amulet')?5:kindIn(x,'gem','mirror')||/jeweler|signet/i.test(x.title)?3:0,
  stable:x=>/^mounts and other animals$|tack|vehicle/i.test(String(x.group))||kindIn(x,'mount','vehicle')?4:/rope|blanket|bucket|feed/i.test(x.title)?1:0,
  market:x=>isMagic(x)||['weapon','armor','mount'].includes(shelfOf(x))&&(x.price??1e9)>300?0:kindIn(x,'food','cloak','instrument','bag','bottle')?4:(x.price??1e9)<=1000?2:0,
  fence:x=>odd.test(x.title)?4:kindIn(x,'dagger')?2:isMagic(x)?1.5:0}
export const sells=(kind:ShopKind,x:Item)=>tastes[kind](x)
// Magic items: common ones in a town, uncommon and rare ones "usually only in cities", SRD 5.2.1. Anything rarer is not for sale.
const reach:Record<Town,{lines:number,most:number,till:[number,number],magic:Partial<Record<Tier,number>>}>={
  village:{lines:7,most:7500,till:[50,150],magic:{}},town:{lines:11,most:80000,till:[300,1200],magic:{Common:1}},
  city:{lines:16,most:2e6,till:[1500,6000],magic:{Common:1,Uncommon:1,Rare:.35}}}
// How often a line is magic, where the town has any.
const magicShare:Record<ShopKind,number>={general:0,smithy:.2,alchemist:.5,arcane:.7,temple:.35,tailor:.3,jeweller:.35,stable:0,market:0,fence:.5}

function howMany(c:Chance,x:Item,worth=1000){
  if(isMagic(x))return isSpent(x)||gearKind(x)==='scroll'?between(c,1,worth>=20000?1:3):1
  return worth<=100?between(c,3,12):worth<=1000?between(c,2,6):worth<=10000?between(c,1,3):1
}
const goodOf=(c:Chance,o:Offer):Good=>({id:o.item.id,title:o.item.title,...o.version.as?{as:o.version.as}:{},qty:howMany(c,o.item,o.worth),...o.version.base?{worth:o.worth}:{},...o.worth===undefined?{}:{price:Math.max(1,Math.round(o.worth))}})
/** A jeweller sells stones, and a fence whatever fell off a cart. They have no entry of their own. */
function looseGood(c:Chance,town:Town,stock:Good[]):Good{
  const price=rounded(10**(3+dice(c)()*(Math.log10(Math.min(reach[town].most,1e6))-3)),1),name=graded(c,'Gemstone',precious(price),stock.map(g=>g.title.toLowerCase()))||'gemstone'
  return {id:looseId(),title:name[0].toUpperCase()+name.slice(1),qty:between(c,1,price>50000?1:4),price,worth:price,look:'gem'}
}
export type Plan={kind:ShopKind,town:Town}
/** One more thing for the shelf, other than what lies there. */
export function newGood(c:Chance,{kind,town}:Plan,stock:Good[]):Good|undefined{
  const not=new Set(stock.map(g=>g.id)),{most,magic}=reach[town]
  if(c.source!=='own'&&(kind==='jeweller'&&dice(c)()<.45||kind==='fence'&&dice(c)()<.15))return looseGood(c,town,stock)
  const rarity=dice(c)()<magicShare[kind]?weighted(c,Object.entries(magic) as [Tier,number][]):undefined
  const plain=()=>pick(c,{suits:x=>isMagic(x)?0:sells(kind,x),most,not,unknown:true})
  const special=()=>rarity&&pick(c,{suits:x=>isMagic(x)?sells(kind,x):0,tier:rarity,most:tierWorth[rarity]!+2e5,not})
  // A homebrew magic item without a rarity has no table to go by. It may still be sold, for a price the DM names.
  const own=()=>c.source==='own'?pick(c,{suits:x=>x.custom?sells(kind,x):0,not,unknown:true}):undefined
  const found=special()||plain()||own()
  return found&&goodOf(c,found)
}
const order=(a:Good,b:Good)=>(a.price??Infinity)-(b.price??Infinity)||a.title.localeCompare(b.title)
/** Fills the shelf up to what is usual for the place. What is kept stays. */
export function newStock(c:Chance,plan:Plan,kept:Good[]=[],/** So many new ones at least, however much is kept. */ fresh=0):Good[]{
  const stock=[...kept],lines=Math.max(reach[plan.town].lines+between(c,-1,2),kept.length+fresh)
  while(stock.length<lines){
    const next=newGood(c,plan,stock)
    if(!next)break
    stock.push(next)
  }
  return stock.sort(order)
}
export const newTill=(c:Chance,town:Town)=>between(c,...reach[town].till)*100
export const newName=(c:Chance,kind:ShopKind,now='')=>draw(c,shopTable(kind),now)
export const newOddity=(c:Chance,now='')=>draw(c,'Shop oddity',now)

export function newShop(title:string,shop:Shop,keeper?:string):Row{
  const made=entry('Places',title,'',{dossier:{Type:'Building'},shop})
  return keeper?{...made,fields:{...made.fields,relations:[{role:keeperRole,id:keeper}]}}:made
}
export const placeOf=(r:Row)=>dossier(r).Region??''

// ---- Buying and selling
export const asked=(g:Good,rate:number)=>g.price===undefined?undefined:Math.max(g.price?1:0,Math.round(g.price*rate/100))
const valuables=/\b(trade goods|gems?|gemstones?|art|art objects?)\b/i
/** Equipment fetches half its cost, and trade goods, gems and art objects keep their full value, SRD 5.2.1. */
export function offered(s:Stack,item?:Item):number|undefined{
  const full=s.worth??(item?worthOf(item,s.as):undefined)
  return full===undefined?undefined:item&&!valuables.test(String(item.group))?Math.floor(full/2):full
}
/** What the shop asks for something the party sold it. */
export const resale=(s:Stack,item?:Item)=>s.worth??(item?worthOf(item,s.as):undefined)
export const sameGood=(a:Omit<Good,'qty'>,b:Omit<Good,'qty'>)=>a.id===b.id&&(a.as??'')===(b.as??'')&&a.price===b.price&&a.worth===b.worth&&(a.note??'')===(b.note??'')
export function stocked(stock:Good[],g:Good):Good[]{
  const same=stock.find(x=>sameGood(x,g))
  return same?stock.map(x=>x===same?{...x,qty:x.qty+g.qty,...g.kept?{kept:true}:{}}:x):[...stock,g].sort(order)
}
export function unstocked(stock:Good[],g:Omit<Good,'qty'>,qty:number):Good[]{
  const same=stock.find(x=>sameGood(x,g))
  if(!same||same.qty<qty)throw Error(same?'There '+(same.qty===1?'is':'are')+' only '+same.qty+' left on the shelf.':'This is no longer on the shelf.')
  return stock.flatMap(x=>x!==same?[x]:x.qty>qty?[{...x,qty:x.qty-qty}]:[])
}
