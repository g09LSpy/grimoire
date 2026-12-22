// Every list the builder offers is looked up here, so catalog changes stay in one file.
import type {VaultRecord as Row} from '../../sync/vault.ts'
import {catalog} from './catalog.ts'
import type {Hero} from './draft.ts'

export type Catalog=Awaited<ReturnType<typeof catalog>>
export const names=(rows:{title:string}[])=>rows.map(r=>r.title)

// Campaign options are local additions. Never shadow an official option.
// Push into the existing arrays: origin() reads the same backgrounds array.
export function addCampaignOptions(data:Catalog,rows:Row[]){
  for(const row of rows){
    const group=row.fields.group
    if(row.kind!=='Homebrew'||typeof group!=='string'||!['species','feats','spells','classes','backgrounds'].includes(group))continue
    const options=(data as any)[group]
    if(!Object.hasOwn(Object.prototype,row.title)&&!options.some((x:any)=>x.title===row.title)){
      options.push({id:row.id,title:row.title,body:'Homebrew · '+row.body})
    }
  }
}

export async function loadCatalog(rows:Row[]){
  const data=await catalog()
  addCampaignOptions(data,rows)
  return data
}

// The library and campaign options, without this character's own rules.
export const shared=(data:Catalog,group:string):any[]=>(data as any)[group]||[]

export const list=(data:Catalog,c:Hero,group:string):any[]=>[...shared(data,group),...c.brew.filter(r=>r.group===group)]

export const spellData=(data:Catalog,c:Hero)=>({...data,spells:list(data,c,'spells')})

// Library records used by this character, so the entry links back to them.
export function referencesFor(data:Catalog,c:Hero){
  const used=[...c.spells,...c.feats,...c.levels,c.background,c.species,c.weapon,c.armor]
  return Object.values(data).flat()
    .filter(x=>used.includes(x.title)&&'id' in x&&x.id)
    .map(x=>({kind:'Reference',id:(x as any).id}))
}
