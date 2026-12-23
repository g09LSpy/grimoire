// Rolling a homebrew or SRD table, following links to other tables.
import {escape as e,markdown} from '../../core/journal.ts'
import type {VaultRecord as Row} from '../../sync/vault.ts'
import {rollTable,type TableRoll} from '../../homebrew/calc.ts'
import type {Brew,Table} from '../../homebrew/schema.ts'
import {brewOf,officialBrew} from './catalog.ts'
import type {Item} from './data.ts'

const asTable=(brew?:Brew)=>brew?.type==='table'?brew:undefined
export function tableFinder(rows:Row[],official:Item[]){
  const own=new Map(rows.map(r=>[r.id,r])),srd=new Map(official.map(x=>[x.id,x]))
  return (id:string):Table|undefined=>{
    const entry=srd.get(id)
    return asTable(entry?officialBrew(entry):brewOf(own.get(id)))
  }
}

/** The result, with the result of each linked table inside it. */
export function rollView(name:string,titles:(id:string)=>string|undefined,result:TableRoll):string{
  const linked=result.next?rollView('↳ '+(titles(result.row.table!)??'Linked table'),titles,result.next):''
  return '<div class="stack"><strong>'+e(name+' · '+result.roll)+'</strong>'+
    '<div class="writing">'+markdown(result.text.split(' | ').join(' · '))+'</div>'+linked+
    (result.warning?'<p role="note">'+e(result.warning)+'</p>':'')+'</div>'
}
export const rollOnce=(table:Table,find:(id:string)=>Table|undefined,rng?:()=>number)=>rollTable(table,rng,find)
