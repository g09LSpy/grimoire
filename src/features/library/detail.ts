// One entry: heading, what can be done with it, its numbers and its text.
import {escape as e,markdown} from '../../core/journal.ts'
import type {Item} from './data.ts'
import type {Shelf} from './shelf.ts'
import {btn,choices,fieldsFor,input,label,select} from './ui.ts'

function recipeActions({heroes,row}:Shelf,x:Item,target:string){
  if(x.finished)return '<p>Delivered to '+e(row(x.finished)?.title||'former party member')+'</p>'
  return heroes.length?target+btn('finish','Complete & deliver',x.id):'Add a character before delivery.'
}

function gearActions({heroes}:Shelf,x:Item,target:string){
  const give=heroes.length?target+input('qty','Quantity',1,true)+input('amount','Price each (cp)',x.price??'',true)+
    btn('give','Give',x.id)+btn('buy','Buy',x.id):'Add a character to assign gear.'
  return btn('recipe','Create recipe',x.id)+give
}

function actions(shelf:Shelf,x:Item,recipe:boolean){
  const target=select('hero','Recipient',choices(shelf.heroes))
  if(recipe)return recipeActions(shelf,x,target)
  if(shelf.monster){
    const encounters=[['','New encounter'],...choices(shelf.rows('Prep'))]
    return select('prep','Encounter',encounters)+btn('add','Add to encounter',x.id)
  }
  return shelf.gear?gearActions(shelf,x,target):''
}

function manage({campaign,favourites}:Shelf,x:Item,recipe:boolean){
  const own=x.custom?btn('notes','Notes & history',x.id)+(!x.finished?btn('edit','Edit',x.id):''):''
  const star=campaign?btn('star',favourites.includes(x.id)?'Unfavourite':'Favourite',x.id):''
  return own+(!recipe?btn('copy','Duplicate as homebrew',x.id)+star:'')
}

const statBlocks=(x:Item,keys:string[])=>keys.filter(k=>x[k]!=null&&x[k]!=='')
  .map(k=>'<div class="stat"><small>'+label(k)+'</small>'+e(Array.isArray(x[k])?x[k].join(' · '):x[k])+'</div>').join('')

export function detailView(shelf:Shelf,x:Item){
  const recipe=shelf.recipes.includes(x)
  const origin=recipe?'Campaign crafting':x.custom?'Homebrew':'SRD 5.2.1 · Wizards of the Coast LLC · CC BY 4.0'
  return '<section class="panel stack"><div class="split"><h3>'+e(x.title)+'</h3>'+btn('back','Back')+'</div>'+
    '<small>'+origin+'</small>'+
    '<div class="actions">'+manage(shelf,x,recipe)+'</div>'+
    '<div class="toolbar">'+actions(shelf,x,recipe)+'</div>'+
    '<div class="actions">'+statBlocks(x,fieldsFor(shelf.tab,recipe))+'</div>'+
    '<div class="writing">'+markdown(x.body)+'</div></section>'
}
