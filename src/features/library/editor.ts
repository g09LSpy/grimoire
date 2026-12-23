// Entry point of the Gear, Monsters and Rules tabs: swaps views and wires their events.
import type {Context} from '../../core/context.ts'
import type {VaultRecord as Row} from '../../sync/vault.ts'
import type {Item} from './data.ts'
import {openShelf} from './shelf.ts'
import {browseView,countText,filterItems,filterKeys,isNarrowed,pageSize,pictureOf,resultsView,type Search} from './browse.ts'
import {besideView,readingView,rollable,sceneryView} from './detail.ts'
import {copyText,editText,textDraft,textForm,textRecord,typePicker,type TextDraft} from './form.ts'
import {copyDraft,editDraft,newDraft,recipeDraft,rescueDraft,typeOfGroup,type Draft} from './brew-draft.ts'
import {mountBrewEditor} from './brew-editor.ts'
import {structured} from './catalog.ts'
import {category} from './data.ts'
import {craftDetails,newRecipe,recipeNote} from './recipes.ts'
import {rollOnce,rollView,tableFinder} from './rolls.ts'
import type {BrewType,Field} from '../../homebrew/schema.ts'
import {inventoryView} from './inventory.ts'
import {doneMessage,recordChanges} from './actions.ts'

export {lookup} from './lists.ts'

type Place=Search&{offset:number,/** The entry that is open. */ shown?:string,
  /** A save draws the chapter again. A phone then stays on the entry instead of going back to the list. */ stay?:boolean}
// Where the DM was in each library, so that a save or a visit to another chapter does not lose the place.
const places=new Map<string,Place>()
const start=():Place=>({section:'',query:'',filters:{},offset:0})
const wide=()=>matchMedia('(min-width:51.01rem)').matches

export async function mount(ctx:Context){
  const {root,focus,tab}=ctx
  const shelf=await openShelf(ctx)
  const {recipes,items,find}=shelf
  const val=(name:string)=>root.querySelector<HTMLInputElement>('[name="'+name+'"]')?.value??''
  const $=<T extends HTMLElement=HTMLElement>(s:string)=>root.querySelector<T>(s)!
  let place=places.get(tab)??start(),dirty=false,scrolled=0
  places.set(tab,place)
  if(place.section==='recipes'&&!recipes.length)Object.assign(place,start())
  let editorOp:(op:string,key:string)=>boolean=()=>false
  function reset(){
    ctx.dirty(dirty=false)
    editorOp=()=>false
    root.oninput=root.onchange=root.onsubmit=null
  }
  const shelfOf=()=>place.section==='recipes'?recipes:items
  const matches=()=>filterItems(shelfOf(),place,shelf.favourites,shelf.used)
  /** What lies open on a wide screen before anything is chosen. */
  function firstOpen(hits:Item[]){
    const known=find(place.shown??'')
    if(known&&shelfOf().includes(known))return known
    return hits.find(x=>shelf.favourites.includes(x.id))??hits.find(x=>shelf.used.includes(x.id))??
      (shelf.monster?hits.find(x=>shelf.picture(x)||pictureOf(x)):undefined)??hits[0]
  }
  function browse(open?:Item){
    reset()
    root.innerHTML=browseView(shelf,place)
    root.oninput=ev=>{
      if(!(ev.target as Element).closest('.filters'))return
      place.offset=0
      update()
    }
    root.onsubmit=ev=>{
      ev.preventDefault()
      const [first]=matches()
      if(first)view(first)
    }
    const hits=matches(),shown=open??(wide()?firstOpen(hits):undefined)
    if(open){
      const at=hits.indexOf(open)
      if(at>=0)place.offset=Math.floor(at/pageSize)*pageSize
    }
    if(shown)read(shown)
    update()
    if(open&&!wide())turn(true)
    const row=root.querySelector('.entry[aria-current]')
    if(row&&wide())row.scrollIntoView({block:'nearest'})
  }
  function update(){
    place.query=val('q')
    place.filters=Object.fromEntries(filterKeys.map(k=>[k,val(k)]).filter(([,v])=>v))
    const hits=matches(),on=Object.keys(place.filters).length
    if(place.offset>=hits.length)place.offset=0
    $('#count').textContent=countText(hits.length,place.offset)
    $('#narrowed').hidden=!isNarrowed(place)
    const summary=root.querySelector('.filters summary span')
    if(summary)summary.textContent='Filters'+(on?' ('+on+')':'')
    $('#matches').innerHTML=resultsView(shelf,place.section,hits,place.offset,place.shown)
  }
  function read(x:Item){
    const own=besideView(shelf,x),beside=own||sceneryView(shelf)
    place.shown=x.id
    $('#reading').innerHTML=readingView(shelf,x)
    $('#reading').scrollTop=0
    $('.beside').innerHTML=beside
    $('.triptych').classList.toggle('no-plate',!beside)
    $('.triptych').classList.toggle('scenery',!own)
  }
  // On a phone either the list or the entry is on the screen.
  function turn(toEntry:boolean){
    if(toEntry&&!$('.triptych').hasAttribute('data-reading'))scrolled=window.scrollY
    $('.triptych').toggleAttribute('data-reading',toEntry)
    window.scrollTo(0,toEntry?0:scrolled)
    if(toEntry)$('#reading').focus({preventScroll:true})
    else root.querySelector<HTMLElement>('.entry[aria-current]')?.focus({preventScroll:true})
  }
  function view(x:Item){
    if(!root.querySelector('.triptych')||!shelfOf().includes(x)){
      // A recipe opens the item it makes, which is on another shelf.
      if(!shelfOf().includes(x))Object.assign(place,start(),{section:recipes.includes(x)?'recipes':''})
      return browse(x)
    }
    read(x)
    for(const row of root.querySelectorAll<HTMLElement>('.entry')){
      if(row.dataset.key===x.id)row.setAttribute('aria-current','true')
      else row.removeAttribute('aria-current')
    }
    if(!wide())turn(true)
  }
  const change=()=>{if(!dirty)ctx.dirty(dirty=true)}
  function openText(draft:TextDraft){
    reset()
    root.innerHTML=textForm(draft)
    root.oninput=change
    root.onsubmit=ev=>{
      ev.preventDefault()
      void Promise.resolve().then(()=>{
        const row=textRecord(draft,val)
        place.shown=row.id
        return save([row],row.title+' saved')
      }).catch(report)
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
      save:row=>{place.shown=row.id;return save([row],row.title+' saved')}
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
    const {section}=place,type=typeOfGroup(section)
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
  function inventory(id?:string){
    reset()
    root.innerHTML=inventoryView(shelf,id)
    root.onchange=ev=>{if((ev.target as HTMLSelectElement).name==='owner')inventory(val('owner'))}
  }
  const report=(err:unknown)=>ctx.notify(err instanceof Error?err.message:String(err))
  let busy=false
  async function save(changes:Row[],message?:string){
    if(busy)return
    busy=root.inert=true
    ctx.dirty(false)
    place.stay=root.querySelector('.triptych')?.hasAttribute('data-reading')
    try{
      await ctx.save(changes)
      ctx.notify(message??'Saved')
    }catch(err){place.stay=false;ctx.dirty(dirty);throw err}
    finally{busy=root.inert=false}
  }
  const form={val,confirm:(m:string)=>confirm(m),prompt:(m:string)=>prompt(m)}
  async function act(op:string,id:string){
    if(editorOp(op,id))return
    const x=find(id)
    switch(op){
      case 'back':
        if(root.querySelector('.triptych'))turn(false)
        else if(!dirty||confirm('Discard edits?'))browse()
        break
      case 'clear':case 'category':
        Object.assign(place,start(),{section:id,shown:undefined})
        browse()
        break
      case 'prev':case 'next':
        place.offset+=op==='prev'?-pageSize:pageSize
        update()
        $('.index').scrollTop=0
        if(!wide())$('.index').scrollIntoView()
        break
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
        if(changes)return save(changes,doneMessage(shelf,op,id,form,changes))
      }
    }
  }
  root.onclick=ev=>{
    const button=(ev.target as Element).closest<HTMLElement>('[data-lib]')
    if(button){ev.stopPropagation();void act(button.dataset.lib!,button.dataset.key??'').catch(report)}
  }
  // An entry opened from elsewhere is always in the list beside it.
  function show(x:Item){
    if(!matches().includes(x))Object.assign(place,start(),{section:recipes.includes(x)?'recipes':''})
    browse(x)
  }
  if(focus==='new:Recipes')create('recipe')
  else if(focus.startsWith('new:'))createHere()
  else if(focus.startsWith('edit:')&&find(focus.slice(5)))edit(find(focus.slice(5)))
  else if(focus&&find(focus))show(find(focus))
  else{
    const back=place.stay?find(place.shown??''):undefined
    place.stay=false
    browse(back)
  }
}
