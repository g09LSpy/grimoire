// Every library list the Gear, Monsters and Rules tabs use is loaded here.
import {categories,category,tabOf,custom,type Item} from './data.ts'
import {isPicture} from './pictures.ts'
import {textOf} from './catalog.ts'
import type {VaultRecord as Row} from '../../sync/vault.ts'

export {lookup} from './catalog.ts'
export const groupsFor=(tab:string)=>categories.filter(k=>tabOf(k)===tab)

export const matches=(x:Item,q:string)=>textOf(x).includes(q)

// Own records come first, then the bundled reference.
export async function shelfItems(records:Row[],kind:string,groups:string[]):Promise<Item[]>{
  return [...records.filter(r=>r.kind===kind&&!isPicture(r)).map(custom),...(await Promise.all(groups.map(category))).flat()]
}

export const recipeItems=(records:Row[])=>records.filter(r=>r.kind==='Recipes').map(custom)

export async function craftReferences(){
  return (await category('rules')).filter(x=>/Brewing|Scribing|Crafting/.test(x.title))
}
