import {itemCategories,masteries,rarities,weaponProperties,type Damage,type Extra,type Item} from './schema.ts'
import {parseDice,signed} from './calc.ts'
import {bullet,capital,commas,digits,extraBullets,extraSections,join,lines,clean,readBullet,tidy} from './text.ts'

type Part=Partial<Item>
// Library groups as 0.7.0 shows and filters them.
const armorGroups={Light:'Light Armor (1 Minute to Don or Doff)',Medium:'Medium Armor (5 Minutes to Don and 1 Minute to Doff)',
  Heavy:'Heavy Armor (10 Minutes to Don and 5 Minutes to Doff)',Shield:'Shield (Utilize Action to Don or Doff)'}
const shelves:Record<string,string>={Tool:'Tools','Mount or Vehicle':'Mounts and Vehicles'}
/** The library group that follows from the category, used while the DM has not typed one. */
export function groupOf(i:Item):string{
  if(i.group)return i.group
  if(!i.rarity&&i.category==='Weapon'&&i.weapon?.category&&i.weapon.kind)return i.weapon.category+' '+i.weapon.kind+' Weapons'
  if(!i.rarity&&i.category==='Armor'&&i.armor?.category)return armorGroups[i.armor.category]
  return shelves[i.category??'']??i.category??''
}
export function readGroup(group:string):Part{
  const word=(s:string)=>capital(s.toLowerCase())
  const weapon=/^(Simple|Martial) (Melee|Ranged) Weapons?$/i.exec(group.trim())
  const armor=/^(Light|Medium|Heavy) Armor\b|^(Shield)s?\b/i.exec(group.trim())
  let part:Part={}
  if(weapon)part={category:'Weapon',weapon:{category:word(weapon[1]) as 'Simple',kind:word(weapon[2]) as 'Melee'}}
  else if(armor)part={category:'Armor',armor:{category:word(armor[1]??armor[2]) as 'Light'}}
  else{
    const name=group.trim().toLowerCase()
    const category=itemCategories.find(c=>[c,c+'s',shelves[c]??c].some(s=>s.toLowerCase()===name))
    if(category)part={category}
  }
  return groupOf({schema:1,type:'item',...part})===group?part:{...part,group}
}

const coins:Record<string,number>={cp:1,sp:10,ep:50,gp:100,pp:1000}
/** Reads "15 GP" as copper pieces. */
export function readPrice(text:string){
  const m=/^([\d,]+(?:\.\d+)?) ?([csegp]p)\.?$/i.exec(text.trim())
  const value=m?digits(m[1])*coins[m[2].toLowerCase()]:NaN
  return Number.isSafeInteger(value)?value:undefined
}
const fractions:Record<string,number>={'1/8':.125,'1/4':.25,'1/2':.5,'3/4':.75}
export function readWeight(text:string){
  if(text.trim()==='—')return 0
  const m=/^(?:([\d,]+(?:\.\d+)?))?(?: ?(1\/8|1\/4|1\/2|3\/4))? ?(?:lbs?\.?|pounds?)?$/i.exec(text.trim())
  return m&&(m[1]||m[2])?digits(m[1]??'0')+(fractions[m[2]]??0):undefined
}
export function writeWeight(n:number){
  if(!n)return '—'
  const whole=Math.floor(n),part=Object.entries(fractions).find(([,v])=>v===n-whole)?.[0]
  if(part)return [whole?whole.toLocaleString('en-US'):'',part].filter(Boolean).join(' ')+' lb.'
  return n.toLocaleString('en-US',{maximumFractionDigits:3})+' lb.'
}
export function readWeaponDamage(text:string):Damage[]|undefined{
  const list=text.split(/ plus | \+ (?=\d+d\d+ [A-Za-z])/).map(part=>{
    const m=/^(\d[\dd+\- ]*?)(?: ([A-Za-z]+))?(?: damage)?$/.exec(part.trim())
    return m&&parseDice(m[1])?{dice:m[1],...(m[2]?{type:capital(m[2])}:{})}:undefined
  })
  return list.every(Boolean)?list as Damage[]:undefined
}
export const writeWeaponDamage=(list:Damage[]|undefined)=>(list??[]).map(d=>d.dice+(d.type?' '+d.type:'')).join(' plus ')
type Weapon=NonNullable<Item['weapon']>
/** Undefined when none of it is a weapon property, so that a free note is not mistaken for one. */
export function readProperties(text:string):Weapon|undefined{
  const weapon:Weapon={},properties:string[]=[]
  for(const part of commas(text==='—'?'':text)){
    const range=/^(Thrown|Ammunition) \(Range (\d+\/\d+)(?:; ([^()]+))?\)$/i.exec(part),versatile=/^Versatile \((\d+d\d+)\)$/i.exec(part)
    if(range&&!weapon.range){
      weapon.range=range[2]
      if(range[3])weapon.ammunition=range[3]
      properties.push(capital(range[1].toLowerCase()))
    }else if(versatile){weapon.versatile=versatile[1];properties.push('Versatile')}
    else properties.push(part)
  }
  if(text!=='—'&&!properties.some(p=>weaponProperties.some(w=>p.toLowerCase().startsWith(w.toLowerCase()))))return
  return {...weapon,properties}
}
export const writeProperties=(w:Weapon|undefined)=>(w?.properties??[]).map(p=>{
  if(p==='Versatile'&&w!.versatile)return p+' ('+w!.versatile+')'
  if((p==='Thrown'||p==='Ammunition')&&w!.range)return p+' (Range '+w!.range+(p==='Ammunition'&&w!.ammunition?'; '+w!.ammunition:'')+')'
  return p
}).join(', ')
const none=(s:string)=>/^(no|none|—|-)$/i.test(s)
export function readAttunement(text:string):Part|undefined{
  const s=text.trim(),m=/^(?:requires attunement\b)?\s*(?:by (.+))?$/i.exec(s)
  if(none(s))return {}
  if(/^(yes|true|required)$/i.test(s))return {attunement:true}
  return m?{attunement:true,attunementBy:m[1]}:undefined
}
export const writeAttunement=(i:Item)=>i.attunement?'Requires Attunement'+(i.attunementBy?' by '+i.attunementBy:''):''
const tier=/\b(Very Rare|Common|Uncommon|Rare|Legendary|Artifact)\b/gi
export function readRarity(text:string):Part|undefined{
  const s=text.trim(),exact=rarities.find(r=>r.toLowerCase()===s.toLowerCase())
  if(exact)return {rarity:exact}
  if(/^rarity varies$/i.test(s))return {rarity:'Varies'}
  return s.match(tier)?{rarity:'Varies',rarityNote:s}:undefined
}
/** 0.7.0 lists the tiers it finds and leaves "Rarity Varies" empty. */
export const writeRarity=(i:Item)=>i.rarityNote?.match(tier)?.join(', ')??(i.rarity==='Varies'?'':i.rarity??'')

const stats:Record<string,(text:string)=>Part|undefined>={
  Damage:s=>{const damage=readWeaponDamage(s);return damage&&{weapon:{damage}}},
  Properties:s=>{const weapon=readProperties(s);return weapon&&{weapon}},
  Mastery:s=>masteries.includes(s)?{weapon:{mastery:s}}:undefined,
  Cost:s=>{const price=readPrice(s);return price===undefined?undefined:{price}},
  Weight:s=>{const weight=readWeight(s);return weight===undefined?undefined:{weight}},
  'Armor Class (AC)'(s){
    const m=/^(\+)?(\d+)( \+ Dex modifier(?: \(max (\d+)\))?)?$/.exec(s)
    return m?{armor:{ac:Number(m[2]),...(m[1]?{category:'Shield' as const}:m[3]?(m[4]?{dexCap:Number(m[4])}:{}):{dexCap:0})}}:undefined
  },
  Strength:s=>{const m=/^(?:Str )?(\d+)$/.exec(s);return none(s)?{}:m?{armor:{strength:Number(m[1])}}:undefined},
  Stealth:s=>none(s)?{}:s==='Disadvantage'?{armor:{stealth:true}}:undefined,
  Bonus:s=>/^[+-]\d+$/.test(s)?{bonus:Number(s)}:undefined,
  Recharge:s=>({recharge:s})
}
const title=new RegExp('^_('+['Armor','Weapon','Wondrous Item','Potion','Ring','Rod','Staff','Wand','Scroll'].join('|')+
  ')(?: \\(([^()]+)\\))?, (.+?)(?: \\((Requires Attunement[^()]*)\\))?_\\s*$')
export const merge=(a:Part,b:Part):Part=>({...a,...b,...(a.weapon||b.weapon?{weapon:{...a.weapon,...b.weapon}}:{}),
  ...(a.armor||b.armor?{armor:{...a.armor,...b.armor}}:{})})
/** Reads the header and detail lines of an SRD item. Everything else stays in `text`. */
export function parseItem(source:string):Part&{text?:string,extra?:Extra[]}{
  let part:Part={}
  const free:string[]=[],extra:Extra[]=[],costs:string[]=[],done=new Set<string>(),all=lines(source)
  const first=all.findIndex(s=>s.trim()),head=title.exec(all[first]??'')
  const rarity=head&&readRarity(head[3])
  if(head&&rarity)part={category:head[1],base:head[2],...rarity,...(head[4]?readAttunement(head[4]):{})}
  let prose=false
  for(const [i,line] of all.entries()){
    if(rarity&&i===first)continue
    const row=readBullet(line)??readBullet('- '+line)
    if(line.trim()&&!row)prose=true
    // Several SRD entries print the cost a second time.
    if(row?.label==='Cost'&&costs.includes(row.text))continue
    const known=row&&!prose&&Object.hasOwn(stats,row.label)
    // A label that was read already keeps its first value. The second line stays as it was written.
    const read=known&&!done.has(row.label)?stats[row.label](row.text):undefined
    if(read&&row){part=merge(part,read);done.add(row.label)}
    else if(known)extra.push(row)
    else free.push(line)
    if(known&&row.label==='Cost')costs.push(row.text)
  }
  return {...part,text:tidy(free.join('\n')),...(extra.length?{extra}:{})}
}
/** Labels that have their own 0.7.0 field. The text repeats one only when that field already shows another value. */
const tiles:Record<string,(i:Item)=>unknown>={Weight:i=>i.weight!==undefined,Rarity:writeRarity,Damage:i=>i.weapon?.damage?.length,
  Properties:i=>writeProperties(i.weapon),Attunement:i=>i.attunement}
const inTile=(i:Item,x:Extra)=>Object.hasOwn(tiles,x.label)&&!tiles[x.label](i)&&i.extra?.find(y=>y.label===x.label)===x
export function renderItem(i:Item){
  const a=i.armor,limit=a?.dexCap===0?'':' + Dex modifier'+(a?.dexCap?' (max '+a.dexCap+')':'')
  const rarity=i.rarityNote??(i.rarity==='Varies'||!i.rarity?'Rarity Varies':i.rarity),header=i.base||i.rarityNote||i.rarity==='Varies'
  const rows=[
    a?.ac===undefined?'':bullet('Armor Class (AC)',a.category==='Shield'?signed(a.ac):a.ac+limit),
    a?.strength?bullet('Strength','Str '+a.strength):'',a?.stealth?bullet('Stealth','Disadvantage'):'',
    i.weapon?.mastery?bullet('Mastery',i.weapon.mastery):'',i.bonus===undefined?'':bullet('Bonus',signed(i.bonus)),
    i.recharge?bullet('Recharge',i.recharge):'',
    ...extraBullets(i.extra?.filter(x=>!inTile(i,x)))]
  return join([
    header&&'_'+(i.category??'Item')+(i.base?' ('+i.base+')':'')+', '+rarity+
      (i.attunement?' ('+writeAttunement(i)+')':'')+'_',
    rows.filter(Boolean).join('\n'),i.text,...extraSections(i.extra)])
}
export const finishItem=(part:Part):Item=>clean({schema:1,type:'item',...part} as Item)
