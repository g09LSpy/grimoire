// Library buttons that change the vault. Each returns the records to save, or nothing when cancelled.
import {entry,revise} from '../../core/journal.ts'
import type {VaultRecord as Row} from '../../sync/vault.ts'
import {foe,stock,type Item,type Stack} from './data.ts'
import {deliver,unfinished} from './recipes.ts'
import type {Shelf} from './shelf.ts'

type Form={
  val:(name:string)=>string,
  confirm:(message:string)=>boolean,
  prompt:(message:string)=>string|null
}

function star({campaign,favourites}:Shelf,id:string){
  const next=favourites.includes(id)?favourites.filter(k=>k!==id):[...favourites,id]
  return [revise(campaign,{fields:{...campaign.fields,favourites:next}})]
}

function addToEncounter(x:Item,prep:Row|undefined){
  const foes=[...(Array.isArray(prep?.fields.foes)?prep.fields.foes:[]),foe(x)]
  return [prep?revise(prep,{fields:{...prep.fields,foes}}):entry('Prep',x.title+' encounter','',{foes})]
}

function finish(shelf:Shelf,recipe:Item,id:string,hero:Row,form:Form){
  const item=shelf.find(recipe.item)
  if(!item||recipe.finished)throw Error('Missing output or already delivered.')
  if(unfinished(recipe)&&!form.confirm('Mark all remaining work complete and deliver '+item.title+'?'))return
  return deliver(hero,item,shelf.row(id),recipe.days)
}

function fund(owner:Row,{val}:Form){
  const purse=+val('funds')
  if(!val('funds')||!Number.isSafeInteger(purse)||purse<0)throw Error('Enter whole copper pieces.')
  return [revise(owner,{fields:{...owner.fields,purse}})]
}

function acquire(hero:Row,x:Item,buying:boolean,{val}:Form){
  const qty=+val('qty'),price=buying?+val('amount'):0
  if(!Number.isSafeInteger(qty)||qty<1||!Number.isSafeInteger(price)||price<0||buying&&!val('amount')){
    throw Error('Enter a quantity and valid price.')
  }
  return [stock(hero,x,qty,-price*qty)]
}

function sell(owner:Row,item:Pick<Item,'id'|'title'>,form:Form){
  const price=form.prompt('Sale price in copper pieces')
  if(price===null)return
  if(!/^\d+$/.test(price))throw Error('Enter whole copper pieces.')
  return [stock(owner,item,-1,+price)]
}

export function recordChanges(shelf:Shelf,op:string,id:string,form:Form):Row[]|undefined{
  const {row}=shelf,{val}=form
  const x=shelf.find(id),hero=row(val('hero')),owner=row(val('owner'))
  // A carried item may no longer be in the library; its stack still names it.
  const carried=()=>x??(owner.fields.pack as Stack[]).find(s=>s.id===id)!
  switch(op){
    case 'star':return star(shelf,id)
    case 'add':return addToEncounter(x,row(val('prep')))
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
