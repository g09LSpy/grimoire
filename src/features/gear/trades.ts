// Goods and coins that change hands. Each deal is a list of changes to entries, saved together or not at all.
import type {VaultRecord as Row} from '../../sync/vault.ts'
import type {Item} from '../library/data.ts'
import {added,hold,holdingOf,isLoose,nameOf,paid,purseIn,quietly,remember,shares,stackAt,taken,type At,type Gift,type Holding,type Stack} from './holding.ts'
import {isMagic} from './kinds.ts'
import {resale,setShop,shopOf,stocked,unstocked,type Good} from './shop.ts'
import {goodsOf,hoardOf,hoardText,purseOf,stackOf,type Hoard,type Line} from './treasure.ts'

export type Change={id:string,change:(r:Row)=>Row}
const onto=(id:string,work:(h:Holding,r:Row)=>Partial<Holding>,whole=false):Change=>({id,change:r=>hold(r,work(holdingOf(r),r),{},{whole})})
/** Two changes of one entry follow each other. */
export function together(list:Change[]):Change[]{
  const byId=new Map<string,Change['change']>()
  for(const {id,change} of list){const before=byId.get(id);byId.set(id,before?r=>change(before(r)):change)}
  return [...byId].map(([id,change])=>({id,change}))
}
export const plainStack=({id,title,as,worth,note,look}:Stack):Omit<Stack,'qty'>=>({id,title,...as?{as}:{},...worth!==undefined?{worth}:{},...note?{note}:{},...look?{look}:{}})
export const putIn=(to:string,s:Stack,copper=0):Change=>onto(to,(h,r)=>({pack:added(h.pack,plainStack(s),s.qty),...copper?{purse:paid(purseIn(r),copper)}:{}}))
export const coinsTo=(to:string,copper:number):Change=>onto(to,(_,r)=>({purse:paid(purseIn(r),copper)}))
export const setPurse=(to:string,copper:number):Change=>onto(to,()=>({purse:paid(0,copper)}),true)
export const takeOut=(from:string,at:At,qty:number,copper=0):Change=>onto(from,(h,r)=>({pack:taken(h.pack,at,qty).pack,...copper?{purse:paid(purseIn(r),copper)}:{}}))
export function setStack(owner:string,at:At,qty:number,note:string):Change{
  if(!Number.isSafeInteger(qty)||qty<0)throw Error('Enter how many, as a whole number.')
  return onto(owner,h=>{
    const old=stackAt(h.pack,at)
    if(!old)throw Error('This is no longer there.')
    const {note:_,...rest}=old
    return {pack:h.pack.flatMap(s=>s!==old?[s]:qty?[{...rest,qty,...note.trim()?{note:note.trim()}:{}}]:[])}
  },!qty)
}
const giftOf=(to:Row|undefined,s:Pick<Stack,'title'|'as'>,qty:number,item?:Item):Gift=>({at:new Date().toISOString(),...to?{to:to.id}:{},name:to?.title??'The party',what:(qty>1?qty+' × ':'')+nameOf(s),...item&&isMagic(item)?{magic:true}:{}})

/** Hands something over. What leaves the stash is written down there, so that nobody has to remember who got what. */
export function handOver(from:Row,to:Row,at:At,qty:number,item?:Item):Change[]{
  const s=stackAt(holdingOf(from).pack,at)
  if(!s)throw Error('This is no longer there.')
  return together([takeOut(from.id,at,qty),putIn(to.id,{...s,qty}),
    ...from.kind==='Campaign'?[{id:from.id,change:(r:Row)=>remember(r,[giftOf(to,s,qty,item)])}]:[]])
}
/** Even shares of the stash. The rest that cannot be divided stays in it. */
export function splitCoins(campaign:Row,heroes:Row[]){
  const {purse}=holdingOf(campaign),{each,rest}=shares(purse,heroes.length)
  if(!each)throw Error(heroes.length?'There is not enough coin to share.':'Add characters first.')
  return {each,rest,changes:[coinsTo(campaign.id,-each*heroes.length),...heroes.map(h=>coinsTo(h.id,each))]}
}

// ---- With a shop
/** `worth` is for a thing that nobody has given a value: it is worth what was paid for it. */
export function buy(shop:Row,good:Good,qty:number,each:number,buyer:Row,worth?:number):Change[]{
  if(!Number.isSafeInteger(each)||each<0)throw Error('Enter a price such as 12 gp 3 sp.')
  if(!Number.isSafeInteger(qty)||qty<1)throw Error('Enter how many, as a whole number.')
  return [putIn(buyer.id,{...good,qty,...worth===undefined?{}:{worth}},-each*qty),{id:shop.id,change:r=>{const s=shopOf(r)!;return setShop(r,{stock:unstocked(s.stock,good,qty),till:paid(s.till,each*qty)})}}]
}
export function sell(shop:Row,seller:Row,at:At,qty:number,each:number,item?:Item):Change[]{
  if(!Number.isSafeInteger(each)||each<0)throw Error('Enter a price such as 12 gp 3 sp.')
  const s=stackAt(holdingOf(seller).pack,at),till=shopOf(shop)?.till??0
  if(!s)throw Error('This is no longer there.')
  if(each*qty>till)throw Error('The shop does not have that much coin. Ask less, sell fewer, or change its till.')
  const price=resale(s,item)
  return [takeOut(seller.id,at,qty,each*qty),{id:shop.id,change:r=>{
    const now=shopOf(r)!
    return setShop(r,{stock:stocked(now.stock,{...plainStack(s),qty,kept:true,...price===undefined?{}:{price}}),till:paid(now.till,-each*qty)})
  }}]
}

// ---- Treasure
/** Puts lines of a treasure in the stash or with somebody, and marks the entry they came from. */
export function handOut(lines:Line[],to:Row,campaign:Row,item:(id:string)=>Item|undefined):Change[]{
  const goods=goodsOf(lines),coin=purseOf(lines),out=goods.map(l=>putIn(to.id,stackOf(l)))
  if(coin)out.push(coinsTo(to.id,coin))
  const gifts=to.id===campaign.id?[]:goods.map(l=>giftOf(to,l,l.qty,item(l.id)))
  return together([...out,...gifts.length?[{id:campaign.id,change:(r:Row)=>remember(r,gifts)}]:[]])
}
export function setHoard(r:Row,change:Partial<Hoard>,value?:(s:Stack)=>number|undefined):Row{
  const old=hoardOf(r)
  if(!old)throw Error('This is no longer a treasure.')
  const next={...old,...change},was=old.text??hoardText(old.lines,value),text=change.lines?hoardText(next.lines,value):was
  // Words that the DM wrote under the list stay.
  const body=change.lines&&(!r.body.trim()||r.body.startsWith(was))?text+r.body.slice(was.length):r.body
  const saved=quietly(r,{hoard:{...next,text}})
  return body===r.body?saved:{...saved,body}
}

// ---- Taking it back
const kept=['pack','purse','stash','shop','hoard'] as const
const held=(r:Row)=>JSON.stringify(kept.map(k=>r.fields[k]??null))
export type Undo={text:string,before:Row[],after:Row[]}
export const undoOf=(text:string,ids:string[],before:Row[],after:Row[]):Undo=>({text,before:before.filter(r=>ids.includes(r.id)),after:after.filter(r=>ids.includes(r.id))})
/** The changes that take a deal back. Throws when something else happened to the same goods since. */
export function takeBack({before,after}:Undo,now:Row[]):Change[]{
  for(const a of after){
    const r=now.find(x=>x.id===a.id)
    if(!r||held(r)!==held(a))throw Error('This cannot be undone any more, because more has changed since.')
  }
  return before.map(b=>({id:b.id,change:r=>{
    const next=quietly(r,Object.fromEntries(kept.map(k=>[k,b.fields[k]])))
    if(!b.fields.hoard)return next
    // Only the list at the top goes back. What the DM wrote since stays.
    const now=after.find(a=>a.id===b.id)!,text=(x:Row)=>String((x.fields.hoard as {text?:unknown}|undefined)?.text??'')
    return {...next,body:r.body===now.body?b.body:text(now)&&r.body.startsWith(text(now))?text(b)+r.body.slice(text(now).length):r.body}
  }}))
}
export {isLoose}
