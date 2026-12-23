// One lookup over the SRD files and the campaign's homebrew: by id, by text, and as structured data.
import type {VaultRecord as Row} from '../../sync/vault.ts'
import {fromOfficial,lift,type Lifted} from '../../homebrew/convert.ts'
import type {Brew,BrewOf,Item as Gear} from '../../homebrew/schema.ts'
import {categories,category,custom,tabOf,type Item} from './data.ts'

const tabs:Record<string,string>={Monsters:'Monsters',Gear:'Gear',Recipes:'Gear',Homebrew:'Rules'}
/** The library tab a record is shown in, or undefined for a campaign record. */
export const tabOfRecord=(r:{kind:string}):string|undefined=>Object.hasOwn(tabs,r.kind)?tabs[r.kind]:undefined
export const homebrewItems=(rows:Row[])=>rows.filter(tabOfRecord).map(custom)

const texts=new WeakMap<Item,string>()
/** Searchable text in lower case, made once per entry. */
export function textOf(x:Item){
  let text=texts.get(x)
  if(text===undefined)texts.set(x,text=[x.title,x.group,x.body].join(' ').toLowerCase())
  return text
}

/** `rebuilt`: these flat fields were edited by an older version, so the structure was read from them again. */
export type Structure=Lifted&{rebuilt?:string[]}
const structures=new WeakMap<Row,Structure>()
export function structured(row:Row):Structure{
  let found=structures.get(row)
  if(found)return found
  found=lift(row)
  // A record that only has structured data was not edited by an older version.
  const edited=found.status==='stored'&&(found.drift.some(k=>k!=='body')||found.drift.length&&row.body.trim())
  if(edited&&found.status==='stored'){
    const again=lift(row,true)
    if(again.status==='lifted')found={...again,rebuilt:found.drift}
  }
  structures.set(row,found)
  return found
}
export function brewOf(row:Row|undefined):Brew|undefined{
  const found=row&&structured(row)
  return found&&'brew' in found?found.brew:undefined
}

const officialBrews=new WeakMap<Item,Brew|undefined>()
/** Structured form of an SRD entry. Undefined for rules and glossary, which are only read. */
export function officialBrew(x:Item):Brew|undefined{
  if(!officialBrews.has(x)){
    let brew:Brew|undefined
    try{brew=fromOfficial(x.id.split('/')[0],x).brew}catch{brew=undefined}
    officialBrews.set(x,brew)
  }
  return officialBrews.get(x)
}

export const isOfficial=(id:string)=>categories.includes(id.split('/')[0])&&id.includes('/')
export async function officialItem(id:string){
  return isOfficial(id)?(await category(id.split('/')[0])).find(x=>x.id===id):undefined
}

const bodyKeys={weapon:'weapon',armor:'armor'} as const
/** A magic weapon or armor often only says what it applies to. Its numbers then come from that SRD item. */
export function completeGear(item:BrewOf<'item'>,equipment:Item[]):Gear{
  const key=item.category==='Weapon'?bodyKeys.weapon:item.category==='Armor'?bodyKeys.armor:undefined
  const has=key==='weapon'?item.weapon?.damage?.length:item.armor?.ac!==undefined
  if(!key||has||!item.base)return item
  const wanted=item.base.trim().toLowerCase()
  const source=equipment.find(x=>[wanted,wanted+' armor'].includes(x.title.toLowerCase()))
  const base=source&&officialBrew(source)
  return base?.type==='item'&&base[key]?{...item,[key]:{...base[key],...item[key]}}:item
}

export type Hit={tab:string,title:string,id:string,custom:boolean}
/** Title matches first, homebrew before SRD entries of equal rank. */
export async function lookup(query:string,records:Row[]=[]):Promise<Hit[]>{
  const q=query.toLowerCase().trim()
  if(!q)return []
  const official=(await Promise.all(categories.map(category))).flat()
  const kinds=new Map(records.map(r=>[r.id,r]))
  const rank=(x:Item)=>{
    const title=x.title.toLowerCase()
    return title===q?0:title.startsWith(q)?1:title.includes(q)?2:3
  }
  return [...homebrewItems(records),...official].filter(x=>textOf(x).includes(q))
    .map(x=>({x,at:rank(x)})).sort((a,b)=>a.at-b.at).slice(0,40)
    .map(({x})=>({
      tab:x.custom?tabOfRecord(kinds.get(x.id)!)!:tabOf(x.id.split('/')[0]),title:x.title,id:x.id,custom:Boolean(x.custom)
    }))
}
