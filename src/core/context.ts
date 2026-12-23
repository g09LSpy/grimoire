import type {VaultRecord,Asset} from '../sync/vault.ts'
export interface Context {
  root:HTMLElement
  tab:string
  focus:string
  records:VaultRecord[]
  assets:Asset[]
  save:(changed:VaultRecord[],added?:Asset[])=>Promise<void>
  open:(id:string)=>void
  /** Opens the fight tracker of an encounter in Prep. */
  fight:(id:string)=>Promise<void>
  notify:(msg:string)=>void
  go:(tab:string)=>void
  /** The entry that lies open over its list, as the address history knows it. */
  entry:()=>string|undefined
  follow:(id?:string)=>void
  /** Called when Back or Forward asks for an entry or the list. False keeps the page where it is. */
  onReturn:(show:(id?:string)=>boolean)=>void
  back:()=>void
  dirty:(flag:boolean)=>void
}
