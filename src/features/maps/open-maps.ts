import {entry} from '../../core/journal.ts'
import type {VaultRecord as Row} from '../../sync/vault.ts'
import {unpackMaps} from './bundle.ts'
import {adopt} from './hierarchy.ts'

/** The entries for a file with one map or a set of maps. Stamps that came along are offered to `stamps`. */
export async function openMaps(file:File,campaignId?:string,stamps?:(raw:string)=>Promise<void>):Promise<Row[]>{
  const maps=await unpackMaps(file,stamps),[{title,chart}]=maps
  // A file with a single map has no title of its own.
  return title?adopt(maps,campaignId):
    [entry('Atlas',file.name.replace(/\.[^.]+$/,'')||'Imported map','',{chart:{...chart,campaignId}})]
}
