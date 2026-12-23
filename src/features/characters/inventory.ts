// The gear ledger the library's inventory writes onto a character. Read only here.
import {escape as e} from '../../core/journal.ts'
import type {VaultRecord as Row} from '../../sync/vault.ts'

export function gearLedger(existing:Row|undefined,rows:Row[]){
  const pack=existing?.fields.pack
  if(!Array.isArray(pack)&&existing?.fields.purse===undefined)return ''
  const title=(id:string)=>rows.find(r=>r.id===id)?.title
  const items=Array.isArray(pack)?pack.map(x=>(x?.as||title(x?.id)||x?.title)+' × '+x?.qty).join(' · '):''
  return '<h3>Gear ledger · '+e(existing?.fields.purse??0)+' cp</h3><p>'+e(items)+'</p>'
}
