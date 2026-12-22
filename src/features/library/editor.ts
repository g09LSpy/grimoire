// Entry point of the Gear, Monsters and Rules tabs: swaps views and wires their events.
import type {Context} from '../../core/context.ts'
import type {VaultRecord as Row} from '../../sync/vault.ts'
import type {Item} from './data.ts'
import {openShelf} from './shelf.ts'
import {browseView,filterItems,filterKeys,pageSize,resultsView,type Filters} from './browse.ts'
import {detailView} from './detail.ts'
import {editing,formProblem,formRecord,formView} from './form.ts'
import {inventoryView} from './inventory.ts'
import {recordChanges} from './actions.ts'

export {lookup} from './lists.ts'

export async function mount(ctx:Context){
  const {root,focus}=ctx
  const shelf=await openShelf(ctx)
  const {recipes,items,find}=shelf
  const val=(name:string)=>root.querySelector<HTMLInputElement>('[name="'+name+'"]')?.value??''
  let section='',dirty=false,offset=0,query='',filters:Filters={}
  function reset(){
    ctx.dirty(dirty=false)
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
  function edit(x?:Item,recipe=false,copy=false){
    reset()
    const state=editing(shelf,section,x,recipe,copy)
    root.innerHTML=formView(shelf,state)
    root.oninput=()=>ctx.dirty(dirty=true)
    root.onsubmit=ev=>{
      ev.preventDefault()
      const problem=formProblem(recipe,val)
      if(problem)return ctx.notify(problem)
      void save([formRecord(shelf,state,val)]).catch(report)
    }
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
    const x=find(id)
    switch(op){
      case 'back':if(!dirty||confirm('Discard edits?'))browse();break
      case 'clear':case 'category':filters={};query='';offset=0;section=id;browse();break
      case 'prev':case 'next':offset+=op==='prev'?-pageSize:pageSize;update();break
      case 'view':view(x);break
      case 'new':edit();break
      case 'edit':edit(x,recipes.includes(x));break
      case 'copy':edit(x,false,true);break
      case 'recipe':edit(x,true);break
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
  if(focus.startsWith('new:')&&focus!=='new:Recipes')edit()
  else if(focus&&find(focus))view(find(focus))
  else browse()
}
