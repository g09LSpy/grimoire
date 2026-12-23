// One entry: heading, what can be done with it, its numbers and its text.
import {escape as e,markdown} from '../../core/journal.ts'
import {brewOf,officialBrew,structured} from './catalog.ts'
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

// An entry from a newer version, or a damaged one, says why it cannot be edited.
function problem({row}:Shelf,x:Item){
  if(!x.custom)return
  const found=structured(row(x.id))
  return ['readonly','damaged'].includes(found.status)&&'reason' in found?found:undefined
}

function manage(shelf:Shelf,x:Item,recipe:boolean){
  const {campaign,favourites}=shelf,blocked=problem(shelf,x)
  const edit=blocked?(blocked.status==='damaged'?btn('rescue','Rebuild from its text',x.id):''):!x.finished?btn('edit','Edit',x.id):''
  const own=x.custom?btn('notes','Notes & history',x.id)+edit:''
  const star=campaign?btn('star',favourites.includes(x.id)?'Unfavourite':'Favourite',x.id):''
  return own+(!recipe?(blocked?'':btn('copy','Duplicate and modify',x.id))+star:'')
}

export const statBlocks=(x:Record<string,any>,keys:string[])=>keys.filter(k=>x[k]!=null&&x[k]!=='')
  .map(k=>'<div class="stat"><small>'+label(k)+'</small>'+e(Array.isArray(x[k])?x[k].join(' · '):x[k])+'</div>').join('')

/** The structured table behind an entry, when it can be rolled. */
export function rollable({row}:Shelf,x:Item){
  const brew=x.custom?brewOf(row(x.id)):x.id.startsWith('tables/')?officialBrew(x):undefined
  return brew?.type==='table'&&brew.dice?brew:undefined
}

export function detailView(shelf:Shelf,x:Item){
  const recipe=shelf.recipes.includes(x),blocked=problem(shelf,x),table=rollable(shelf,x)
  const origin=recipe?'Campaign crafting':x.custom?'Homebrew':'SRD 5.2.1 · Wizards of the Coast LLC · CC BY 4.0'
  const made=recipe?shelf.find(x.item):undefined
  return '<section class="panel stack"><div class="split"><h3>'+e(x.title)+'</h3>'+btn('back','Back')+'</div>'+
    '<small>'+origin+'</small>'+(blocked?'<p role="note">'+e(blocked.reason)+'</p>':'')+
    '<div class="actions">'+manage(shelf,x,recipe)+'</div>'+
    '<div class="toolbar">'+actions(shelf,x,recipe)+'</div>'+
    (table?'<div class="actions">'+btn('roll','Roll '+table.dice,x.id)+'</div><div id="rolled" role="status"></div>':'')+
    (recipe?'<p>Makes '+(made?btn('view',made.title,made.id):'an item that is no longer here')+'</p>':'')+
    '<div class="actions">'+statBlocks(x,fieldsFor(shelf.tab,recipe))+'</div>'+
    '<div class="writing">'+markdown(x.body)+'</div></section>'
}
