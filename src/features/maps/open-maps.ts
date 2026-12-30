import {entry} from '../../core/journal.ts'
import type {VaultRecord as Row} from '../../sync/vault.ts'
import {unpackMaps,type SetMap} from './bundle.ts'
import {adopt} from './hierarchy.ts'

// A file with a single map has no title of its own.
const named=(file:File)=>file.name.replace(/\.[^.]+$/,'')||'Imported map'
/** The maps in a file, each with a title. */
export const readSet=async(file:File):Promise<SetMap[]>=>(await unpackMaps(file)).map(m=>m.title?m:{...m,title:named(file)})
/** The entries for a file with one map or a set of maps. Stamps that came along are offered to `stamps`. */
export async function openMaps(file:File,campaignId?:string,stamps?:(raw:string)=>Promise<void>):Promise<Row[]>{
  const maps=await unpackMaps(file,stamps),[{title,chart}]=maps
  return title?adopt(maps,campaignId):[entry('Atlas',named(file),'',{chart:{...chart,campaignId}})]
}
