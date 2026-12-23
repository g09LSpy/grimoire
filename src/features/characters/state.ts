// What the builder remembers while one character is open.
import type {VaultRecord as Row} from '../../sync/vault.ts'
import {blank,type Draft} from './draft.ts'
import type {Catalog} from './lists.ts'
import {closedPanel,type PanelState} from './tracker-panel.ts'

export type Builder=Draft&{
  rows:Row[],mode:string,tab:number,locks:Set<string>,
  formula:string,low:number,high:number,nextClass:string,hpMode:string,hpTyped:number,brewGroup:string,
  // Remarks after rebuilding a workbench sheet, and what is open in the table panel.
  notes:string[],panel:PanelState
}

export const newBuilder=(rows:Row[]):Builder=>({
  rows,hero:blank(),title:'',body:'',data:undefined as unknown as Catalog,mode:'',tab:0,locks:new Set(),
  formula:'4d6dl1',low:0,high:0,nextClass:'',hpMode:'Average',hpTyped:0,brewGroup:'classes',
  notes:[],panel:closedPanel()
})
