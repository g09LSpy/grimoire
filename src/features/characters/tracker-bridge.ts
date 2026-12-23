// What the sheet needs from the app while it stays open. The app fills this in (see src/app/actions.ts).
import type {VaultRecord as Row} from '../../sync/vault.ts'

export type Bridge={
  /** Changes one entry without redrawing the page, and returns the entries as they are now. */
  saveQuietly:(id:string,change:(row:Row)=>Row)=>Promise<Row[]>
  picture:(imageId?:string)=>Blob|undefined
}
export const bridge:Bridge={
  saveQuietly:async()=>{throw Error('Saving is not available here.')},
  picture:()=>undefined
}
