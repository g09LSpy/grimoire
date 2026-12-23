// Every list the builder offers is looked up here, so catalog changes stay in one file.
import type {VaultRecord as Row} from '../../sync/vault.ts'
import {catalog} from './catalog.ts'
import type {Hero} from './draft.ts'
import {officialArmor,useHomebrew} from './engine.ts'
import {campaignOption,groupOf,homebrewSource,optionGroups} from './homebrew.ts'
import {officialBrew} from '../library/catalog.ts'
import type {Brew,BrewOf,BrewType} from '../../homebrew/schema.ts'

export type Catalog=Awaited<ReturnType<typeof catalog>>
export const names=(rows:{title:string}[])=>rows.map(r=>r.title)

// Campaign options are local additions. Never shadow an official option.
// Push into the existing arrays: origin() reads the same backgrounds array.
export function addCampaignOptions(data:Catalog,rows:Row[]){
  const taken=new Map(optionGroups.map(g=>[g,new Set(names((data as any)[g]))]))
  for(const row of rows){
    const group=groupOf(row),titles=taken.get(group)
    if(!titles||titles.has(row.title)||Object.hasOwn(Object.prototype,row.title))continue
    if(group==='equipment'&&officialArmor(row.title))continue
    const option=campaignOption(row,data.equipment as any)
    if(!option)continue
    titles.add(row.title)
    ;(data as any)[group].push(option)
  }
}

export async function loadCatalog(rows:Row[]){
  const data=await catalog()
  useHomebrew(homebrewSource(rows,[...data.equipment] as any))
  addCampaignOptions(data,rows)
  return data
}

// The library and campaign options, without this character's own rules.
export const shared=(data:Catalog,group:string):any[]=>(data as any)[group]||[]

export const list=(data:Catalog,c:Hero,group:string):any[]=>[...shared(data,group),...c.brew.filter(r=>r.group===group)]

const indexes=new WeakMap<object,Map<string,{size:number,rows:Map<string,any>}>>()
function shelved(data:Catalog,group:string){
  const groups=indexes.get(data)??new Map();indexes.set(data,groups)
  const all=shared(data,group),known=groups.get(group)
  if(known?.size===all.length)return known.rows as Map<string,any>
  const rows=new Map<string,any>()
  for(const r of all)if(!rows.has(r.title))rows.set(r.title,r)
  groups.set(group,{size:all.length,rows})
  return rows
}
/** The option of this name, from the library, the campaign or the character's own rules. */
export const offered=(data:Catalog,c:Hero,group:string,title:string):any=>shelved(data,group).get(title)??c.brew.find(r=>r.group===group&&r.title===title)

/** Structured data of a chosen option, SRD or homebrew. Undefined for a rule written on the character itself. */
export function optionBrew<T extends BrewType>(data:Catalog,c:Hero,group:string,title:string,type:T):BrewOf<T>|undefined{
  const rule=offered(data,c,group,title)
  const brew:Brew|undefined=rule?.brew??(rule?.id?officialBrew(rule):undefined)
  return brew?.type===type?brew as BrewOf<T>:undefined
}

// A homebrew class that uses, say, the Druid list can be chosen as a filter itself.
export function spellData(data:Catalog,c:Hero){
  const borrowed=data.classes.flatMap(k=>{
    const brew=k.brew
    return brew?.type==='class'&&brew.casting?.list?[{title:k.title,list:brew.casting.list}]:[]
  })
  const spells=list(data,c,'spells').map(s=>{
    const more=borrowed.filter(k=>s.classes?.includes(k.list)).map(k=>k.title)
    return more.length?{...s,classes:[...new Set([...s.classes,...more])]}:s
  })
  return {...data,spells}
}

// Library records used by this character, so the entry links back to them.
export function referencesFor(data:Catalog,c:Hero){
  const used=[...c.spells,...c.feats,...c.levels,c.subclass,...Object.values(c.paths),c.background,c.species,c.weapon,c.armor,c.shieldItem]
  return Object.values(data).flat()
    .filter(x=>used.includes(x.title)&&'id' in x&&x.id)
    .map(x=>({kind:'Reference',id:(x as any).id}))
}
