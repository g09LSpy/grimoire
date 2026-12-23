// Library buttons that change the vault. Each returns the records to save, or nothing when cancelled.
import {entry,revise} from '../../core/journal.ts'
import type {VaultRecord as Row} from '../../sync/vault.ts'
import {countOf,encounterName,withFoes} from './combat-link.ts'
import type {Item} from './data.ts'
import {nameOf,holdingOf,type Stack} from '../gear/holding.ts'
import {ownerName} from '../gear/parts.ts'
import {stackFrom} from '../gear/deal.ts'
import {putIn} from '../gear/trades.ts'
import {copper,price} from './ui.ts'
import {deliver,unfinished} from './recipes.ts'
import {favouritesOf,type Shelf} from './shelf.ts'

type Form={
  val:(name:string)=>string,
  confirm:(message:string)=>boolean,
}

function star({campaign,favourites}:Shelf,id:string){
  const next=favourites.includes(id)?favourites.filter(k=>k!==id):[...favourites,id]
  return [revise(campaign,{fields:{...campaign.fields,favourites:next}})]
}

function addToEncounter(shelf:Shelf,x:Item,prep:Row|undefined,count:number){
  const foes=withFoes(prep?.fields.foes,x,count)
  return [prep?revise(prep,{fields:{...prep.fields,foes}}):entry('Prep',encounterName(x,shelf.rows('Prep')),'',{foes})]
}

function finish(shelf:Shelf,recipe:Item,id:string,hero:Row,form:Form){
  const item=shelf.find(recipe.item)
  if(!item||recipe.finished)throw Error('Missing output or already delivered.')
  if(unfinished(recipe)&&!form.confirm('Mark all remaining work complete and deliver '+item.title+'?'))return
  return deliver(hero,item,shelf.row(id),recipe.days)
}

/** One of an item, in the strength that was chosen on its page. */
export const chosenStack=(shelf:Pick<Shelf,'find'|'items'>,x:Item,val:Form['val']):Stack=>
  stackFrom({item:shelf.find,items:shelf.items},x,val('as')||undefined,val('base')||undefined)

function acquire(shelf:Shelf,to:Row,x:Item,buying:boolean,{val}:Form){
  const qty=+val('qty'),each=buying?copper(val('amount')):0
  if(!Number.isSafeInteger(qty)||qty<1||!Number.isSafeInteger(each)){
    throw Error('Enter a quantity and valid price, such as 2 gp 5 sp.')
  }
  return [putIn(to.id,{...chosenStack(shelf,x,val),qty},-each*qty).change(to)]
}

export function recordChanges(shelf:Shelf,op:string,id:string,form:Form):Row[]|undefined{
  const {row}=shelf,{val}=form
  const x=shelf.find(id),hero=row(val('hero'))
  switch(op){
    case 'star':return star(shelf,id)
    case 'add':return addToEncounter(shelf,x,row(val('prep')),countOf(val('count')))
    case 'finish':return finish(shelf,x,id,hero,form)
    case 'give':case 'buy':return acquire(shelf,hero,x,op==='buy',form)
    case 'quick-stash':return [putIn(shelf.campaign!.id,stackFrom({item:shelf.find,items:shelf.items},x)).change(shelf.campaign!)]
  }
}

/** What to say once the change is saved. `changes` are the records as they were saved. */
export function doneMessage(shelf:Shelf,op:string,id:string,{val}:Form,changes:Row[]){
  const x=shelf.find(id),hero=changes[0],stack=['give','buy'].includes(op)?nameOf(chosenStack(shelf,x,val)):'',some=(val('qty')==='1'?'':val('qty')+' × ')+stack
  switch(op){
    case 'star':return x.title+(favouritesOf(hero).includes(id)?' is now a favourite':' is no longer a favourite')
    case 'add':return (countOf(val('count'))>1?countOf(val('count'))+' × ':'')+x.title+' added to '+hero.title
    case 'give':return some+(hero.kind==='Campaign'?' put in the stash':' given to '+hero.title)
    case 'buy':return ownerName(hero)+': '+some+' bought. '+price(holdingOf(hero).purse)+' left'
    case 'finish':return (shelf.find(x.item)?.title??'The item')+' delivered to '+(hero.kind==='Campaign'?'the party stash':hero.title)
  }
}
