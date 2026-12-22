// The homebrew and recipe edit form, and the record it produces.
import {entry,revise,escape as e} from '../../core/journal.ts'
import type {VaultRecord as Row} from '../../sync/vault.ts'
import type {Item} from './data.ts'
import type {Shelf} from './shelf.ts'
import {btn,fieldsFor,input,label,numeric,select} from './ui.ts'
import {craftDetails,existingRecipeNote,newRecipe,recipeNote} from './recipes.ts'

export type Editing={x?:Item,recipe:boolean,copy:boolean,original?:Row,fields:Item,note:string,section:string}

// What the form starts from: the entry itself, a copy of it, or a fresh recipe for it.
export function editing(shelf:Shelf,section:string,x?:Item,recipe=false,copy=false):Editing{
  const editable=x?.custom&&!copy&&(!recipe||shelf.recipes.includes(x))
  const original=editable?shelf.row(x.id):undefined
  const base={x,recipe,copy,original,section}
  if(recipe&&!original)return {...base,...newRecipe(x!,shelf.craftRules)}
  return {...base,fields:x??{id:'',title:'',body:'',group:''},note:''}
}

function keyInput(recipe:boolean,fields:Item,k:string){
  const value=Array.isArray(fields[k])?fields[k].join(', '):fields[k]??''
  const num=numeric.includes(k)&&k!=='initiative'
  const extra=recipe&&numeric.includes(k)?'required':k==='initiative'?'type="number"':''
  return input(k,label(k),value,num,extra)
}

function categorySelect({groups}:Shelf,{fields,section}:Editing){
  return select('group','Category',groups.map(k=>[k,label(k)]),fields.group||section||'rules')
}

export function formView(shelf:Shelf,state:Editing){
  const {recipe,copy,fields}=state
  const guidance=recipe?(state.original?existingRecipeNote:recipeNote(state.note))+craftDetails(shelf.craftRules):''
  return '<form class="panel stack"><div class="split"><h3>'+(recipe?'Crafting recipe':'Homebrew')+'</h3>'+
    btn('back','Back')+'</div>'+guidance+
    '<div class="form-grid">'+input('title','Name',fields.title+(copy?' (copy)':''),false,'required maxlength="180"')+
    (shelf.tab==='Rules'?categorySelect(shelf,state):'')+
    fieldsFor(shelf.tab,recipe).map(k=>keyInput(recipe,fields,k)).join('')+
    '<label class="wide">'+(shelf.monster?'Stat block & actions':'Description')+
    '<textarea name="body" rows="9">'+e(fields.body)+'</textarea></label></div>'+
    '<button class="primary">'+(recipe?'Save recipe':'Save homebrew')+'</button></form>'
}

export function formProblem(recipe:boolean,val:(name:string)=>string){
  if(!val('title').trim())return 'Enter a name.'
  if(recipe&&(+val('days')<1||+val('progress')>+val('days')))return 'Check total days and progress.'
}

export function formRecord(shelf:Shelf,{x,recipe,copy,original,fields}:Editing,val:(name:string)=>string):Row{
  const title=val('title').trim(),body=val('body')
  const value=(k:string)=>numeric.includes(k)&&val(k)!==''?Number(val(k)):val(k)
  const data={
    ...original?.fields,...Object.fromEntries(fieldsFor(shelf.tab,recipe).map(k=>[k,value(k)])),
    ...(recipe?{item:fields.item}:shelf.tab==='Rules'?{group:val('group')}:{}),...(copy?{derivedFrom:x!.id}:{})
  }
  return original?revise(original,{title,body,fields:data}):entry(recipe?'Recipes':shelf.kind,title,body,data)
}
