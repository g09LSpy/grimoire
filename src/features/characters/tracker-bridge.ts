// What the sheet and the app need from each other while a sheet is open. The app fills in the first part
// (see src/app/actions.ts), an open sheet the second. The Combat tab uses the same bridge.
import type {VaultRecord as Row} from '../../sync/vault.ts'

export type Bridge={
  /** Changes one entry without redrawing the page, and returns the entries as they are now. */
  saveQuietly:(id:string,change:(row:Row)=>Row)=>Promise<Row[]>
  /** Changes several entries in one save: a fight and its characters are never stored half. Returns the entries as they
   * are now. With an empty list it only returns them. */
  saveRows:(changes:{id:string,change:(row:Row)=>Row}[],/** New entries for the same save. */ added?:Row[])=>Promise<Row[]>
  picture:(imageId?:string)=>Blob|undefined
  /** Names the vault that is open. Two vaults can hold the same character. */
  vault:()=>string
  notify:(text:string)=>void
  /** Saves waiting changes of the open sheet or fight. False when that failed and the page should stay; the next try lets the DM go. */
  settle:()=>Promise<boolean>
  /** The sheet or fight disappears: save what waits, and never save for it again. */
  leave:()=>Promise<void>
}
export const bridge:Bridge={
  saveQuietly:async()=>{throw Error('Saving is not available here.')},
  saveRows:async()=>{throw Error('Saving is not available here.')},
  picture:()=>undefined,
  vault:()=>'default',
  notify:()=>{},
  settle:async()=>true,
  leave:async()=>{}
}
