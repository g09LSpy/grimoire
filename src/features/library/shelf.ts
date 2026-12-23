// Everything one visit to a library tab works with, read once when the tab opens.
import type {Context} from '../../core/context.ts'
import type {VaultRecord as Row} from '../../sync/vault.ts'
import {pictureUrl} from '../../ui/picture.ts'
import {plateOf} from '../campaign/ui.ts'
import {pictureRows} from './pictures.ts'
import type {Item} from './data.ts'
import {craftReferences,groupsFor,recipeItems,shelfItems} from './lists.ts'

export const favouritesOf=(campaign?:Row):string[]=>
  Array.isArray(campaign?.fields.favourites)?campaign.fields.favourites as string[]:[]

// Creatures in saved encounters, most recently edited encounter first.
export const recentFoes=(prep:Row[]):string[]=>[...prep].sort((a,b)=>b.updatedAt.localeCompare(a.updatedAt))
  .flatMap(x=>Array.isArray(x.fields.foes)?x.fields.foes.map(v=>v?.id):[])

export async function openShelf({tab,records,assets}:Context){
  const kind=tab==='Rules'?'Homebrew':tab
  const groups=groupsFor(tab)
  const rows=(k:string)=>records.filter(r=>r.kind===k)
  const heroes=rows('Characters'),recipes=recipeItems(records),campaign=rows('Campaign')[0]
  const favourites=favouritesOf(campaign)
  const used=tab==='Monsters'?recentFoes(rows('Prep')):[]
  const items=await shelfItems(records,kind,groups)
  const craftRules=tab==='Gear'?await craftReferences():[]
  const rowsById=new Map(records.map(r=>[r.id,r])),byId=new Map([...recipes,...items].map(x=>[x.id,x]))
  const row=(id:string)=>rowsById.get(id)!
  const find=(id:string):Item=>byId.get(id)!
  const blobs=new Map(assets.map(a=>[a.id,a.blob]))
  /** The picture the DM gave an entry. */
  const pictures=pictureRows(records)
  const chosen=(x:Item)=>(x.custom?rowsById:pictures).get(x.id)
  /** The painting of the app that the DM chose for it. */
  const plateFor=(x:Item)=>{const r=chosen(x);return r&&plateOf(r)}
  const picture=(x:Item)=>pictureUrl(blobs.get(chosen(x)?.imageId??''))??plateFor(x)?.file
  return {
    records,picture,plateFor,tab,monster:tab==='Monsters',gear:tab==='Gear',kind,groups,rows,row,find,
    heroes,recipes,campaign,favourites,used,items,craftRules
  }
}
export type Shelf=Awaited<ReturnType<typeof openShelf>>
