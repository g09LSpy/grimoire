// The party stash: what everybody owns together, what each character carries, and who got what.
import {escape as e} from '../../core/journal.ts'
import type {VaultRecord as Row} from '../../sync/vault.ts'
import {plateFigure} from '../../ui/components.ts'
import {plate} from '../../ui/art.ts'
import {price} from '../library/ui.ts'
import {atOf,giftsOf,holdingOf,type Stack} from './holding.ts'
import {act,blank,goodsRow,icon,money,ownerName,type Store} from './parts.ts'
import {tiers} from './worth.ts'

/** Names a stack across a redraw: whose, what, and which of several. */
export const stackKey=(owner:string,pack:Stack[],s:Stack)=>{const {key,nth}=atOf(pack,s);return JSON.stringify([owner,key,nth])}
export const readKey=(text:string)=>{const [owner,key,nth]=JSON.parse(text) as [string,string,number];return {owner,at:{key,nth}}}

export function packList(store:Store,owner:Row,buttons:(key:string,s:Stack)=>string,empty:string){
  const {pack}=holdingOf(owner)
  const list=[...pack].sort((a,b)=>store.name(a).localeCompare(store.name(b),undefined,{numeric:true}))
  return list.length?`<ul class="goods-list">${list.map(s=>{
    const key=stackKey(owner.id,pack,s),each=store.value(s)
    return goodsRow(store,s,{key,figureHtml:money(each)+(s.qty>1&&each?'<small>each</small>':''),actionsHtml:buttons(key,s)})
  }).join('')}</ul>`:`<p class="empty">${e(empty)}</p>`
}
const rowButtons=(store:Store,many:boolean)=>(key:string,s:Stack)=>{
  const name=store.name(s)
  return (many?act('give','Give',key,'','Give '+name):'')+act('sell','Sell',key,'','Sell '+name)+act('stack',icon('edit'),key,'quiet square','Note, number or remove: '+name)
}
/** How many magic items of each rarity somebody carries. */
export function magicOf(store:Store,r:Row){
  const found=new Map<string,number>()
  for(const s of holdingOf(r).pack){const tier=store.tier(s);if(tier)found.set(tier,(found.get(tier)??0)+s.qty)}
  return tiers.filter(t=>found.has(t)).map(t=>[t,found.get(t)!] as const)
}
const worthOfPack=(store:Store,r:Row)=>holdingOf(r).pack.reduce((n,s)=>n+(store.value(s)??0)*s.qty,0)
const when=(at:string)=>{const d=new Date(at);return Number.isNaN(d.getTime())?'':d.toLocaleDateString('en-GB',{day:'numeric',month:'short'})}

export function stashView(store:Store,/** Character cards that lie open. */ open:Set<string>,allGifts:boolean){
  const {campaign,heroes}=store
  const none=blank('No campaign yet','The stash belongs to a campaign. Start one, and the party has somewhere to put its treasure.','<button type="button" class="primary" data-action="start">Start a campaign</button>')
  const hero=(r:Row)=>{
    const h=holdingOf(r),magic=magicOf(store,r),count=h.pack.reduce((n,s)=>n+s.qty,0)
    return `<details class="carrier" data-owner="${e(r.id)}"${open.has(r.id)?' open':''}><summary><strong>${e(r.title)}</strong><span class="coin-of">${e(price(h.purse))}</span>
      <small>${count===1?'1 thing':count+' things'}${magic.length?' · '+magic.map(([t,n])=>`${n} ${t.toLowerCase()}`).join(', '):' · no magic'}</small></summary>
      <div class="toolbar">${act('purse',icon('gear-coins')+'Coins',r.id,'','Change the coins of '+r.title)}${act('add',icon('plus')+'Add something',r.id,'','Give '+r.title+' something new')}</div>
      ${packList(store,r,rowButtons(store,heroes.length>1||!!campaign),'Nothing carried yet.')}</details>`
  }
  const carriers=`<section class="carriers"><h2>What each of them carries</h2>${heroes.map(hero).join('')||'<p class="empty">Add characters in Characters, and hand things out here.</p>'}</section>`
  if(!campaign)return none+(heroes.length?`<div class="stash">${carriers}</div>`:'')
  const {pack,purse}=holdingOf(campaign),worth=worthOfPack(store,campaign),gifts=giftsOf(campaign),many=heroes.length>0
  return `<div class="stash"><section class="coffer" aria-label="Coins of the party">${plateFigure(plate('item-chest')??undefined,'framed',false)}<div><p class="eyebrow">In the common purse</p><p class="purse">${e(price(purse))}</p>
      <p class="worth">${pack.length?`and goods worth about ${e(price(worth))}`:'and an empty chest'}</p>
      <div class="actions">${act('coins','Add or spend coins',campaign.id,'primary')}${many?act('split','Share out evenly','','',''):''}<button type="button" data-action="ledger">Gear & coin of everybody</button></div></div></section>
    <section><div class="split"><h2>In the stash</h2>${act('add',icon('plus')+'Add something',campaign.id)}</div>
      ${packList(store,campaign,rowButtons(store,many),'Nothing yet. Treasure goes here, and so does anything you add in Wares or buy in a shop for the party.')}</section>
    ${carriers}
    ${gifts.length?`<section class="gifts"><h2>Who got what</h2><ol>${(allGifts?gifts:gifts.slice(0,8)).map(g=>`<li><small>${e(when(g.at))}</small><span><strong>${e(store.row(g.to??'')?.title??g.name)}</strong> got ${e(g.what)}${g.magic?' <span class="tier">Magic</span>':''}</span></li>`).join('')}</ol>${gifts.length>8&&!allGifts?act('gifts',`Show all ${gifts.length}`,'','quiet'):''}</section>`:''}</div>`
}
export {ownerName}
