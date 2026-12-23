import type {VaultRecord} from '../../sync/vault.ts'

export type CombatHost={root:HTMLElement,records:()=>VaultRecord[],focus:string,notify:(s:string)=>void,open:(id:string)=>void,go:(tab:string)=>void,
  /** Saves changed or new entries and draws the page again. */ save:(rows:VaultRecord[])=>Promise<void>,
  entry:()=>string|undefined,follow:(id?:string)=>void,onReturn:(show:(id?:string)=>boolean)=>void,back:()=>void,picture:(imageId?:string)=>string|undefined}

export function mount(host:CombatHost){host.root.textContent='Combat'}
