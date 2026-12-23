// Entry point of the Gear, Monsters and Rules tabs: swaps views and wires their events.
import type {Context} from '../../core/context.ts'
import type {VaultRecord as Row} from '../../sync/vault.ts'
import type {Item} from './data.ts'
import {openShelf} from './shelf.ts'
import {browseView,filterItems,filterKeys,pageSize,resultsView,type Filters} from './browse.ts'
import {detailView,rollable} from './detail.ts'
import {copyText,editText,textDraft,textForm,textRecord,typePicker,type TextDraft} from './form.ts'
import {copyDraft,editDraft,newDraft,recipeDraft,rescueDraft,typeOfGroup,type Draft} from './brew-draft.ts'
import {mountBrewEditor} from './brew-editor.ts'
import {structured} from './catalog.ts'
import {category} from './data.ts'
import {craftDetails,newRecipe,recipeNote} from './recipes.ts'
import {rollOnce,rollView,tableFinder} from './rolls.ts'
import type {BrewType,Field} from '../../homebrew/schema.ts'
import {inventoryView} from './inventory.ts'
import {recordChanges} from './actions.ts'

export {lookup} from './lists.ts'

export async function mount(ctx:Context){
  const {root,focus,tab}=ctx
  const shelf=await openShelf(ctx)
  const {recipes,items,find}=shelf
  const val=(name:string)=>root.querySelector<HTMLInputElement>('[name="'+name+'"]')?.value??''
  let section='',dirty=false,offset=0,query='',filters:Filters={}
  let editorOp:(op:string,key:string)=>boolean=()=>false
  function reset(){
    ctx.dirty(dirty=false)
    editorOp=()=>false
    root.oninput=root.onchange=root.onsubmit=null
  }
  function browse(){
    reset()
    root.innerHTML=browseView(shelf,{section,query,filters})
    root.oninput=()=>{offset=0;update()}
    update()
  }
  function update(){
    query=val('q')
    filters=Object.fromEntries(filterKeys.map(k=>[k,val(k)]))
    const all=section==='recipes'?recipes:items
    const hits=filterItems(all,{section,query,filters},shelf.favourites,shelf.used)
    root.querySelector('#matches')!.innerHTML=resultsView(shelf,section,hits,offset)
  }
  const change=()=>{if(!dirty)ctx.dirty(dirty=true)}
  function openText(draft:TextDraft){
    reset()
    root.innerHTML=textForm(draft)
    root.oninput=change
    root.onsubmit=ev=>{
      ev.preventDefault()
      void Promise.resolve().then(()=>save([textRecord(draft,val)])).catch(report)
    }
  }
  const official=(name:string)=>items.find(x=>!x.custom&&x.title.toLowerCase()===name.toLowerCase())
  // What a reference field offers: anything that can be made, or tables that can be rolled.
  function targets(field:Field):Item[]{
    if(field.kind==='Gear')return items
    return items.filter(x=>x.group==='tables'&&(x.custom||rollable(shelf,x)))
  }
  function openEditor(draft:Draft,note=''){
    reset()
    const recipe=draft.brew.type==='recipe'
    editorOp=mountBrewEditor(root,draft,{
      titles:id=>find(id)?.title,targets,dirty:change,notify:ctx.notify,
      guidance:recipe?recipeNote(note)+craftDetails(shelf.craftRules):'',
      clash:name=>recipe||!official(name)?undefined:
        'The SRD has an entry with this name, and characters would use that one. A different name avoids confusion.',
      save:row=>save([row])
    })
    root.querySelector<HTMLInputElement>('[name=title]')!.focus()
  }
  function create(type:string){
    if(type==='text')openText(textDraft())
    else if(type==='recipe')openEditor(recipeDraft())
    else openEditor(newDraft(type as BrewType))
  }
  function createHere(){
    if(tab!=='Rules')return create(tab==='Monsters'?'monster':'item')
    const type=typeOfGroup(section)
    if(type)return create(type)
    if(['rules','glossary'].includes(section))return openText(textDraft(section))
    reset()
    root.innerHTML=typePicker(tab)
  }
  function edit(x:Item){
    const row=shelf.row(x.id)
    if(structured(row).status==='other')openText(editText(row))
    else openEditor(editDraft(row))
  }
  function copy(x:Item){
    const draft=copyDraft(x,x.custom?shelf.row(x.id):undefined)
    if(draft)openEditor(draft)
    else openText(copyText(x))
  }
  function recipe(x:Item){
    const {fields,note}=newRecipe(x,shelf.craftRules)
    openEditor(recipeDraft(x,fields as {days?:number,cost?:number}),note)
  }
  async function roll(x:Item){
    const tables=await category('tables')
    const result=rollOnce(rollable(shelf,x)!,tableFinder(ctx.records,tables))
    root.querySelector('#rolled')!.innerHTML=rollView(x.title,id=>find(id)?.title,result)
  }
  function view(x:Item){
    reset()
    root.innerHTML=detailView(shelf,x)
    root.querySelector('button')?.focus()
  }
  function inventory(id?:string){
    reset()
    root.innerHTML=inventoryView(shelf,id)
    root.onchange=ev=>{if((ev.target as HTMLSelectElement).name==='owner')inventory(val('owner'))}
  }
  const report=(err:unknown)=>ctx.notify(err instanceof Error?err.message:String(err))
  let busy=false
  async function save(changes:Row[]){
    if(busy)return
    busy=root.inert=true
    ctx.dirty(false)
    try{await ctx.save(changes)}catch(err){ctx.dirty(dirty);throw err}
    finally{busy=root.inert=false}
  }
  const form={val,confirm:(m:string)=>confirm(m),prompt:(m:string)=>prompt(m)}
  async function act(op:string,id:string){
    if(editorOp(op,id))return
    const x=find(id)
    switch(op){
      case 'back':if(!dirty||confirm('Discard edits?'))browse();break
      case 'clear':case 'category':filters={};query='';offset=0;section=id;browse();break
      case 'prev':case 'next':offset+=op==='prev'?-pageSize:pageSize;update();break
      case 'view':view(x);break
      case 'new':createHere();break
      case 'new-type':create(id);break
      case 'edit':edit(x);break
      case 'rescue':openEditor(rescueDraft(shelf.row(id)));break
      case 'copy':copy(x);break
      case 'recipe':recipe(x);break
      case 'roll':return roll(x)
      case 'packs':inventory();break
      case 'notes':ctx.open(id);break
      default:{
        const changes=recordChanges(shelf,op,id,form)
        if(changes)return save(changes)
      }
    }
  }
  root.onclick=ev=>{
    const button=(ev.target as Element).closest<HTMLElement>('[data-lib]')
    if(button){ev.stopPropagation();void act(button.dataset.lib!,button.dataset.key??'').catch(report)}
  }
  if(focus==='new:Recipes')create('recipe')
  else if(focus.startsWith('new:'))createHere()
  else if(focus&&find(focus))view(find(focus))
  else browse()
}
