// What the builder remembers while one character is open.
import type {VaultRecord as Row} from '../../sync/vault.ts'
import {blank,type Draft} from './draft.ts'
import type {Catalog} from './lists.ts'

export type Builder=Draft&{
  rows:Row[],mode:string,tab:number,locks:Set<string>,
  formula:string,low:number,high:number,nextClass:string,hpMode:string,brewGroup:string
}

export const newBuilder=(rows:Row[]):Builder=>({
  rows,hero:blank(),title:'',body:'',data:undefined as unknown as Catalog,mode:'',tab:0,locks:new Set(),
  formula:'4d6dl1',low:0,high:0,nextClass:'',hpMode:'Average',brewGroup:'classes'
})
