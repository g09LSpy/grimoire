// Every table that can be rolled, from the journal, the homebrew, the app and the rule book.
import type {VaultRecord as Row} from '../../sync/vault.ts'
import {brewOf,officialBrew} from '../library/catalog.ts'
import {category} from '../library/data.ts'
import {tableFinder} from '../library/rolls.ts'
import {libraryOf,type Library,type Source} from './roll.ts'
import {starters} from './starter.ts'

export function ownTables(rows:Row[]):Source[]{
  return rows.flatMap((r):Source[]=>{
    if(r.kind==='Tables')return [{id:r.id,title:r.title,origin:'Yours',body:r.body}]
    if(r.kind!=='Homebrew')return []
    const brew=brewOf(r)
    return brew?.type==='table'&&brew.dice?[{id:r.id,title:r.title,origin:'Homebrew',table:brew}]:[]
  }).sort((a,b)=>a.title.localeCompare(b.title,undefined,{numeric:true}))
}
let official:Source[]|undefined
/** Tables of the rule book with dice in their first column. The others are for reading, in Rules. */
export async function ruleTables():Promise<Source[]>{
  return official??=(await category('tables')).flatMap((x):Source[]=>{
    const brew=officialBrew(x),[,...name]=x.title.split(' · ')
    // "Magic Items 53 · Wand of Wonder · 1d100 / Effect"
    return brew?.type==='table'&&brew.dice?[{id:x.id,title:name[0]??x.title,about:name.slice(1).join(', '),origin:'Rule book',table:brew}]:[]
  })
}
/** All that needs no loading, and how they find each other. Tables of the rule book can be named once they are loaded. */
export function tableLibrary(rows:Row[]):{sources:Source[],library:Library}{
  const sources=[...ownTables(rows),...starters]
  return {sources,library:libraryOf([...sources,...official??[]],tableFinder(rows,[]),new Set(rows.filter(r=>r.kind!=='Tables').map(r=>r.title.trim().toLowerCase())))}
}
