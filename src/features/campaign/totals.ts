// Sums over a chapter: what is carried, what it is worth and what the prints will take.
import {escape as e} from '../../core/journal.ts'
import type {VaultRecord as Row} from '../../sync/vault.ts'
import {holdingOf,type Stack} from '../gear/holding.ts'
import {versions,worthOf} from '../gear/worth.ts'
import {custom,type Item} from '../library/data.ts'
import {plainName} from './status.ts'

/** Blank or unreadable is zero. "1,5" and "1/2" are read as people write them. */
export function amount(value:unknown):number{
  if(typeof value==='number')return Number.isFinite(value)?value:0
  if(typeof value!=='string')return 0
  let text=value.trim()
  if(/^-?\d{1,3}(,\d{3})+(\.\d+)?$/.test(text))text=text.replaceAll(',','')
  else if(/^-?\d+,\d+$/.test(text))text=text.replace(',','.')
  const n=Number(text)
  return Number.isFinite(n)?n:0
}
const round=(n:number)=>Math.round(n*100)/100
export const figure=(n:number)=>round(n).toLocaleString('en-GB',{maximumFractionDigits:2})

const printFields=['Print hours','Filament g','Cost per kg']
/** Hours and grams are for the whole batch, cost is per kilogram. Every entry of the chapter counts. */
export function printTotals(rows:Row[]){
  const prints=rows.filter(r=>r.kind==='Prep'&&printFields.some(k=>String(r.fields[k]??'').trim()))
  const sum=(of:(f:Record<string,unknown>)=>number)=>prints.reduce((n,r)=>n+of(r.fields),0)
  return {
    count:prints.length,hours:sum(f=>amount(f['Print hours'])),grams:sum(f=>amount(f['Filament g'])),
    cost:sum(f=>amount(f['Filament g'])*amount(f['Cost per kg'])/1000)
  }
}
export function printSummary(rows:Row[]){
  const {count,hours,grams,cost}=printTotals(rows)
  if(!count)return ''
  const weight=figure(grams)+' g'+(grams>=1000?' ('+figure(grams/1000)+' kg)':'')
  return `<p id="print-totals"><strong>Planned prints</strong> · ${count} ${count===1?'batch':'batches'} · ${figure(hours)} hours · `+
    `${weight} filament · €${cost.toFixed(2)}</p>`
}

/** 1234 copper is "12 gp 3 sp 4 cp". */
export function coins(copper:number){
  const cp=Math.round(Math.abs(copper)),parts=[[Math.floor(cp/100),'gp'],[Math.floor(cp/10)%10,'sp'],[cp%10,'cp']] as const
  const text=parts.filter(([n])=>n).map(([n,unit])=>(unit==='gp'?n.toLocaleString('en-GB'):n)+' '+unit).join(' ')||'0 cp'
  return copper<0?'−'+text:text
}

/** Official weights read "2 lb.", "1/2 lb." or "58 1/2 lb.". Undefined when no weight is given. */
export function pounds(value:unknown):number|undefined{
  if(typeof value==='number')return Number.isFinite(value)?value:undefined
  const match=/^\s*(?:(\d+)\/(\d+)|(\d+(?:[.,]\d+)?)(?:\s+(\d+)\/(\d+))?)\s*(?:lbs?\b|$)/i.exec(String(value??''))
  if(!match)return
  const part=(a?:string,b?:string)=>a&&Number(b)?Number(a)/Number(b):0
  return match[1]?part(match[1],match[2]):Number(match[3].replace(',','.'))+part(match[4],match[5])
}

export type Goods={title:string,weight?:unknown,price?:unknown}
export type OwnerTotal={owner:string,items:number,weight:number,value:number,purse:number,unknown:string[]}
const nobody='No owner'
const stash='Party stash'
const workbenchFields=['Owner','Quantity','Weight','Value']
export const isWorkbenchGear=(r:Row)=>r.kind==='Gear'&&workbenchFields.some(k=>k in r.fields)

/** Per owner: gear entries of the workbench plus the party's stash and every character's inventory and purse. Values are in copper.
 * An entry that lies in somebody's inventory is counted there only. `lookup` finds official items by ID. */
export function gearTotals(rows:Row[],lookup:(id:string)=>Goods|undefined=()=>undefined):OwnerTotal[]{
  const totals=new Map<string,OwnerTotal>(),carried=new Set<string>(),byId=new Map(rows.map(r=>[r.id,r]))
  const ownerOf=(name:string)=>{
    const known=[...totals.keys()].find(k=>k.toLowerCase()===name.toLowerCase())??name
    if(!totals.has(known))totals.set(known,{owner:known,items:0,weight:0,value:0,purse:0,unknown:[]})
    return totals.get(known)!
  }
  function count(to:OwnerTotal,title:string,qty:number,weight:number|undefined,copper:number|undefined){
    to.items+=qty
    to.weight+=qty*(weight??0)
    to.value+=qty*(copper??0)
    if(weight===undefined||copper===undefined)to.unknown.push(title)
  }
  const gear=(r:Row)=>'Weight' in r.fields||'Value' in r.fields?
    {weight:amount(r.fields.Weight),copper:Math.round(amount(r.fields.Value)*100)}:
    {weight:pounds(r.fields.weight),copper:typeof r.fields.price==='number'?r.fields.price:undefined}
  const valued=(x:Item|undefined,s:Stack)=>s.worth??(!x||!('body' in x)||!s.as&&versions(x).length>1?undefined:worthOf(x,s.as))
  for(const holder of rows.filter(r=>r.kind==='Characters'||r.kind==='Campaign')){
    const {pack}=holdingOf(holder),purse=holder.kind==='Campaign'?holdingOf(holder).purse:amount(holder.fields.purse)
    if(!pack.length&&!purse)continue
    const to=ownerOf(holder.kind==='Campaign'?stash:holder.title)
    to.purse+=purse
    for(const stack of pack){
      const own=byId.get(stack.id),official=own?undefined:lookup(stack.id)
      if(own)carried.add(own.id)
      const plain=own?gear(own):{weight:pounds(official?.weight),copper:official?.price as number|undefined}
      const copper=stack.worth??plain.copper??valued(own?.kind==='Gear'?custom(own):official as Item|undefined,stack),weight=plain.weight??(official||own?undefined:0)
      count(to,stack.as??own?.title??official?.title??String(stack.title??'Unknown item'),amount(stack.qty),weight,copper)
    }
  }
  for(const r of rows.filter(r=>isWorkbenchGear(r)&&!carried.has(r.id))){
    const blank=!String(r.fields.Quantity??'').trim(),{weight,copper}=gear(r)
    count(ownerOf(plainName(String(r.fields.Owner??''))||nobody),r.title,blank?1:amount(r.fields.Quantity),weight,copper)
  }
  return [...totals.values()].sort((a,b)=>Number(a.owner===nobody)-Number(b.owner===nobody)||a.owner.localeCompare(b.owner))
}

export function gearTable(totals:OwnerTotal[]){
  const add=(key:'items'|'weight'|'value'|'purse')=>totals.reduce((n,t)=>n+t[key],0)
  const cells=(t:Omit<OwnerTotal,'owner'|'unknown'>)=>`<td>${figure(t.items)}</td><td>${figure(t.weight)} lb</td>`+
    `<td>${coins(t.value)}</td><td>${coins(t.purse)}</td>`
  const all={items:add('items'),weight:add('weight'),value:add('value'),purse:add('purse')}
  return `<div class="scroll-table"><table id="gear-totals"><thead><tr><th scope="col">Owner</th><th scope="col">Items</th>
    <th scope="col">Weight</th><th scope="col">Gear value</th><th scope="col">Coins</th></tr></thead>
    <tbody>${totals.map(t=>`<tr><th scope="row">${e(t.owner)}</th>${cells(t)}</tr>`).join('')}</tbody>
    <tfoot><tr><th scope="row">Everyone</th>${cells(all)}</tr></tfoot></table></div>`
}
