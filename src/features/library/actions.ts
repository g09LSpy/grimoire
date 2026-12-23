// Library buttons that change the vault. Each returns the records to save, or nothing when cancelled.
import {entry,revise} from '../../core/journal.ts'
import type {VaultRecord as Row} from '../../sync/vault.ts'
import {countOf,encounterName,withFoes} from './combat-link.ts'
import {stock,type Item,type Stack} from './data.ts'
import {copper,price} from './ui.ts'
import {deliver,unfinished} from './recipes.ts'
import {favouritesOf,type Shelf} from './shelf.ts'

type Form={
  val:(name:string)=>string,
  confirm:(message:string)=>boolean,
  prompt:(message:string)=>string|null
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

const badAmount='Enter an amount such as 12 gp 3 sp, or whole copper pieces.'
function fund(owner:Row,{val}:Form){
  const purse=copper(val('funds'))
  if(!Number.isSafeInteger(purse))throw Error(badAmount)
  return [revise(owner,{fields:{...owner.fields,purse}})]
}

function acquire(hero:Row,x:Item,buying:boolean,{val}:Form){
  const qty=+val('qty'),each=buying?copper(val('amount')):0
  if(!Number.isSafeInteger(qty)||qty<1||!Number.isSafeInteger(each)){
    throw Error('Enter a quantity and valid price, such as 2 gp 5 sp.')
  }
  return [stock(hero,x,qty,-each*qty)]
}

function sell(owner:Row,item:Pick<Item,'id'|'title'>,form:Form){
  const answer=form.prompt('Sale price, such as 2 gp 5 sp')
  if(answer===null)return
  const paid=copper(answer)
  if(!Number.isSafeInteger(paid))throw Error(badAmount)
  return [stock(owner,item,-1,paid)]
}

export function recordChanges(shelf:Shelf,op:string,id:string,form:Form):Row[]|undefined{
  const {row}=shelf,{val}=form
  const x=shelf.find(id),hero=row(val('hero')),owner=row(val('owner'))
  // A carried item may no longer be in the library; its stack still names it.
  const carried=()=>x??(owner.fields.pack as Stack[]).find(s=>s.id===id)!
  switch(op){
    case 'star':return star(shelf,id)
    case 'add':return addToEncounter(shelf,x,row(val('prep')),countOf(val('count')))
    case 'finish':return finish(shelf,x,id,hero,form)
    case 'fund':return fund(owner,form)
    case 'give':case 'buy':return acquire(hero,x,op==='buy',form)
    case 'sell':return sell(owner,carried(),form)
    case 'move':{
      const item=carried()
      return [stock(owner,item,-1,0),stock(row(val('other')),item,1,0)]
    }
  }
}

/** What to say once the change is saved. `changes` are the records as they were saved. */
export function doneMessage(shelf:Shelf,op:string,id:string,{val}:Form,changes:Row[]){
  const x=shelf.find(id),hero=changes[0],some=val('qty')+' × '+x?.title
  switch(op){
    case 'star':return x.title+(favouritesOf(hero).includes(id)?' is now a favourite':' is no longer a favourite')
    case 'add':return (countOf(val('count'))>1?countOf(val('count'))+' × ':'')+x.title+' added to '+hero.title
    case 'give':return some+' given to '+hero.title
    case 'buy':return hero.title+' bought '+some+'. '+price(hero.fields.purse)+' left'
    case 'sell':return hero.title+' sold one item and has '+price(hero.fields.purse)
    case 'move':return 'One item handed to '+changes[1].title
    case 'fund':return hero.title+' has '+price(hero.fields.purse)
    case 'finish':return (shelf.find(x.item)?.title??'The item')+' delivered to '+hero.title
  }
}
