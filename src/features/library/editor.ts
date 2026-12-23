// Entry point of the Gear, Monsters and Rules tabs: swaps views and wires their events.
import type {Context} from '../../core/context.ts'
import type {Asset,VaultRecord as Row} from '../../sync/vault.ts'
import type {Item} from './data.ts'
import {openShelf} from './shelf.ts'
import {arrange,chunk,kindRow,moreButton,moreCards,rememberView,rememberedView,wallView,type Order,type View} from './bestiary.ts'
import {browseView,countText,filterItems,filterKeys,isNarrowed,pageSize,pictureOf,resultsView,type Search} from './browse.ts'
import {besideView,readingView,rollable,type Plan} from './detail.ts'
import {copyText,editText,textDraft,textForm,textRecord,typePicker,type TextDraft} from './form.ts'
import {copyDraft,editDraft,newDraft,recipeDraft,rescueDraft,typeOfGroup,type Draft} from './brew-draft.ts'
import {mountBrewEditor} from './brew-editor.ts'
import {structured} from './catalog.ts'
import {category} from './data.ts'
import {craftDetails,newRecipe,recipeNote} from './recipes.ts'
import {rollOnce,rollView,tableFinder} from './rolls.ts'
import type {BrewType,Field} from '../../homebrew/schema.ts'
import {chosenStack,doneMessage,recordChanges} from './actions.ts'
import {basesOf,versions,worthOf} from '../gear/worth.ts'
import {countOf,fightNow,runningFight} from './combat-link.ts'
import {estimateView} from './estimate-view.ts'
import {bindKeys} from './keys.ts'
import {price} from './ui.ts'
import {pasteDraft,pasteView} from './paste-view.ts'
import {pictureChange,readPicture} from './pictures.ts'
import {makeRollable,rollInto,tray,trayView,type Mode,type Roll} from './stat-rolls.ts'

export {lookup} from './lists.ts'

type Place=Search&Plan&{offset:number,/** Where there is a wall: gallery or folio, the order, how many cards are drawn and where the wall was scrolled to. */
  view?:View,order?:Order,cards?:number,wall?:number,/** The button of the wall that was used, so that it keeps its place and the focus. */ held?:{op?:string,key?:string,top?:number},/** The entry that is open. */ shown?:string,
  /** A save draws the chapter again. A phone then stays on the entry instead of going back to the list. */ stay?:boolean}
// Where the DM was in each library, so that a save or a visit to another chapter does not lose the place.
const places=new Map<string,Place>()
const start=():Place=>({section:'',query:'',filters:{},offset:0})
const wide=()=>matchMedia('(min-width:51.01rem)').matches

/** Which part of a library opens next, such as the recipes of Gear. */
export function openSection(tab:string,section:string){
  const place=places.get(tab)??start()
  if(place.section!==section)Object.assign(place,start(),{section})
  places.set(tab,Object.assign(place,{view:rememberedView(tab),shown:undefined,stay:false}))
}
export type Beside={/** Goes to a part of the chapter that is not in the library. */ part:(id:string)=>void}
export async function mount(ctx:Context,beside?:Beside){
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
    root.oninput=root.onsubmit=null
    if(!monster&&!gear)root.onchange=null
  }
  const shelfOf=()=>place.section==='recipes'?recipes:items
  const {monster,gear}=shelf
  /** Monsters and wares stand on a wall of cards. Recipes and rules are lists. */
  const walled=()=>monster||gear&&place.section!=='recipes'
  const arranged=()=>arrange(shelf,place,place.order)
  const matches=()=>walled()?arranged().hits:filterItems(shelfOf(),place,shelf.favourites,shelf.used)
  if(walled())place.view??=rememberedView(tab)
  const gallery=()=>walled()&&place.view==='gallery'
  /** What lies open on a wide screen before anything is chosen. */
  function firstOpen(hits:Item[]){
    const known=find(place.shown??'')
    if(known&&shelfOf().includes(known))return known
    return hits.find(x=>shelf.favourites.includes(x.id))??hits.find(x=>shelf.used.includes(x.id))??
      (monster?hits.find(x=>shelf.picture(x)||pictureOf(x)):undefined)??hits[0]
  }
  /** The wall of cards. More cards are added as the DM scrolls, so a large library opens as fast as a small one. */
  function wall(){
    reset()
    root.innerHTML=browseView(shelf,place)
    root.oninput=ev=>{
      if(!(ev.target as Element).closest('.filters'))return
      place.cards=chunk
      update()
      if((ev.target as HTMLInputElement).name!=='q')scroller().scrollTo(0,0)
    }
    root.onsubmit=ev=>{
      ev.preventDefault()
      const [first]=matches()
      if(first)view(first)
    }
    update()
    if(place.wall)scroller().scrollTo(0,place.wall)
    const {held}=place
    const same=held&&root.querySelector<HTMLElement>('#matches>.beasts [data-lib="'+held.op+'"][data-key="'+CSS.escape(held.key??'')+'"]')
    if(same){
      // A new favourite adds a shelf above the wall. The card under the pointer should not move.
      if(held.top!==undefined)scroller().scrollBy(0,same.getBoundingClientRect().top-held.top)
      same.focus({preventScroll:true})
    }
    place.held=undefined
  }
  // On a phone the page scrolls, on a wide screen the wall.
  const scroller=():Element=>wide()?root.querySelector('.gallery')??document.documentElement:document.documentElement
  const watcher=new IntersectionObserver(seen=>{if(seen.some(x=>x.isIntersecting))moreOfWall()},{rootMargin:'900px'})
  function moreOfWall(){
    const box=root.querySelector('#more-cards')
    if(!box?.firstChild)return
    const hits=matches(),from=place.cards??chunk
    root.querySelector('#matches>.beasts')!.insertAdjacentHTML('beforeend',moreCards(shelf,hits,from))
    place.cards=from+chunk
    box.innerHTML=moreButton(hits.length-from-chunk)
    watch()
  }
  function watch(){
    watcher.disconnect()
    const button=root.querySelector('#more-cards button')
    if(button)watcher.observe(button)
  }
  function browse(open?:Item){
    if(gallery()&&!open)return wall()
    if(gallery())place.view='folio'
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
    if(open)follow(open)
    if(open&&!wide())turn(true)
    const row=root.querySelector<HTMLElement>('.entry[aria-current]')
    if(!row||!wide())return
    row.scrollIntoView({block:'nearest'})
    if(open)row.focus({preventScroll:true})
  }
  /** An entry that covers its list is a step in the history of the browser, so Back closes it. */
  const covers=()=>!wide()||walled()&&rememberedView(tab)==='gallery'
  const follow=(x:Item)=>{if(covers())ctx.follow(x.id)}
  function toList(){
    if(root.querySelector('.gallery'))return
    if(walled()&&rememberedView(tab)==='gallery'){
      Object.assign(place,{view:'gallery',held:{op:'view',key:place.shown}})
      browse()
    }else if(root.querySelector('.triptych'))turn(false)
    else browse()
  }
  function update(){
    place.query=val('q')
    place.filters=Object.fromEntries(filterKeys.map(k=>[k,val(k)]).filter(([,v])=>v))
    if(walled())place.order=val('sort') as Order
    const {hits,counts}=walled()?arranged():{hits:matches(),counts:undefined},on=Object.keys(place.filters).length
    if(place.offset>=hits.length)place.offset=0
    $('#count').textContent=gallery()?hits.length+(gear?' item':' creature')+(hits.length===1?'':'s'):countText(hits.length,place.offset)
    $('#narrowed').hidden=!isNarrowed(place)
    const summary=root.querySelector('.filters summary span')
    if(summary)summary.textContent='Filters'+(on?' ('+on+')':'')
    if(gallery()){
      $('#kinds').innerHTML=kindRow(counts!,place.filters.kind,gear)
      $('#matches').innerHTML=wallView(shelf,hits,place.cards??=chunk,isNarrowed(place))
      return watch()
    }
    $('#matches').innerHTML=resultsView(shelf,place.section,hits,place.offset,place.shown)
  }
  function read(x:Item){
    const besideHtml=besideView(shelf,x)
    if(place.shown!==x.id){
      place.count=undefined
      // A critical hit belongs to the creature that rolled it.
      tray.critical=false
    }
    place.shown=x.id
    keepLog()
    $('#reading').innerHTML=readingView(shelf,x,place)+(monster?'<div class="tray" id="tray">'+trayView(tray)+'</div>':'')
    if(monster)makeRollable($('#reading .creature'))
    $('#reading').scrollTop=0
    $('.beside').innerHTML=besideHtml
    $('.triptych').classList.toggle('no-plate',!besideHtml)
  }
  // On a phone either the list or the entry is on the screen.
  function turn(toEntry:boolean){
    if(!toEntry&&!$('.triptych').hasAttribute('data-reading'))return
    if(toEntry&&!$('.triptych').hasAttribute('data-reading'))scrolled=window.scrollY
    $('.triptych').toggleAttribute('data-reading',toEntry)
    window.scrollTo(0,toEntry?0:scrolled)
    if(toEntry)$('#reading').focus({preventScroll:true})
    else root.querySelector<HTMLElement>('.entry[aria-current]')?.focus({preventScroll:true})
  }
  function view(x:Item){
    if(gallery())place.wall=scroller().scrollTop
    if(!root.querySelector('.triptych')||!shelfOf().includes(x)){
      // A recipe opens the item it makes, which is on another shelf.
      if(!shelfOf().includes(x))Object.assign(place,start(),{section:recipes.includes(x)?'recipes':''})
      return browse(x)
    }
    read(x)
    follow(x)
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
      checkHtml:monster?({brew},open)=>brew.type==='monster'?estimateView(brew,{editing:true,open}):'':undefined,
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
  function paste(){
    reset()
    root.innerHTML=pasteView()
    root.oninput=change
    root.onsubmit=ev=>{
      ev.preventDefault()
      try{
        const draft=pasteDraft(val('block'))
        openEditor(draft)
        // What was pasted is not saved yet.
        change()
      }catch(err){$('#paste-error').textContent=err instanceof Error?err.message:String(err)}
    }
    root.querySelector('textarea')!.focus()
  }
  async function fight(x:Item,count:number,prep:Row|undefined){
    const row=fightNow(x,count,prep,ctx.records)
    place.prep=undefined
    await save([row],(count>1?count+' × ':'')+x.title+(prep?' joined '+row.title:' ready to fight'))
    await ctx.fight(row.id)
  }
  async function setPicture(box:HTMLInputElement){
    const file=box.files?.[0],x=find(box.dataset.key??'')
    if(!file||!x)return
    try{
      const asset=await readPicture(file)
      // Reading a large picture takes a moment, and the DM may have started something else.
      if(!root.querySelector('.library')||busy||document.querySelector('dialog[open]'))
        throw Error('The picture of '+x.title+' was not saved, because something else was opened. Add it again.')
      await save(pictureChange(ctx.records,x,asset.id),'Your picture of '+x.title+' is saved',[asset])
    }finally{box.value=''}
  }
  function dice(roll:Roll){
    const x=find(place.shown??'')
    rollInto(tray,x?.title??'',roll)
    drawTray()
  }
  const keepLog=()=>{tray.open=root.querySelector<HTMLDetailsElement>('.tray-log')?.open??tray.open}
  function drawTray(){
    keepLog()
    const box=$('#tray'),active=document.activeElement as HTMLElement|null
    const held=active&&box.contains(active)?[active.dataset.lib,active.dataset.key]:undefined
    box.innerHTML=trayView(tray)
    if(held)box.querySelector<HTMLElement>('[data-lib="'+held[0]+'"][data-key="'+held[1]+'"]')?.focus()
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
  const report=(err:unknown)=>ctx.notify(err instanceof Error?err.message:String(err))
  let busy=false
  async function save(changes:Row[],message?:string,added:Asset[]=[]){
    if(busy)throw Error('Another change is being saved. Try again in a moment.')
    busy=root.inert=true
    ctx.dirty(false)
    const active=document.activeElement as HTMLElement|null
    if(gallery())place.wall=scroller().scrollTop
    if(monster||gear)Object.assign(place,{held:root.contains(active)?{op:active!.dataset.lib,key:active!.dataset.key,top:active!.getBoundingClientRect().top}:undefined})
    // Whatever is saved from the folio or the form leaves that creature open, on a phone as on a desk.
    place.stay=walled()?!root.querySelector('.gallery'):root.querySelector('.triptych')?.hasAttribute('data-reading')
    try{
      await ctx.save(changes,added)
      ctx.notify(message??'Saved')
    }catch(err){place.stay=false;ctx.dirty(dirty);throw err}
    finally{busy=root.inert=false}
  }
  const form={val,confirm:(m:string)=>confirm(m)}
  async function act(op:string,id:string){
    if(editorOp(op,id))return
    const x=find(id)
    switch(op){
      case 'back':
        if(root.querySelector('.triptych')){if(ctx.entry())ctx.back();else toList()}
        else if(!dirty||confirm('Discard edits?')){
          const from=find(ctx.entry()??'')
          if(from)show(from)
          else toList()
        }
        break
      case 'part':beside?.part(id);break
      case 'wares':
        ctx.follow()
        openSection(tab,'')
        browse()
        break
      case 'clear':case 'category':
        ctx.follow()
        Object.assign(place,start(),{section:id,shown:undefined,cards:chunk,wall:0})
        browse()
        break
      case 'prev':case 'next':
        place.offset+=op==='prev'?-pageSize:pageSize
        update()
        $('.index').scrollTop=0
        if(!wide())$('.index').scrollIntoView()
        ;(root.querySelector<HTMLElement>('#matches [data-lib='+op+']')??root.querySelector<HTMLElement>('.entry'))?.focus({preventScroll:true})
        break
      case 'view':view(x);break
      case 'new':createHere();break
      case 'new-type':create(id);break
      case 'edit':edit(x);break
      case 'rescue':openEditor(rescueDraft(shelf.row(id)));break
      case 'copy':copy(x);break
      case 'show-as':
        rememberView(place.view=id as View,tab)
        place.stay=false
        ctx.follow()
        browse()
        root.querySelector<HTMLElement>('[data-lib=show-as][data-key='+id+']')?.focus({preventScroll:true})
        break
      case 'kind':{
        const box=$<HTMLSelectElement>('[name=kind]')
        box.value=box.value===id?'':id
        place.cards=chunk
        update()
        root.querySelector<HTMLElement>('[data-lib=kind][data-key="'+id+'"]')?.focus()
        break
      }
      case 'more-cards':moreOfWall();break
      case 'paste':paste();break
      case 'quick-fight':return fight(x,1,runningFight(shelf.rows('Prep')))
      case 'fight':return fight(x,countOf(val('count')),val('prep')?shelf.row(val('prep')):undefined)
      case 'unpicture':return save(pictureChange(ctx.records,x),'The picture of '+x.title+' is removed')
      case 'dice':dice(JSON.parse(id));break
      case 'dice-mode':tray.mode=id as Mode;drawTray();break
      case 'dice-critical':tray.critical=!tray.critical;drawTray();break
      case 'dice-clear':tray.log=[];tray.critical=false;drawTray();break
      case 'recipe':recipe(x);break
      case 'roll':return roll(x)
      case 'quick-stash':
        // Which strength it is has to be said first.
        if(versions(x).length<2&&basesOf(x,shelf.items.filter(i=>i.id.startsWith('equipment/'))).length<2)return save(recordChanges(shelf,op,id,form)!,x.title+' is in the party stash')
        view(x)
        ctx.notify('Choose which one, and give it to the stash.')
        break
      case 'notes':ctx.open(id);break
      default:{
        const changes=recordChanges(shelf,op,id,form)
        if(op==='add')place.prep=changes![0].id
        if(changes)return save(changes,doneMessage(shelf,op,id,form,changes))
      }
    }
  }
  root.onclick=ev=>{
    const button=(ev.target as Element).closest<HTMLElement>('[data-lib]')
    if(button){ev.stopPropagation();void act(button.dataset.lib!,button.dataset.key??'').catch(report)}
  }
  if(monster||gear){
    root.onchange=ev=>{
      const box=ev.target as HTMLInputElement
      // Another strength, or another weapon to make it from, has another price.
      if(gear&&['as','base'].includes(box.name)&&box.closest('.deed-box')){
        const x=find(place.shown??''),s=chosenStack(shelf,x,val)
        $<HTMLInputElement>('[name=amount]').value=price(s.worth??worthOf(x,s.as))
      }
      if(box.closest('.combat')&&(box.name==='count'||box.name==='prep'))place[box.name]=box.value
      if(box.name==='picture')void setPicture(box).catch(report)
    }
    bindKeys(root,{open:id=>view(find(id)),star:id=>{if(shelf.campaign&&items.includes(find(id)))void act('star',id).catch(report)},shown:()=>place.shown,wide,
      close:()=>{if(ctx.entry())ctx.back()}})
  }
  // An entry opened from elsewhere is always in the list beside it.
  function show(x:Item){
    if(!matches().includes(x))Object.assign(place,start(),{section:recipes.includes(x)?'recipes':''})
    browse(x)
  }
  ctx.onReturn(id=>{
    if(!root.isConnected)return true
    if(dirty){ctx.notify('Save or discard changes first.');return false}
    const x=id?find(id):undefined
    if(x)show(x)
    else toList()
    return true
  })
  if(focus==='new:Recipes')create('recipe')
  else if(focus.startsWith('new:'))createHere()
  else if(focus.startsWith('edit:')&&find(focus.slice(5)))edit(find(focus.slice(5)))
  else if(focus&&find(focus))show(find(focus))
  else{
    const back=place.stay?find(place.shown??''):find(ctx.entry()??''),{held}=place
    place.stay=false
    if(walled()&&!back)place.view=rememberedView(tab)
    browse(back)
    // A save draws the chapter again. The button that was used keeps the focus.
    if(back&&held){
      const same=held.op?'[data-lib="'+held.op+'"][data-key="'+CSS.escape(held.key??'')+'"]':'[name=picture]'
      root.querySelector<HTMLElement>(same)?.focus({preventScroll:true})
    }
    place.held=undefined
  }
}
