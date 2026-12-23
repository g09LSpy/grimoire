// Who holds what: the party's stash, on the campaign, and each character's pack and purse. Money is in copper pieces.
// A character keeps `pack` and `purse` where older versions look for them. The stash is new and older versions leave it be.
import {revise} from '../../core/journal.ts'
import type {VaultRecord as Row} from '../../sync/vault.ts'

type Fields=Record<string,unknown>
export type Stack={id:string,title:string,qty:number,
  /** Which one it is, when the entry describes several: "+1 Longsword". */ as?:string,
  /** In copper, each. Only for things that no entry gives a price, such as a gem. */ worth?:number,note?:string,/** What to draw for something without an entry. */ look?:string}
export type Holding={pack:Stack[],purse:number}
export type Gift={at:string,/** An id, or nothing for the stash. */ to?:string,name:string,what:string,magic?:boolean}
const isPlain=(v:unknown):v is Fields=>!!v&&typeof v==='object'&&!Array.isArray(v)
const whole=(v:unknown)=>{const n=Number(v);return Number.isSafeInteger(n)&&n>=0?n:0}

/** Loot without an entry of its own has an id that no entry can have. */
export const isLoose=(id:string)=>id.startsWith('loot:')
export const looseId=()=>'loot:'+crypto.randomUUID()
export const keyOf=(s:Pick<Stack,'id'|'as'>)=>s.id+'|'+(s.as??'')
export const nameOf=(s:Pick<Stack,'title'|'as'>)=>s.as??s.title

const stashOf=(r:Row):Fields=>isPlain(r.fields.stash)?r.fields.stash:{}
const homeOf=(r:Row):Fields=>r.kind==='Campaign'?stashOf(r):r.fields
const isStack=(s:unknown):s is Stack=>isPlain(s)&&typeof s.id==='string'&&Number(s.qty)>0
export function holdingOf(r:Row):Holding{
  const home=homeOf(r)
  return {pack:(Array.isArray(home.pack)?home.pack:[]).filter(isStack),purse:whole(home.purse)}
}
export const giftsOf=(r:Row):Gift[]=>{const {gifts}=stashOf(r);return Array.isArray(gifts)?gifts.filter(isPlain) as Gift[]:[]}

// ---- Changing it
const minutes=10
/** Small changes within ten minutes share one version, so that an evening of shopping does not push careful writing out of the history. */
export function quietly(r:Row,fields:Fields):Row{
  const last=isPlain(r.fields.trade)?r.fields.trade:{},since=Date.now()-Date.parse(String(last.at??''))
  const running=last.revision===r.revision&&since>=0&&since<minutes*60000&&Array.isArray(r.history)&&r.history.length>0
  const next=revise(r,{fields:{...r.fields,...fields}})
  if(running)next.history=r.history
  next.fields={...next.fields,trade:{at:running?last.at:next.updatedAt,revision:next.revision}}
  return next
}
export function hold(r:Row,h:Partial<Holding>,more:Fields={}):Row{
  return quietly(r,r.kind==='Campaign'?{stash:{...stashOf(r),...h,...more}}:{...h})
}
const most=300
export const remember=(r:Row,gifts:Gift[]):Row=>gifts.length?quietly(r,{stash:{...stashOf(r),gifts:[...gifts,...giftsOf(r)].slice(0,most)}}):r

export function added(pack:Stack[],s:Omit<Stack,'qty'>,qty:number):Stack[]{
  if(!Number.isSafeInteger(qty)||qty<1)throw Error('Enter how many, as a whole number.')
  // Two rubies of different value are different rubies.
  const same=pack.find(x=>keyOf(x)===keyOf(s)&&x.worth===s.worth&&(x.note??'')===(s.note??''))
  if(!same)return [...pack,clean({...s,qty})]
  return pack.map(x=>x===same?{...x,qty:x.qty+qty}:x)
}
const clean=(s:Stack):Stack=>Object.fromEntries(Object.entries(s).filter(([,v])=>v!==undefined&&v!=='')) as Stack
/** The place of a stack in its pack: what it is, and which of several with that name. */
export type At={key:string,nth:number}
export const atOf=(pack:Stack[],s:Stack):At=>({key:keyOf(s),nth:pack.filter(x=>keyOf(x)===keyOf(s)).indexOf(s)})
export const stackAt=(pack:Stack[],at:At)=>pack.filter(x=>keyOf(x)===at.key)[at.nth]
export function taken(pack:Stack[],at:At,qty:number):{pack:Stack[],stack:Stack}{
  const stack=stackAt(pack,at)
  if(!stack)throw Error('This is no longer there.')
  if(!Number.isSafeInteger(qty)||qty<1)throw Error('Enter how many, as a whole number.')
  if(qty>stack.qty)throw Error('There '+(stack.qty===1?'is':'are')+' only '+stack.qty+' of '+nameOf(stack)+'.')
  return {stack,pack:pack.flatMap(x=>x!==stack?[x]:x.qty>qty?[{...x,qty:x.qty-qty}]:[])}
}
export function paid(purse:number,copper:number):number{
  const next=purse+copper
  if(!Number.isSafeInteger(copper)||!Number.isSafeInteger(next))throw Error('Enter an amount such as 12 gp 3 sp.')
  if(next<0)throw Error('There is not enough coin in that purse.')
  return next
}
/** Even shares for everybody. What cannot be divided stays. */
export function shares(copper:number,heads:number){
  const each=heads>0?Math.floor(copper/heads):0
  return {each,rest:copper-each*heads}
}
