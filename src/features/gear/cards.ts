// The wall of wares: every item as a painted card with its price, on the shelves of a merchant.
import {escape as e} from '../../core/journal.ts'
import {icon,type Choice} from '../../ui/components.ts'
import type {Item} from '../library/data.ts'
import type {Shelf} from '../library/shelf.ts'
import {price} from '../library/ui.ts'
import {faceOf,kindIcon,picture} from './face.ts'
import {gearKind,isMagic,shelfOf,shelves} from './kinds.ts'
import {tiers,tiersOf,versions,worthOf} from './worth.ts'

const costs:Record<string,[number,number]>={'Under 1 gp':[0,99],'1 to 25 gp':[100,2500],'26 to 500 gp':[2501,50000],'501 to 5,000 gp':[50001,500000],'Over 5,000 gp':[500001,Infinity]}
const plain='Not magical'
/** An item with several strengths fits when one of them does. */
export const suits=(x:Item,{rarity,cost}:Record<string,string>)=>{
  if(rarity&&(rarity===plain?isMagic(x):!tiersOf(x).some(t=>t===rarity)))return false
  if(!cost)return true
  const [from,to]=costs[cost]??[0,Infinity]
  return versions(x).some(v=>{const n=worthOf(x,v);return n!==undefined&&n>=from&&n<=to})
}
export const choicesFor=(items:Item[],filters:Record<string,string>):Choice[]=>[
  {name:'kind',label:'Shelf',value:filters.kind,options:[['','Shelf'],...shelves.map(([id,name]):[string,string]=>[id,name])]},
  {name:'rarity',label:'Rarity',value:filters.rarity,options:[['','Rarity'],[plain,plain],...tiers.filter(t=>items.some(x=>tiersOf(x).includes(t))).map((t):[string,string]=>[t,t])]},
  {name:'cost',label:'Value',value:filters.cost,options:[['','Value'],...Object.keys(costs).map((c):[string,string]=>[c,c])]}]

const least=(x:Item)=>{const all=versions(x).map(v=>worthOf(x,v)).filter(n=>n!==undefined);return all.length?Math.min(...all):undefined}
const rank=(x:Item)=>{const t=tiersOf(x)[0];return t?tiers.indexOf(t):isMagic(x)?0:-1}
export const orders=[['name','By name'],['cheap','Value, low to high'],['dear','Value, high to low'],['rare','Rarest first']] as const
/** What an order goes by. NaN comes last either way. */
export const measure=(order:string):((x:Item)=>number)|undefined=>order==='cheap'?x=>least(x)??NaN:order==='dear'?x=>-(least(x)??NaN):order==='rare'?x=>-rank(x):undefined

const tagOf=(x:Item)=>{const from=least(x),n=new Set(versions(x).map(v=>worthOf(x,v)).filter(v=>v!==undefined)).size;return from===undefined?'':(n>1?'from ':'')+price(from)}
export const kindText=(x:Item)=>{
  const group=String(x.group??'').replace(/ \(.*/,''),all=tiersOf(x)
  return [group==='Custom'?'':group,all.length>1?all[0]+' to '+all.at(-1)!.toLowerCase():all[0]].filter(Boolean).join(', ')
}
export function wareCard(shelf:Pick<Shelf,'picture'|'favourites'|'campaign'>,x:Item){
  const star=shelf.favourites.includes(x.id),f=faceOf(x,shelf.picture(x)),tag=tagOf(x),tier=tiersOf(x).at(-1)
  return `<li class="beast ware"${tier?` data-tier="${tier.toLowerCase().replace(' ','-')}"`:''}><button type="button" class="beast-open" data-lib="view" data-key="${e(x.id)}"><span class="face${f.kind?' like-it':''}">${picture(f)}${f.kind?`<span class="sigil">${kindIcon(f.kind)}</span>`:''}</span>
    <span class="beast-words">${tag?`<span class="price-tag">${e(tag)}</span>`:''}<span class="name">${e(x.title)}</span><span class="about">${e([x.custom?'Homebrew':'',kindText(x)].filter(Boolean).join(' · '))}</span></span></button>
    ${shelf.campaign?`<button type="button" class="beast-star" data-lib="star" data-key="${e(x.id)}" aria-pressed="${star}" aria-label="Favourite: ${e(x.title)}" title="Favourite (F)">${icon('star')}</button>
    <button type="button" class="beast-fight to-stash" data-lib="quick-stash" data-key="${e(x.id)}" aria-label="Put ${e(x.title)} in the party stash" title="Put one in the party stash">${icon('gear-chest')}<span aria-hidden="true">Stash</span></button>`:''}</li>`
}
export const shelfRow=(counts:Map<string,number>,current='')=>shelves.map(([id,name,symbol])=>{
  const n=counts.get(id)??0
  return `<button type="button" data-lib="kind" data-key="${id}" aria-pressed="${id===current}"${n||id===current?'':' disabled'}>${icon(symbol)}<span>${name}</span><small>${n}</small></button>`
}).join('')
export {gearKind,shelfOf}
