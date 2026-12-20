import type {VaultRecord,Asset} from '../sync/vault.ts'
export interface Context {
  root:HTMLElement
  tab:string
  focus:string
  records:VaultRecord[]
  assets:Asset[]
  save:(changed:VaultRecord[],added?:Asset[])=>Promise<void>
  open:(id:string)=>void
  notify:(msg:string)=>void
  go:(tab:string)=>void
  dirty:(flag:boolean)=>void
}
