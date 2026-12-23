// The pages of the shops: the street with all of them, one that is being made up, and one the party stands in.
import {escape as e,markdown} from '../../core/journal.ts'
import type {VaultRecord as Row} from '../../sync/vault.ts'
import {shopPlate} from '../../ui/art.ts'
import {credit,icon} from '../../ui/components.ts'
import {price} from '../library/ui.ts'
import {sceneOf} from '../campaign/ui.ts'
import {valuesOf} from '../people/record.ts'
import {picture} from './face.ts'
import {holdingOf,type Stack} from './holding.ts'
import {act,blank,box,byName,goodsRow,money,ownerName,pickOne,type Store} from './parts.ts'
import {sources,type Source} from './pool.ts'
import {asked,isShop,keeperOf,kindName,offered,shopOf,townName,towns,type Good,type Shop,type Town} from './shop.ts'
import {packList} from './stash-view.ts'
import {shopKinds,type ShopKind} from './words.ts'

const scene=(k:ShopKind)=>shopPlate(k)??shopPlate(k==='tailor'?'market':k==='fence'?'tavern':'general')
/** A shop that is kept may have a picture of its own. */
const front=(k:ShopKind,r?:Row)=>{
  const p=(r&&sceneOf(r,''))??scene(k)
  return `<span class="face">${picture({plate:p})}</span>`
}
const about=(s:Shop)=>kindName(s.kind)+' · '+townName(s.town)

export function streetView(store:Store){
  const shops=store.rows.filter(isShop).sort(byName)
  if(!shops.length)return blank('No shops yet','Make one up in a moment: a name, somebody behind the counter, and shelves that suit the place.',act('new-shop','Make up a shop','','primary'))
  return `<div class="split"><p class="count">${shops.length===1?'1 shop':shops.length+' shops'}</p>${act('new-shop',icon('dice')+'Make up a shop','','primary')}</div>
    <ul class="street">${shops.map(r=>{
      const s=shopOf(r)!,keeper=keeperOf(r,store.rows)
      return `<li><button type="button" class="shopfront" data-gear="shop" data-key="${e(r.id)}">${front(s.kind,r)}<span class="beast-words"><span class="name">${e(r.title)}</span><span class="about">${e(about(s))}${keeper?`<br>${e(keeper.title)}`:''}</span></span></button></li>`
    }).join('')}</ul>`
}

// ---- Making one up
export type Shelf=Good&{key:string,locked?:boolean}
export type Keeper={mode:'new',name:string,line:string}|{mode:'known',id:string}|{mode:'none'}
export type ShopDraft={title:string,oddity:string,kind:ShopKind,town:Town,source:Source,locks:string[],stock:Shelf[],till:number}
const die=(op:string,what:string,key:string,locked:boolean)=>act(op,icon('dice'),key,'die square','Roll another '+what,{disabled:locked})
const lock=(op:string,what:string,key:string,on:boolean)=>act(op,icon(on?'lock':'unlock'),key,'lock square',(on?'Let go of ':'Keep ')+what,{'aria-pressed':String(on)})
export const kindChoices=[...shopKinds] as [string,string][]
export function newShopView(store:Store,d:ShopDraft,keeper:Keeper,back:boolean){
  const people=store.rows.filter(r=>r.kind==='NPCs').sort(byName),has=(k:string)=>d.locks.includes(k)
  const who=keeper.mode==='new'?'new':keeper.mode==='known'?keeper.id:''
  return `<div class="maker"><div class="page-top">${act('street','‹ All shops')}</div>
    <div class="shop-scene plate">${front(d.kind)}</div>
    <div class="asks">${pickOne('kind','What it sells',kindChoices,d.kind)}${pickOne('town','Where',towns,d.town)}${pickOne('source','Goods from',sources,d.source)}
      ${act('roll-shop',icon('dice')+'Roll everything','','primary')}${act('undo-roll',icon('back'),'','square','One step back',{disabled:!back})}</div>
    <p class="hint">${d.town==='city'?'A city has common, uncommon and sometimes rare magic for sale.':d.town==='town'?'A town has common magic at most. Uncommon and rare things are usually found only in cities.':'A village has the plain things, and hardly anything above 75 gp.'}</p>
    <div class="trait big"><label><span>Name</span><input name="title" value="${e(d.title)}" maxlength="200" autocomplete="off"></label><div class="tools">${die('roll-name','name','',has('title'))}${lock('lock','the name','title',has('title'))}</div></div>
    <div class="trait"><label><span>What they notice</span><textarea name="oddity" rows="2">${e(d.oddity)}</textarea></label><div class="tools">${die('roll-oddity','detail','',has('oddity'))}${lock('lock','the detail','oddity',has('oddity'))}</div></div>
    <div class="trait"><label><span>Behind the counter</span><select name="keeper"><option value="new"${who==='new'?' selected':''}>Somebody new${keeper.mode==='new'?': '+e(keeper.name):''}</option><option value=""${who===''?' selected':''}>Nobody in particular</option>
      ${people.length?`<optgroup label="Your NPCs">${people.map(r=>`<option value="${e(r.id)}"${r.id===who?' selected':''}>${e(r.title)}</option>`).join('')}</optgroup>`:''}</select></label><div class="tools">${die('roll-keeper','keeper','',keeper.mode!=='new')}</div></div>
    ${keeper.mode==='new'&&keeper.line?`<p class="keeper-line">${e(keeper.line)}</p>`:''}
    <section><div class="split"><h2>On the shelves</h2>${act('add-shelf',icon('plus')+'Add something')}</div>
      ${d.stock.length?`<ul class="goods-list">${d.stock.map(g=>goodsRow(store,g,{key:g.key,figureHtml:money(g.price,'you name it'),actionsHtml:die('roll-good','thing instead of '+store.name(g),g.key,!!g.locked)+lock('lock-good',store.name(g),g.key,!!g.locked)+act('drop-good',icon('close'),g.key,'square','Leave out '+store.name(g))})).join('')}</ul>`:
        `<p class="empty">${d.source==='own'?'None of your homebrew suits this kind of shop. Try another kind, or add something yourself.':'The shelves are empty. Roll, or add something yourself.'}</p>`}</section>
    <div class="keep-bar"><button type="button" class="primary" data-gear="save-shop" data-key="">Open this shop</button><p class="error" role="alert"></p></div></div>`
}

// ---- Standing in one
export function shopView(store:Store,r:Row,buyerId:string,evening?:{title:string,has:boolean}){
  const s=shopOf(r)!,keeper=keeperOf(r,store.rows),owners=[...store.campaign?[store.campaign]:[],...store.heroes]
  const buyer=owners.find(o=>o.id===buyerId)??owners[0],purse=buyer?holdingOf(buyer).purse:0
  const own=sceneOf(r,''),p=own??scene(s.kind),v=keeper&&valuesOf(keeper)
  const good=(g:Good,i:number)=>{
    const now=asked(g,s.rate)
    return goodsRow(store,g,{key:'g'+i,figureHtml:money(now,'you name it')+(s.rate!==100&&g.price?`<small><s>${e(price(g.price))}</s></small>`:''),
      actionsHtml:(buyer?act('buy','Buy',String(i),now!==undefined&&now<=purse?'primary':'','Buy '+store.name(g)):'')+act('edit-good',icon('edit'),String(i),'quiet square','Price, number or remove: '+store.name(g))})
  }
  const sellButton=(key:string,x:Stack)=>{
    const each=offered(x,store.item(x.id))
    return act('sell-here','Sell'+(each===undefined?'':' for '+price(Math.min(each,s.till))),key,'','Sell '+store.name(x)+' to the shop')
  }
  return `<div class="shop"><div class="page-top">${act('back','‹ All shops')}<div class="actions">${evening?act('tonight',e((evening.has?'In ':'Plan for ')+evening.title),r.id,'','',{disabled:evening.has}):''}
      <button type="button" data-action="picture" data-id="${e(r.id)}">${own?'Change picture':'Your own picture'}</button>${act('open',"Notes and history",r.id)}</div></div>
    <header class="shop-head"><div class="shop-scene plate">${front(s.kind,r)}</div><div class="shop-title"><h2 tabindex="-1">${e(r.title)}</h2><p class="kind">${e(about(s))}</p></div></header>
    <aside class="counter"><section class="who">${s.oddity?`<p class="oddity">${e(s.oddity)}</p>`:''}${r.body.trim()?`<div class="writing">${markdown(r.body)}</div>`:''}
      ${keeper?`<div class="keeper"><p class="eyebrow">Behind the counter</p><p><button type="button" class="link" data-action="reference" data-id="${e(keeper.kind+'|'+keeper.id)}">${e(keeper.title)}</button></p><p>${e([v!.species,v!.calling].filter(Boolean).join(', '))}</p>${v!.voice?`<p><small>Voice</small> ${e(v!.voice)}</p>`:''}${v!.words?`<p class="says">“${e(v!.words.replace(/^[“"]|[”"]$/g,''))}”</p>`:''}</div>`:''}
      ${act('keeper',keeper?'Somebody else behind the counter':'Put somebody behind the counter',r.id,'quiet')}</section>
      <section class="haggle"><h3>Prices</h3><div class="stepper">${act('rate','−10%','-10','','Ten percent cheaper',{disabled:s.rate<=50})}<output>${s.rate}%</output>${act('rate','+10%','10','','Ten percent dearer',{disabled:s.rate>=200})}</div>
      <p class="hint">Haggling, a favour or a grudge. ${s.rate===100?'These are the usual prices.':act('rate','Back to the usual prices','0','link')}</p>
      <p>The till holds <strong>${e(price(s.till))}</strong>. ${act('till','Change',r.id,'link','Change what is in the till')}</p>
      <div class="actions">${act('restock',icon('dice')+'New stock',r.id)}</div></section>${p?`<p class="credit">${credit(p)}</p>`:''}</aside>
    <div class="trade"><div class="buyer">${buyer?pickOne('buyer','Who is buying and selling',owners.map((o):[string,string]=>[o.id,ownerName(o)]),buyer.id)+`<p class="purse-now"><small>Purse</small> ${e(price(purse))}</p>`:'<p>Start a campaign or add a character to buy things.</p>'}</div>
      <section><div class="split"><h2>On the shelves</h2>${act('add-good',icon('plus')+'Add something',r.id)}</div>
      ${s.stock.length?`<ul class="goods-list short">${s.stock.map(good).join('')}</ul>`:'<p class="empty">Everything is sold. Roll new stock, or add something.</p>'}</section>
      ${buyer?`<section><h2>To sell</h2><p class="hint">Equipment and magic items fetch half of what they are worth. Gems and art objects fetch all of it.</p>${packList(store,buyer,sellButton,ownerName(buyer)+(buyer.kind==='Campaign'?' is empty.':' carries nothing.'))}</section>`:''}</div></div>`
}
export {box}
