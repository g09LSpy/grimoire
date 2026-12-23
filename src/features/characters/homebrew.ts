// Campaign homebrew as the character builder uses it: options for its lists and numbers for the engine.
import type {VaultRecord as Row} from '../../sync/vault.ts'
import {armorClass} from '../../homebrew/calc.ts'
import type {Brew,BrewOf,BrewType} from '../../homebrew/schema.ts'
import {brewOf,completeGear} from '../library/catalog.ts'
import {category,custom,type Item} from '../library/data.ts'
import {useHomebrew,type Homebrew} from './engine.ts'

/** Lists of the builder that campaign homebrew can add to. */
export const optionGroups=['species','feats','spells','classes','subclasses','backgrounds','equipment']
export const groupOf=(row:Row)=>row.kind==='Gear'?'equipment':row.kind==='Homebrew'?custom(row).group:''

const armorNames=(b:BrewOf<'item'>)=>(b.armor?.category??'Light')+(b.armor?.category==='Shield'?'':' Armor')
const weaponNames=(b:BrewOf<'item'>)=>(b.weapon?.category??'Simple')+' '+(b.weapon?.kind??'Melee')+' Weapons'

/** What an option of each list needs beside its title and text. Undefined when a sheet cannot use the entry. */
function details(brew:Brew|undefined,equipment:Item[]):Record<string,unknown>|undefined{
  switch(brew?.type){
    case 'spell':return {level:brew.level,school:brew.school,classes:brew.classes??[],ritual:!!brew.ritual,
      concentration:!!brew.concentration}
    case 'subclass':return {parent:brew.parent??''}
    case 'background':return {abilities:brew.abilities??[],feat:brew.feat??'',skills:brew.skills??[],equipment:brew.equipment??''}
    case 'item':{
      const item=completeGear(brew,equipment)
      if(item.category==='Armor'&&item.armor?.ac!==undefined)return {group:armorNames(item),brew:item}
      return item.category==='Weapon'?{group:weaponNames(item),brew:item}:undefined
    }
    default:return {}
  }
}

export function campaignOption(row:Row,equipment:Item[]){
  const brew=brewOf(row),more=details(brew,equipment)
  return more&&{id:row.id,title:row.title,body:'Homebrew · '+row.body,brew,...more}
}

/** Numbers by title. Only the entries a character uses are ever read. */
export function homebrewSource(rows:Row[],equipment:Item[]):Homebrew{
  const byTitle=new Map<string,Row>()
  for(const row of rows){
    const key=groupOf(row)+'/'+row.title
    if(optionGroups.includes(groupOf(row))&&!byTitle.has(key))byTitle.set(key,row)
  }
  const find=<T extends BrewType>(group:string,title:string,type:T)=>{
    const brew=brewOf(byTitle.get(group+'/'+title))
    return brew?.type===type?brew as BrewOf<T>:undefined
  }
  const gear=(title:string)=>{
    const brew=find('equipment',title,'item')
    return brew&&completeGear(brew,equipment)
  }
  return {
    classOf(name){
      const brew=find('classes',name,'class')
      return brew&&{die:brew.die??8,saves:brew.saves??[],primary:brew.primary?.[0]??'STR',casting:brew.casting}
    },
    subclassOf(name){
      const brew=find('subclasses',name,'subclass')
      return brew&&{parent:brew.parent??'',casting:brew.casting}
    },
    armorOf(name){
      const item=gear(name),ac=item&&armorClass(item)
      return item&&ac!==undefined&&item.armor?.category!=='Shield'?{ac,cap:item.armor?.dexCap}:undefined
    },
    shieldOf(name){
      const item=gear(name)
      return item?.armor?.category==='Shield'?armorClass(item):undefined
    },
    weaponBonus:name=>{
      const item=gear(name)
      return item?.category==='Weapon'?item.bonus??0:0
    }
  }
}

/** Makes sheets and roster cards count with the campaign's homebrew. */
export async function registerHomebrew(rows:Row[]){
  const equipment=await category('equipment').catch(()=>[])
  useHomebrew(homebrewSource(rows,equipment))
}
