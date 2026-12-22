// Every library list the campaign views use is looked up here.
import {categories,tabOf,monsters} from '../library/data.ts'

export {monsters}

export const knownReference=(id:string)=>categories.includes(id.split('/')[0])
export const referenceTab=(id:string)=>tabOf(id.split('/')[0])

export async function searchReferences(query:string){
  const {lookup}=await import('../library/lists.ts')
  return lookup(query)
}
