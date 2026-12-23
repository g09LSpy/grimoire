// The wall of painted cards in Monsters and Gear, or the folio with list, painting and page side by side.
import {escape as e} from '../../core/journal.ts'
import {challenge} from '../../homebrew/calc.ts'
import {forKind,type Plate} from '../../ui/art.ts'
import {credit,filterBar,icon,type Choice} from '../../ui/components.ts'
import {measure,orders as wareOrders,shelfRow,wareCard} from '../gear/cards.ts'
import {shelfOf} from '../gear/kinds.ts'
import {creatureKind,filterChoices,filterItems,kindOf,pictureOf,shelves,types,type Search} from './browse.ts'
import type {Item} from './data.ts'
import type {Shelf} from './shelf.ts'
import {btn,label} from './ui.ts'

export type View='gallery'|'folio'
const memory=(tab:string)=>tab==='Gear'?'grimoire-gear-view':'grimoire-monster-view'
export const rememberedView=(tab='Monsters'):View=>localStorage.getItem(memory(tab))==='folio'?'folio':'gallery'
export const rememberView=(view:View,tab='Monsters')=>localStorage.setItem(memory(tab),view)

// ---- Order and counts
export const orders=[['name','By name'],['rising','CR, low to high'],['falling','CR, high to low']] as const
export type Order=typeof orders[number][0]|typeof wareOrders[number][0]
const byName=new Intl.Collator(undefined,{numeric:true,sensitivity:'base'})
const sorted=new WeakMap<Item[],Map<Order,Item[]>>()
/** The whole library in this order. Made once, so that typing only has to filter. */
export function inSequence(items:Item[],order:Order='name'){
  let known=sorted.get(items)
  if(!known)sorted.set(items,known=new Map())
  const found=known.get(order)
  if(found)return found
  let list:Item[]
  if(order==='name')list=[...items].sort((a,b)=>byName.compare(a.title,b.title))
  else{
    const turn=order==='falling'?-1:1,by=measure(order)??((x:Item)=>challenge(String(x.cr??'')))
    // What has no rating or value comes last either way.
    const rating=new Map(items.map(x=>[x,by(x)]))
    list=[...inSequence(items)].sort((a,b)=>{
      const [m,n]=[rating.get(a)!,rating.get(b)!]
      return Number.isNaN(m)||Number.isNaN(n)?Number(Number.isNaN(m))-Number(Number.isNaN(n)):(m-n)*turn
    })
  }
  known.set(order,list)
  return list
}
/** What the filters leave, and how many of each kind there would be without the choice of a kind. */
export function arrange(shelf:Pick<Shelf,'items'|'favourites'|'used'>&{gear?:boolean},search:Search,order:Order='name'){
  const {kind,...filters}=search.filters
  const all=filterItems(inSequence(shelf.items,order),{...search,filters},shelf.favourites,shelf.used)
  const counts=new Map<string,number>(),home:(x:Item)=>string=shelf.gear?shelfOf:kindOf
  for(const x of all)counts.set(home(x),(counts.get(home(x))??0)+1)
  return {hits:kind?all.filter(x=>home(x)===kind):all,counts}
}

// ---- Pictures
/** What stands for a creature: the DM's picture, a painting of it, or a painting of where its kind lives. */
export function faceOf(shelf:Pick<Shelf,'picture'>,x:Item):{src?:string,plate?:Plate,kind?:boolean}{
  const src=shelf.picture(x)
  if(src)return {src}
  const plate=pictureOf(x)
  return plate?{plate}:{plate:forKind(kindOf(x)),kind:true}
}
const image=(p:Plate)=>`<img src="${e(p.file)}"${p.own?'':` width="${p.width}" height="${p.height}"`} alt="" loading="lazy" decoding="async" style="--focus-at:${e(p.focus)}">`
const symbol=(x:Item)=>`<span class="sigil">${icon('type-'+kindOf(x))}</span>`
export function facePicture(shelf:Pick<Shelf,'picture'>,x:Item){
  const {src,plate,kind}=faceOf(shelf,x)
  return `<span class="face${kind?' of-kind':''}">${src?`<img src="${e(src)}" alt="" loading="lazy" decoding="async">`:plate?image(plate):''}${kind?symbol(x):''}</span>`
}
/** The painting beside a stat block when nobody has painted the creature. It says so. */
export function kindFigure(x:Item){
  const plate=forKind(kindOf(x)),name=kindOf(x)
  return `<figure class="plate-block"><div class="plate tall of-kind">${plate?image(plate):''}${symbol(x)}</div>
    <figcaption class="credit"><span class="no-picture">No picture of this creature yet.${plate?` This is where ${/^[aeiou]/.test(name)?'an':'a'} ${e(name)} may be found.`:''}</span>
    ${plate?credit(plate):''}</figcaption></figure>`
}

// ---- Cards
const wax='M49 4c9-3 14 5 22 7s17 3 19 13-1 15 3 23 5 15-1 23-12 8-17 15-14 12-23 9-14 1-23-1-13-10-19-17S1 63 4 53s1-15 5-24 10-10 17-15S40 7 49 4Z'
export const crSeal=(cr:unknown)=>cr===undefined||cr===''?'':
  `<span class="cr-seal"><svg viewBox="0 0 100 100" aria-hidden="true"><path d="${wax}"/><circle cx="50" cy="50" r="33"/></svg><span><abbr title="Challenge Rating">CR</abbr> ${e(cr)}</span></span>`

export function card(shelf:Pick<Shelf,'picture'|'favourites'|'campaign'>,x:Item){
  const star=shelf.favourites.includes(x.id)
  return `<li class="beast"><button type="button" class="beast-open" data-lib="view" data-key="${e(x.id)}">${facePicture(shelf,x)}${crSeal(x.cr)}
    <span class="beast-words"><span class="name">${e(x.title)}</span><span class="about">${e([x.custom?'Homebrew':'',creatureKind(x)].filter(Boolean).join(' · '))}</span></span></button>
    ${shelf.campaign?`<button type="button" class="beast-star" data-lib="star" data-key="${e(x.id)}" aria-pressed="${star}" aria-label="Favourite: ${e(x.title)}" title="Favourite (F)">${icon('star')}</button>`:''}
    <button type="button" class="beast-fight" data-lib="quick-fight" data-key="${e(x.id)}" aria-label="Fight ${e(x.title)} now" title="Put one into the fight and open the tracker">${icon('shield')}<span aria-hidden="true">Fight</span></button></li>`
}
const cardOf=(shelf:Shelf,x:Item)=>shelf.gear?wareCard(shelf,x):card(shelf,x)
export const chunk=60
const cards=(shelf:Shelf,list:Item[],name='')=>`<ul class="beasts${name?' strip':''}"${name?` aria-label="${name}" tabindex="-1"`:''}>${list.map(x=>cardOf(shelf,x)).join('')}</ul>`
export const moreCards=(shelf:Shelf,hits:Item[],from:number)=>hits.slice(from,from+chunk).map(x=>cardOf(shelf,x)).join('')
export const moreButton=(left:number)=>left>0?btn('more-cards','Show more ('+left+' left)'):''

/** `narrowed` leaves out the short shelves, because a search should answer with its matches first. */
export function wallView(shelf:Shelf,hits:Item[],shown:number,narrowed:boolean){
  if(!hits.length)return `<div class="blank"><h3>No such ${shelf.gear?'item':'creature'}</h3><p>Nothing here matches. Loosen the filters, or write the ${shelf.gear?'item':'creature'} yourself.</p>`+
    '<div class="actions">'+btn('clear','Show all')+btn('new',shelf.gear?'New item':'New monster')+'</div></div>'
  const known=(ids:string[],most:number)=>[...new Set(ids)].map(id=>shelf.find(id)).filter(x=>x&&shelf.items.includes(x)).slice(0,most)
  const strip=(title:string,ids:string[])=>{
    const list=narrowed?[]:known(ids,12)
    return list.length?`<section class="short-shelf"><h2>${title}</h2>${cards(shelf,list,title)}</section>`:''
  }
  const above=strip('Favourites',shelf.favourites)+strip('Recently used',shelf.used)
  return (above?'<div class="short-shelves">'+above+'</div>':'')+(above?`<h2 class="whole">${shelf.gear?'All wares':'The whole bestiary'}</h2>`:'')+cards(shelf,hits.slice(0,shown))+
    `<div class="actions" id="more-cards">${moreButton(hits.length-shown)}</div>`
}

export const kindRow=(counts:Map<string,number>,current='',gear=false)=>gear?shelfRow(counts,current):types.map(t=>{
  const n=counts.get(t)??0
  return `<button type="button" data-lib="kind" data-key="${t}" aria-pressed="${t===current}"${n||t===current?'':' disabled'}>${icon('type-'+t)}<span>${label(t)}</span><small>${n}</small></button>`
}).join('')

// ---- The page around both views
export type BestiarySearch=Search&{view?:View,order?:Order}
export function bestiaryFrame(shelf:Shelf,{section,query,filters,view='gallery',order='name'}:BestiarySearch){
  const sort:Choice={name:'sort',label:'Order',value:order,options:(shelf.gear?wareOrders:orders).map(([v,text])=>[v,text])}
  const bar=filterBar({id:'filter',query,placeholder:'Search names and text',choices:[...filterChoices(shelf,filters),sort]})
  const tab=(v:View,name:string)=>`<button type="button" data-lib="show-as" data-key="${v}"${v===view?' aria-current="true"':''}>${name}</button>`
  const look=`<div class="look tabs" role="group" aria-label="Show as">${tab('gallery','Gallery')}${tab('folio','Folio')}</div>`
  const top=shelf.gear?shelves(shelf,section):`<nav class="tabs shelves" aria-label="Bestiary">${tab('gallery','Gallery')}${tab('folio','Folio')}<span class="makers">
    <button type="button" class="quiet" data-lib="paste" data-key=""><span>Paste<span class="wide-only"> a stat block</span></span></button>${btn('new','New monster')}</span></nav>`
  const head=`<div class="split index-head"><p class="count" id="count" aria-live="polite"></p><div class="actions"><span id="narrowed" hidden>${btn('clear','Show all',section,'quiet')}</span>${shelf.gear?`<button type="button" class="square narrow-only" data-lib="new" data-key="" aria-label="New item" title="New item">${icon('plus')}</button>`+look:''}</div></div>`
  const source='<p class="credit">SRD 5.2.1, Wizards of the Coast LLC, CC BY 4.0. See Legal.</p>'
  const keys='<p class="credit keys">Keys: / to search, arrows to move, Enter to open, Escape to go back, F to mark a favourite.</p>'
  const body=view==='gallery'?`<div class="gallery"><div class="gallery-top">${bar}<div class="kinds" role="group" aria-label="${shelf.gear?'Shelves':'Kinds of creature'}" id="kinds"></div></div>${head}
      <div id="matches"></div>${keys}${source}</div>`:
    `<div class="triptych"><div class="return">${btn('back','‹ Back')}</div><section class="index" aria-label="Library list">${bar}${head}<div id="matches"></div>${keys}${source}</section>
      <div class="beside"></div><section class="reading" id="reading" tabindex="-1" aria-label="Entry"></section></div>`
  return `<div class="library" data-page="${shelf.tab.toLowerCase()}" data-view="${view}">${top}${body}</div>`
}
