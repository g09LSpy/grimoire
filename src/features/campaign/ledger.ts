// Gear and coin of the whole party, with the workbench's owner and status filters.
import {escape as e} from '../../core/journal.ts'
import type {VaultRecord as Row} from '../../sync/vault.ts'
import {holdingOf} from '../gear/holding.ts'
import {officialGoods} from './lists.ts'
import {facetValue,facetsOf,statusBadge,statusOf,statusOptions,statusesIn} from './status.ts'
import {amount,coins,gearTable,gearTotals,isWorkbenchGear,type Goods} from './totals.ts'
import {open,options} from './ui.ts'

const shown=(r:Row)=>[r.fields.Owner&&facetValue(r,'Owner'),String(r.fields.Quantity??'').trim()&&'× '+r.fields.Quantity,
  amount(r.fields.Weight)&&r.fields.Weight+' lb each',amount(r.fields.Value)&&coins(amount(r.fields.Value)*100)+' each']
  .filter(Boolean).join(' · ')

const gearRow=(r:Row)=>`<div class="row"><div>${open(r)}<small>${e(shown(r))}</small></div>${statusBadge(r.tags)}</div>`

export type LedgerFilter={owner:string,status:string}
export const filterGear=(rows:Row[],{owner,status}:LedgerFilter)=>rows.filter(r=>r.kind==='Gear'&&
  (!owner||facetValue(r,'Owner')===owner)&&(!status||statusOf(r.tags)===status))

export async function loadGoods(rows:Row[]){
  const packs=rows.some(r=>['Characters','Campaign'].includes(r.kind)&&holdingOf(r).pack.length)
  // Without the offline library the totals still stand, and items without a known price are named.
  const official=packs?await officialGoods().catch(()=>new Map<string,Goods>()):new Map<string,Goods>()
  return (id:string)=>official.get(id)
}

export function ledgerView(rows:Row[],lookup:(id:string)=>Goods|undefined){
  const gear=rows.filter(r=>r.kind==='Gear'),totals=gearTotals(rows,lookup),unknown=[...new Set(totals.flatMap(t=>t.unknown))]
  const owners=facetsOf(gear).find(f=>f.key==='Owner')?.values??[],used=statusesIn(gear)
  return `${totals.length?gearTable(totals):'<p class="empty">Nobody owns gear or coins yet.</p>'}
    <p>Weights in pounds. A gear entry without a quantity counts as one. ${gear.some(r=>!isWorkbenchGear(r))?
      'Homebrew items count once somebody carries them.':''}</p>
    ${unknown.length?`<p>No weight or price known: ${e(unknown.join(', '))}</p>`:''}
    <div class="form-grid">${owners.length?`<label>Owner<select id="ledger-owner"><option value="">Every owner</option>${options(owners)}</select></label>`:''}
    ${used.length?`<label>Status<select id="ledger-status">${statusOptions(used,'All statuses')}</select></label>`:''}</div>
    <div id="ledger-rows">${gear.map(gearRow).join('')}</div>`
}

export function bindLedger(root:ParentNode,rows:Row[]){
  const owner=root.querySelector<HTMLSelectElement>('#ledger-owner'),status=root.querySelector<HTMLSelectElement>('#ledger-status')
  const draw=()=>{
    const hits=filterGear(rows,{owner:owner?.value??'',status:status?.value??''})
    root.querySelector('#ledger-rows')!.innerHTML=hits.map(gearRow).join('')||'<p class="empty">No gear matches.</p>'
  }
  for(const s of [owner,status])if(s)s.onchange=draw
}
