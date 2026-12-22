// Every library list the Gear, Monsters and Rules tabs use is loaded here.
import {categories,category,tabOf,custom,type Item} from './data.ts'
import type {VaultRecord as Row} from '../../sync/vault.ts'

export const groupsFor=(tab:string)=>categories.filter(k=>tabOf(k)===tab)

export const matches=(x:Item,q:string)=>[x.title,x.group,x.body].join(' ').toLowerCase().includes(q)

// Own records come first, then the bundled reference.
export async function shelfItems(records:Row[],kind:string,groups:string[]):Promise<Item[]>{
  return [...records.filter(r=>r.kind===kind).map(custom),...(await Promise.all(groups.map(category))).flat()]
}

export const recipeItems=(records:Row[])=>records.filter(r=>r.kind==='Recipes').map(custom)

export async function craftReferences(){
  return (await category('rules')).filter(x=>/Brewing|Scribing|Crafting/.test(x.title))
}

// Title matches first. Used by the search palette and by campaign reference links.
export async function lookup(query:string){
  const q=query.toLowerCase().trim()
  if(!q)return []
  const all=(await Promise.all(categories.map(category))).flat()
  const elsewhere=(x:Item)=>Number(!x.title.toLowerCase().includes(q))
  return all.filter(x=>matches(x,q)).sort((a,b)=>elsewhere(a)-elsewhere(b))
    .slice(0,40).map(x=>({tab:tabOf(x.id.split('/')[0]),title:x.title,id:x.id}))
}
