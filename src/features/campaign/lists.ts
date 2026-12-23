// Every library list the campaign views use is looked up here.
import {categories,category,tabOf,monsters} from '../library/data.ts'

export {monsters}

export const knownReference=(id:string)=>categories.includes(id.split('/')[0])
export const referenceTab=(id:string)=>tabOf(id.split('/')[0])

// Official items with their weight and their price in copper.
export async function officialGoods(){
  const items=(await Promise.all(['equipment','magic-items'].map(category))).flat()
  return new Map(items.map(x=>[x.id,{title:x.title,weight:x.weight,price:x.price}]))
}

export async function searchReferences(query:string){
  const {lookup}=await import('../library/lists.ts')
  return lookup(query)
}
