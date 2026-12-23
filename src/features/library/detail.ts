// One entry: its page, the picture beside it and what can be done with it.
import {escape as e} from '../../core/journal.ts'
import {classPortrait,plate,plateFor,portraits,type Plate} from '../../ui/art.ts'
import {plateFigure} from '../../ui/components.ts'
import {statusBadge} from '../campaign/status.ts'
import {kindFigure} from './bestiary.ts'
import {ownPicture} from './browse.ts'
import {runningFight} from './combat-link.ts'
import {estimateView} from './estimate-view.ts'
import {brewOf,officialBrew,structured} from './catalog.ts'
import type {Item} from './data.ts'
import {pageOf,sheetOf} from './pages.ts'
import type {Shelf} from './shelf.ts'
import {btn,choices,input,price,select} from './ui.ts'

function recipeActions({heroes,row}:Shelf,x:Item){
  if(x.finished)return '<p>Delivered to '+e(row(x.finished)?.title||'former party member')+'</p>'
  if(!heroes.length)return '<p>Add a character before delivery.</p>'
  return '<div class="toolbar">'+select('hero','Recipient',choices(heroes))+btn('finish','Complete & deliver',x.id,'primary')+'</div>'
}

function gearActions({heroes}:Shelf,x:Item){
  if(!heroes.length)return '<p>Add a character to give or sell this.</p>'
  return '<div class="toolbar">'+select('hero','Recipient',choices(heroes))+input('qty','Quantity',1,true)+
    input('amount','Price each',price(x.price),false,'placeholder="2 gp 5 sp"')+
    btn('give','Give',x.id)+btn('buy','Buy',x.id,'primary')+'</div>'
}

/** What the DM already chose for the next fight. */
export type Plan={prep?:string,count?:string}
function encounterActions(shelf:Shelf,x:Item,{prep:chosen,count='1'}:Plan){
  const prep=shelf.rows('Prep'),running=runningFight(prep)
  const name=(r:{id:string,title:string})=>r.id===running?.id?r.title+' (fighting now)':r.title
  const prepared=chosen===''||prep.some(r=>r.id===chosen)?chosen:running?.id
  return '<div class="toolbar combat">'+input('count','How many',count,true,'max="100" inputmode="numeric"')+
    select('prep','Encounter',[['','New encounter'],...prep.map(r=>[r.id,name(r)])],prepared)+
    btn('fight','Fight now',x.id,'primary')+btn('add','Add to encounter',x.id)+'</div>'
}

// An entry from a newer version, or a damaged one, says why it cannot be edited.
function problem({row}:Shelf,x:Item){
  if(!x.custom)return
  const found=structured(row(x.id))
  return ['readonly','damaged'].includes(found.status)&&'reason' in found?found:undefined
}

/** The file box covers its label, so it works with a click, a tap and the keyboard. */
function pictureButtons(shelf:Shelf,x:Item){
  const own=shelf.picture(x)
  return '<label class="file-button"><span>'+(own?'Replace picture':'Add your picture')+'</span>'+
    '<input type="file" name="picture" data-key="'+e(x.id)+'" accept="image/png,image/jpeg,image/webp"></label>'+
    (own?btn('unpicture','Remove picture',x.id):'')
}

function manage(shelf:Shelf,x:Item,recipe:boolean){
  const {campaign,favourites}=shelf,blocked=problem(shelf,x)
  const edit=blocked?(blocked.status==='damaged'?btn('rescue','Rebuild from its text',x.id):''):!x.finished?btn('edit','Edit',x.id):''
  const own=x.custom?edit+btn('notes','Notes & history',x.id):''
  const star=campaign?btn('star',favourites.includes(x.id)?'Unfavourite':'Favourite',x.id):''
  const craft=shelf.gear&&!recipe?btn('recipe','Create recipe',x.id):''
  const face=shelf.monster?pictureButtons(shelf,x):''
  return '<div class="actions deeds">'+(recipe?own:star+craft+face+(blocked?'':btn('copy','Duplicate and modify',x.id))+own)+'</div>'
}

/** The structured table behind an entry, when it can be rolled. */
export function rollable({row}:Shelf,x:Item){
  const brew=x.custom?brewOf(row(x.id)):x.id.startsWith('tables/')?officialBrew(x):undefined
  return brew?.type==='table'&&brew.dice?brew:undefined
}

const isRecipe=(shelf:Shelf,x:Item)=>shelf.recipes.includes(x)
export function readingView(shelf:Shelf,x:Item,plan:Plan={}){
  const recipe=isRecipe(shelf,x),blocked=problem(shelf,x),table=rollable(shelf,x)
  const deeds=recipe?recipeActions(shelf,x):shelf.monster?encounterActions(shelf,x,plan):shelf.gear?gearActions(shelf,x):''
  const made=recipe?shelf.find(x.item):undefined
  const badge=x.custom?statusBadge(shelf.row(x.id).tags):''
  const actionsHtml=(blocked?'<p role="note">'+e(blocked.reason)+'</p>':'')+(badge?'<p class="badge-line">'+badge+'</p>':'')+
    '<div class="deed-box">'+deeds+manage(shelf,x,recipe)+'</div>'+
    (table?'<div class="actions">'+btn('roll','Roll '+table.dice,x.id,'primary')+'</div><div id="rolled" role="status"></div>':'')
  const brew=x.custom?brewOf(shelf.row(x.id)):undefined
  const page=pageOf(recipe?'recipe':shelf.monster?'monster':shelf.gear?'item':'rule',sheetOf(x,brew),{
    actionsHtml,custom:Boolean(x.custom),
      source:x.custom?recipe?undefined:'Homebrew':'SRD 5.2.1, Wizards of the Coast LLC, CC BY 4.0',
      makesHtml:'<p>Makes '+(made?btn('view',made.title,made.id,'quiet'):'an item that is no longer here')+'</p>'
    })
  return page+(shelf.monster&&brew?.type==='monster'?estimateView(brew):'')
}

// A class has a portrait. A species has one only when a person of that people was painted.
function plateOf(shelf:Shelf,x:Item):Plate|undefined{
  if(shelf.monster)return plateFor(x.id)??ownPicture(x)
  if(x.group==='classes')return classPortrait(x.title)
  if(x.group==='subclasses')return classPortrait(String(x.parent??''))
  if(x.group!=='species')return
  const word=x.title.toLowerCase(),[best]=portraits(word)
  return best?.people?.includes(word)?best:undefined
}

export function besideView(shelf:Shelf,x:Item){
  const own=shelf.picture(x)
  if(own)return '<figure class="plate-block"><div class="plate tall"><img src="'+e(own)+'" alt="'+e(x.title)+'"></div></figure>'
  const plate=plateOf(shelf,x)
  return !plate&&shelf.monster?kindFigure(x):plateFigure(plate,'tall')
}
/** Nobody has painted the items, so their chapter shows the market they come from. A phone leaves it out. */
export const sceneryView=(shelf:Shelf)=>shelf.gear?plateFigure(plate('scene-market'),'tall'):''
