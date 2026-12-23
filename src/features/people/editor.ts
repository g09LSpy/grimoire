// The NPCs chapter: the wall of everybody, the page of one person, and the page where somebody new is made up.
import type {Context} from '../../core/context.ts'
import {escape as e,revise} from '../../core/journal.ts'
import type {Asset,VaultRecord as Row} from '../../sync/vault.ts'
import {icon} from '../../ui/components.ts'
import {pictureUrl} from '../../ui/picture.ts'
import {mountChapter} from '../campaign/chapters.ts'
import {duplicate} from '../campaign/duplicate.ts'
import {dossier,links} from '../campaign/engine.ts'
import {bridge} from '../characters/tracker-bridge.ts'
import {category} from '../library/data.ts'
import {neighbour} from '../library/keys.ts'
import {draftOf,keepDraft,patiently} from '../session/note.ts'
import {plan,stageOf,tonight} from '../session/plan.ts'
import {tableLibrary} from '../tables/sources.ts'
import {addBond,faceOf,follow,keys,lock,newPerson,ownId,reroll,rerollBond,rollAll,sit,tradeOf,type Chance,type Draft,type Key} from './generate.ts'
import {cards,chunk,galleryView,isPerson,match,more,narrowed,offered,wall,type Search} from './gallery-view.ts'
import {chooseFace} from './faces.ts'
import {bondsView,faceView,labels,meetView,other,setLock,speciesOptions} from './meet-view.ts'
import {npc} from './parts.ts'
import {pageView,statsView} from './page-view.ts'
import {fillDraft,giveFace,rebase,save as record,tiesText,valuesOf} from './record.ts'

type View='people'|'meet'|'tables'
const start=():Search=>({query:'',filters:{},cards:chunk})
// For as long as the app runs, so that a visit to another chapter loses nothing. What is being made up also outlives a
// reload, for each campaign apart: see `store`.
type Kept={view:View|'',draft?:Draft,/** The new person that waits while an entry is filled in. */ aside?:Draft,/** Entries that were left half filled in, by id. */ fills:Record<string,Draft>}
const nothing=():Kept=>({view:'',fills:{}})
const memory={place:'',...nothing() as Kept,search:start(),/** Nobody was known yet, so the generator opened by itself. */ unasked:false,past:[] as Draft[],future:[] as Draft[],
  own:new Map<string,Asset>(),recent:new Map<string,string[]>(),scroll:0,/** Gets the focus after the page is drawn again. */ focus:''}
const shelf=()=>'people/'+memory.place.split('\n')[1]
const store=()=>keepDraft(shelf(),JSON.stringify({view:memory.view,draft:memory.draft,aside:memory.aside,fills:memory.fills}))
/** Another campaign has people of its own. A campaign that was only just begun keeps what is on the table. */
function enter(campaign:string){
  const place=bridge.vault()+'\n'+campaign
  if(memory.place===place)return
  if(!memory.place.startsWith(bridge.vault()+'\n'))memory.own.clear()
  const begun=!!campaign&&memory.place===bridge.vault()+'\n'&&!!memory.draft
  memory.place=place
  if(begun)return store()
  Object.assign(memory,nothing(),{draft:undefined,aside:undefined,search:start(),unasked:false,past:[],future:[],scroll:0,focus:''})
  let kept=nothing()
  try{
    const {view,draft,aside,fills}=JSON.parse(draftOf(shelf())) as Kept,whole=(d?:Draft)=>d&&d.values&&keys.every(k=>typeof d.values[k]==='string')&&Array.isArray(d.locks)&&Array.isArray(d.bonds)?d:undefined
    kept={view:['people','meet','tables'].includes(view)?view:'',draft:whole(draft),aside:whole(aside),fills:Object.fromEntries(Object.entries(fills??{}).filter(([,d])=>whole(d)))}
  }catch{/* None was kept. */}
  // A picture that was not saved ended with the window.
  for(const d of [kept.draft,kept.aside,...Object.values(kept.fills)]){
    const id=d&&ownId(d.values.face)
    if(id&&!memory.own.has(id)&&!bridge.picture(id)){d.values.face=d.base?.face??'';d.locks=d.locks.filter(k=>k!=='face'||d.values.face)}
  }
  Object.assign(memory,kept)
}
const mostSteps=60
let stop=()=>{}

export function mountPeople(root:HTMLElement,ctx:Context){
  stop()
  enter(ctx.records.find(r=>r.kind==='Campaign')?.id??'')
  let rows=ctx.records,shownId='',busy=false,typing='',/** The field that was locked a moment ago by typing in it. */ justLocked={key:'',at:0}
  const people=()=>rows.filter(isPerson),byId=(id:string)=>rows.find(r=>r.id===id)
  const $=<T extends HTMLElement=HTMLElement>(s:string)=>root.querySelector<T>(s)
  const report=(err:unknown)=>ctx.notify(err instanceof Error?err.message:String(err))
  const homebrew=()=>rows.filter(r=>r.kind==='Homebrew'&&(r.fields.brew as {type?:unknown}|undefined)?.type==='species').map(r=>r.title)
  const chance=():Chance=>({library:tableLibrary(rows).library,rows:rows.filter(r=>r.id!==memory.draft?.from),homebrew:homebrew(),recent:memory.recent})
  const own=(face:string)=>{const id=ownId(face);return id?pictureUrl(memory.own.get(id)?.blob??bridge.picture(id)):undefined}
  // A later save is compared with what was opened, so that has to move along with every small save.
  const know=(now:Row[])=>rows=ctx.records=now
  const now=async()=>know(await patiently(()=>bridge.saveRows([])))

  root.addEventListener('focusout',()=>{typing=''})

  // ---- The frame
  const tab=(id:View,label:string)=>`<button type="button" data-npc="tab" data-key="${id}"${id===memory.view?' aria-current="true"':''}>${label}</button>`
  function frame(body:string){
    root.className='people'
    root.dataset.view=shownId?'person':memory.view
    root.innerHTML=`<nav class="tabs" aria-label="Parts of NPCs">${tab('people','Everybody')}${tab('meet','Meet somebody')}${tab('tables','Tables')}
      <span class="makers"><button type="button" data-action="new" data-id="NPCs" aria-label="Write one yourself">${icon('plus')}<span>Write one yourself</span></button></span></nav><div class="people-body">${body}</div>`
  }
  function draw(){
    root.oninput=root.onchange=root.onsubmit=null
    watcher.disconnect()
    typing=''
    const was=document.activeElement as HTMLInputElement|null,held=was&&root.contains(was)?was:undefined
    const person=shownId?byId(shownId):undefined
    if(!person)shownId=''
    if(person)drawPerson(person)
    else if(memory.view==='meet')drawMeet()
    else if(memory.view==='tables'){
      frame('<p>Names and other lists to roll on. All tables, also those that make up the people here, are in Prep under Random tables. One of your own with the same name takes the place of a table that comes with the app.</p><div id="chapter"></div>')
      mountChapter($('#chapter')!,'NPCs',['Tables'],rows)
    }else drawWall()
    if(!held)return
    // The page is new, but the keyboard stays where it was.
    const again=held.dataset.npc?`[data-npc="${held.dataset.npc}"][data-key="${CSS.escape(held.dataset.key??'')}"]:not(:disabled)`:held.name?`[name="${held.name}"]`:''
    const place=again&&$(again)||$('.person-page h2')||$('.people>.tabs [aria-current]')
    place?.focus({preventScroll:true})
  }
  function go(view:View){
    if(memory.view==='people'&&!shownId)memory.scroll=window.scrollY
    memory.view=view
    store()
    if(shownId){shownId='';ctx.follow()}
    draw()
    window.scrollTo(0,view==='people'?memory.scroll:Math.min(window.scrollY,top()))
  }
  /** Where this chapter begins, below the painting. */
  const top=()=>root.getBoundingClientRect().top+window.scrollY-(document.querySelector('.bar')?.getBoundingClientRect().height??0)

  const short=(name:string)=>name.length>40?name.slice(0,38).trimEnd()+'…':name
  const at=(op:string)=>$(`[data-npc="${op}"]`)
  const isLocked=(d:Draft,key:string)=>d.locks.includes(key as Key)||!!d.bonds.find(b=>b.key===key)?.locked

  // ---- Everybody
  const watcher=new IntersectionObserver(seen=>{if(seen.some(x=>x.isIntersecting))moreCards()},{rootMargin:'900px'})
  function watch(){
    watcher.disconnect()
    const b=$('#more-people button')
    if(b)watcher.observe(b)
  }
  function moreCards(){
    const box=$('#more-people')
    if(!box?.firstChild)return
    const hits=match(people(),memory.search),from=memory.search.cards
    $('#crowd>.beasts')!.insertAdjacentHTML('beforeend',cards(hits.slice(from,from+chunk)))
    memory.search.cards=from+chunk
    box.innerHTML=more(hits.length-from-chunk)
    watch()
  }
  function drawWall(){
    memory.search.filters=offered(people(),memory.search.filters)
    frame(galleryView(people(),memory.search))
    if(!$('.people-wall'))return
    const search=()=>{
      memory.search={query:$<HTMLInputElement>('[name=q]')!.value,cards:chunk,
        filters:Object.fromEntries([...root.querySelectorAll<HTMLSelectElement>('.choices select')].map(s=>[s.name,s.value]).filter(([,v])=>v))}
      drawCrowd()
    }
    root.oninput=ev=>{if((ev.target as Element).closest('.filters'))search()}
    root.onsubmit=ev=>{
      ev.preventDefault()
      const [first]=match(people(),memory.search)
      if(first)view(first.id)
    }
    drawCrowd()
  }
  function drawCrowd(){
    const hits=match(people(),memory.search),on=Object.keys(memory.search.filters).filter(k=>k!=='sort').length
    $('#crowd')!.innerHTML=wall(hits,memory.search.cards)
    $('#count')!.textContent=hits.length===1?'1 person':hits.length+' people'
    $('#narrowed')!.hidden=!narrowed(memory.search)
    $('.filters summary span')!.textContent='Filters'+(on?' ('+on+')':'')
    watch()
  }

  // ---- One person
  let stats:{id:string,title:string}[]|undefined
  const noteKey=(id:string)=>'person-note/'+id
  function drawPerson(r:Row){
    const evening=tonight(rows),name=valuesOf(r).stats.trim().toLowerCase()
    const known=name?rows.find(x=>x.kind==='Monsters'&&x.title.toLowerCase()===name)??stats?.find(x=>x.title.toLowerCase()===name):undefined
    frame(pageView(r,{rows,stats:known,note:draftOf(noteKey(r.id)),
      evening:evening?{title:evening.title+(stageOf(evening)==='Planning'?' (being planned)':''),has:links(evening).some(l=>l.id===r.id)}:undefined}))
    root.oninput=ev=>{const box=ev.target as HTMLTextAreaElement;if(box.name==='note')keepDraft(noteKey(r.id),box.value)}
    root.onchange=ev=>{
      const box=ev.target as HTMLSelectElement,key=box.dataset.standing
      if(key)void change(r.id,x=>revise(x,{fields:{...x.fields,dossier:{...dossier(x),[key]:box.value}}}),'').catch(err=>{report(err);draw()})
    }
    root.onsubmit=ev=>{ev.preventDefault();void note(r.id).catch(report)}
    if(name&&!stats)category('monsters').then(list=>{
      stats=list.map(x=>({id:x.id,title:x.title}))
      const box=$('#person-stats'),found=stats.find(x=>x.title.toLowerCase()===name)
      if(box&&shownId===r.id&&!known&&found)box.innerHTML=statsView(name,found)
    }).catch(()=>{/* The name of the stat block stays plain text. */})
  }
  /** Changes one entry without a redraw of the app. */
  async function change(id:string,edit:(r:Row)=>Row,message:string){
    know(await patiently(()=>bridge.saveRows([{id,change:edit}])))
    if(message)ctx.notify(message)
  }
  async function note(id:string){
    const box=$<HTMLTextAreaElement>('[name=note]')!,text=box.value.trim()
    if(!text||busy)return
    busy=true
    try{
      await change(id,r=>revise(r,{notes:[{text,at:new Date().toISOString(),pinned:false},...r.notes]}),'Note kept')
      // More may have been typed while it was saved.
      const later=box.value.trim()===text?'':box.value
      keepDraft(noteKey(id),later)
      if(shownId!==id||!root.isConnected)return
      draw()
      $<HTMLTextAreaElement>('[name=note]')!.focus({preventScroll:true})
    }finally{busy=false}
  }
  function view(id:string,follows=true){
    if(!byId(id))return
    if(!shownId&&memory.view==='people')memory.scroll=window.scrollY
    shownId=id
    if(follows)ctx.follow(id)
    draw()
    window.scrollTo(0,top())
    $('.person-page h2')?.focus({preventScroll:true})
  }
  function leave(){
    const id=shownId
    shownId=''
    if(memory.view!=='people')memory.view='people'
    draw()
    window.scrollTo(0,memory.scroll)
    $(`[data-npc=view][data-key="${CSS.escape(id)}"]`)?.focus({preventScroll:true})
  }

  // ---- Somebody new
  function put(next:Draft,step=true){
    if(step)memory.unasked=false
    if(step&&memory.draft){
      memory.past=[...memory.past,memory.draft].slice(-mostSteps)
      memory.future=[]
    }
    memory.draft=next
    store()
  }
  function drawMeet(){
    for(const id of Object.keys(memory.fills))if(!byId(id))delete memory.fills[id]
    const open=memory.draft?.from
    if(open&&!byId(open)){
      Object.assign(memory,{draft:memory.aside,aside:undefined,past:[],future:[]})
      store()
      ctx.notify('The entry you were filling in is gone')
    }else if(open){
      const now=rebase(memory.draft!,byId(open)!)
      if(now!==memory.draft){
        put(now,false)
        ctx.notify('The entry changed while you were filling it in. What it says now is here too.')
      }
    }
    if(!memory.draft)put(newPerson(chance()),false)
    const d=memory.draft!,filled=d.from?byId(d.from):undefined
    frame(meetView(d,{homebrew:homebrew(),own,filling:filled?.title,ties:filled?tiesText(filled).replace(/\[\[([^\]]+)\]\]/g,'$1'):undefined,back:!!memory.past.length,forward:!!memory.future.length}))
    root.oninput=onType
    root.onchange=onPick
  }
  /** Brings what is on the page in step with the draft. Fields stay, so the cursor and a click that is under way do too. */
  function sync(before?:Draft){
    const d=memory.draft!
    if(before&&(before.bonds.length!==d.bonds.length||before.bonds.some((b,i)=>b.key!==d.bonds[i].key)))$('#bonds')!.innerHTML=bondsView(d)
    listSpecies()
    for(const box of root.querySelectorAll<HTMLInputElement|HTMLSelectElement|HTMLTextAreaElement>('[data-person]')){
      const key=box.dataset.person!,value=d.bonds.find(b=>b.key===key)?.text??d.values[key as Key]??''
      if(box instanceof HTMLSelectElement&&![...box.options].some(o=>o.value===value)){
        const option=new Option(value,value)
        box.add(option,0)
      }
      if(box.value!==value)box.value=value
    }
    for(const b of root.querySelectorAll<HTMLElement>('[data-npc=lock]')){
      const key=b.dataset.key!,on=d.locks.includes(key as Key)||!!d.bonds.find(x=>x.key===key)?.locked
      if((b.getAttribute('aria-pressed')==='true')!==on)setLock(b,on)
      // What is kept does not roll, so its die rests.
      const die=root.querySelector<HTMLButtonElement>(`.die[data-key="${CSS.escape(key)}"]`)
      if(die)die.disabled=on
    }
    if(!before||before.values.face!==d.values.face||before.values.species!==d.values.species)$('#sitter')!.innerHTML=faceView(d,own)
    const where=$<HTMLSelectElement>('[name=where]')
    if(where)where.value=d.where
    $<HTMLButtonElement>('[data-npc=undo]')!.disabled=!memory.past.length
    $<HTMLButtonElement>('[data-npc=redo]')!.disabled=!memory.future.length
  }
  /** For who listens to the page instead of looking at it. */
  const told=(text:string)=>{const box=$('#rolled');if(box)box.textContent=text}
  function apply(next:Draft){
    const before=memory.draft
    typing=''
    put(next)
    sync(before)
  }
  function step(from:Draft[],to:Draft[]){
    const next=from.pop(),before=memory.draft
    if(!next)return
    to.push(before!)
    typing=''
    // An older step may not know yet what the entry says by now.
    const entry=next.from?byId(next.from):undefined
    put(entry?rebase(next,entry):next,false)
    sync(before)
    // A button that has nothing left to do lets the keyboard go.
    if(at('undo')!.matches(':disabled')||at('redo')!.matches(':disabled')){
      const free=['undo','redo','roll-all'].map(at).find(b=>b&&!b.matches(':disabled'))
      if(!document.activeElement||document.activeElement===document.body||document.activeElement.matches(':disabled'))free?.focus({preventScroll:true})
    }
  }
  function onType(ev:Event){
    const box=ev.target as HTMLInputElement,key=box.dataset.person,d=memory.draft!
    if(!key||box instanceof HTMLSelectElement)return
    $('.keep-bar .error')!.textContent=''
    if(typing!==key&&!isLocked(d,key))justLocked={key,at:0}
    justLocked.at=justLocked.key===key?Date.now():0
    const next=lock(d,key,true),bond=next.bonds.find(b=>b.key===key)
    if(bond)bond.text=box.value
    else{
      next.values[key as Key]=box.value
      next.typed=[...new Set([...next.typed??[],key as Key])]
    }
    if(key==='calling')next.trade=tradeOf(chance().library,box.value)
    // One step back for everything typed in a field in one go.
    put(next,typing!==key)
    typing=key
    sync(d)
  }
  function onPick(ev:Event){
    const box=ev.target as HTMLSelectElement,d=memory.draft!
    if(!(box instanceof HTMLSelectElement))return
    if(box.name==='where'){
      const next={...d,where:box.value}
      // The place decides what they do there, unless that is kept.
      apply(d.locks.includes('calling')||!box.value||box.value===d.trade?next:reroll(chance(),next,'calling'))
      return
    }
    const key=box.dataset.person as Key
    if(!key)return
    if(key==='species'&&box.value===other)return ownSpecies(box)
    const next=lock(d,key,true)
    next.values[key]=box.value
    apply(follow(chance(),next,key))
  }
  /** Something that is on no list, such as a talking fox. */
  function ownSpecies(box:HTMLSelectElement){
    const input=document.createElement('input'),before=memory.draft!
    Object.assign(input,{maxLength:200,placeholder:'A talking fox',value:''})
    input.dataset.person='species'
    box.replaceWith(input)
    input.focus()
    input.onchange=()=>{const d=memory.draft!;if(d.values.species.trim())apply(follow(chance(),d,'species'))}
    input.onblur=()=>{
      if(!input.isConnected||!memory.draft)return
      if(!input.value.trim()&&!memory.draft.values.species.trim()){
        const back=lock(memory.draft,'species',before.locks.includes('species'))
        back.values.species=before.values.species
        put(back,false)
      }
      sync(memory.draft)
    }
  }
  /** Puts the list back once the field for something else is left. */
  function listSpecies(){
    const input=$<HTMLInputElement>('input[data-person=species]')
    if(!input||input===document.activeElement)return
    const box=document.createElement('select'),value=memory.draft!.values.species
    box.dataset.person='species'
    box.innerHTML=speciesOptions(homebrew(),value).map(x=>`<option value="${e(x)}">${x===other?'Something else':e(x)}</option>`).join('')
    input.replaceWith(box)
  }
  async function keep(another:boolean){
    if(busy)return
    const error=$('.keep-bar .error')!,button=another?'save-next':'save'
    error.textContent=''
    busy=true
    // Nothing can be typed until this is over, so no word ends up with the next person.
    root.inert=true
    try{
      await now()
      const d=memory.draft!,was={...memory},row=record(d,rows)
      const asset=memory.own.get(row.imageId??''),added=asset&&!bridge.picture(asset.id)?[asset]:[]
      const twin=!d.from&&people().some(r=>r.title.toLowerCase()===row.title.toLowerCase())
      // The save draws the page again, so what comes next has to be ready by then.
      Object.assign(memory,{past:[],future:[],draft:undefined})
      if(d.from){
        const {[d.from]:_,...fills}=memory.fills
        Object.assign(memory,{draft:memory.aside,aside:undefined,fills})
      }
      if(another){
        put(newPerson({...chance(),rows:[...rows,row]},d.where),false)
        memory.focus='[data-npc=save-next]'
      }else{
        Object.assign(memory,{view:'people',search:start(),focus:'.person-page h2'})
        ctx.follow(row.id)
      }
      store()
      try{await ctx.save([row],added)}catch(err){
        Object.assign(memory,{...was,focus:''})
        store()
        if(!another)ctx.follow()
        throw err
      }
      const name=short(row.title)
      ctx.notify(twin?name+' is saved. There is another '+name+' already, and links go by name.':name+' is saved')
    }catch(err){
      root.inert=false
      error.textContent=err instanceof Error?err.message:String(err)
      ;(memory.draft?.values.name.trim()?at(button):$('[data-person=name]'))?.focus()
    }
    finally{busy=false;root.inert=false}
  }
  function fill(r:Row){
    const open=memory.draft
    // What lies on the table is put aside, never thrown away.
    if(open&&!open.from)memory.aside=open
    else if(open&&open.from!==r.id)memory.fills={...memory.fills,[open.from!]:open}
    if(open?.from!==r.id){
      const kept=memory.fills[r.id],d=kept??fillDraft(r)
      memory.past=[]
      memory.future=[]
      if(!kept)d.trade=tradeOf(chance().library,d.values.calling)
      memory.draft=undefined
      put(kept??rollAll({...chance(),rows:rows.filter(x=>x.id!==r.id)},d),false)
      delete memory.fills[r.id]
    }
    go('meet')
  }
  async function portraitOf(r:Row){
    chooseFace(fillDraft(r),r.title,(face,asset)=>void (async()=>{
      if(asset){
        await now()
        memory.focus='[data-npc=faces]'
        await ctx.save([giveFace(byId(r.id)!,face)],[asset])
      }else await change(r.id,x=>giveFace(x,face),'')
      ctx.notify('The portrait of '+short(r.title)+' is changed')
      if(root.isConnected&&shownId===r.id)draw()
    })().catch(report))
  }

  // ---- Everything that is pressed
  async function act(op:string,key:string){
    const d=memory.draft
    switch(op){
      case 'tab':return go(key as View)
      case 'meet':return go('meet')
      case 'view':return view(key)
      case 'back':
        // The second half of a double click would leave the chapter.
        if(Date.now()-wentBack<600)return
        wentBack=Date.now()
        // A favourite that is being saved would send Back away.
        await now()
        if(!shownId||!root.isConnected)return
        if(ctx.entry())ctx.back();else leave()
        return
      case 'more':return moreCards()
      case 'clear':memory.search=start();draw();return $('[name=q]')?.focus({preventScroll:true})
      case 'pin':
      case 'star':{
        const flag=op==='pin'?'spotlight':'starred'
        await change(key,r=>{const {[flag]:_,...fields}=r.fields;return revise(r,{fields:r.fields[flag]?fields:{...fields,[flag]:true}})},'')
        const on=String(!!byId(key)?.fields[flag])
        if(op==='pin'){const b=$(`[data-npc=pin][data-key="${CSS.escape(key)}"]`);if(!b)return;b.textContent=on==='true'?'Pinned':'Pin';b.setAttribute('aria-pressed',on);return}
        // Only this button changes. The wall is not drawn again under the pointer.
        root.querySelectorAll(`[data-npc=star][data-key="${CSS.escape(key)}"]`).forEach(b=>b.setAttribute('aria-pressed',on))
        return
      }
      case 'copy':{
        if(busy)return
        busy=true
        const copy=duplicate(byId(key)!)
        memory.focus='.person-page h2'
        ctx.follow(copy.id)
        try{await ctx.save([copy])}catch(err){memory.focus='';ctx.follow(key);throw err}finally{busy=false}
        ctx.notify('This is the copy')
        return
      }
      case 'tonight':{
        await now()
        const evening=tonight(rows)
        if(!evening)return
        await change(evening.id,r=>plan(r,key),byId(key)!.title+' is in '+evening.title)
        return draw()
      }
      case 'fill':return fill(byId(key)!)
      case 'faces':
        if(shownId)return portraitOf(byId(shownId)!)
        return chooseFace(d!,d!.values.name,(face,asset)=>{
          if(asset)memory.own.set(asset.id,asset)
          const next=lock(memory.draft!,'face',true)
          next.values.face=face
          // Whoever is not decided yet becomes the one in the picture.
          apply(sit(chance(),next))
        })
      case 'roll-all':{
        apply(rollAll(chance(),d!))
        const v=memory.draft!.values
        return told([v.name,v.species,v.calling].join(', '))
      }
      case 'reroll':{
        const k=key as Key,next=reroll(chance(),d!,k)
        if(next.values[k]===d!.values[k])return ctx.notify(k==='face'?'No other portrait suits. Choose shows them all.':'There is nothing else to roll here.')
        apply(next)
        return told(labels[k]+': '+(k==='face'?faceOf(next.values.face)?.alt??'none':next.values[k]))
      }
      case 'reroll-bond':apply(rerollBond(chance(),d!,key));return told('Relationship: '+memory.draft!.bonds.find(b=>b.key===key)?.text)
      case 'add-bond':return apply(addBond(chance(),d!))
      case 'drop-bond':apply({...d!,bonds:d!.bonds.filter(b=>b.key!==key)});return $('[data-npc=add-bond]')?.focus()
      case 'lock':{
        // Typing locks a field by itself. Whoever types and then presses the lock means to keep it.
        const meant=justLocked.key===key&&Date.now()-justLocked.at<1500
        justLocked={key:'',at:0}
        return meant&&isLocked(d!,key)?undefined:apply(lock(d!,key,!isLocked(d!,key)))
      }
      case 'undo':return step(memory.past,memory.future)
      case 'redo':return step(memory.future,memory.past)
      case 'save':return keep(false)
      case 'save-next':return keep(true)
      case 'leave':{
        const id=d!.from!
        Object.assign(memory,{draft:memory.aside,aside:undefined,past:[],future:[],view:'people'})
        store()
        return view(id)
      }
    }
  }
  let wentBack=0
  root.onclick=ev=>{
    const b=(ev.target as Element).closest<HTMLElement>('[data-npc]')
    if(!b)return
    ev.stopPropagation()
    void act(b.dataset.npc!,b.dataset.key??'').catch(report)
  }
  const writing=(el:Element|null)=>!!el?.closest('textarea,select,input:not([type=checkbox],[type=radio])')
  function onKey(ev:KeyboardEvent){
    if(!root.isConnected){stop();return}
    const active=document.activeElement as HTMLElement|null
    if(busy||ev.defaultPrevented||ev.ctrlKey||ev.metaKey||ev.altKey||document.querySelector('dialog[open]'))return
    const search=$<HTMLInputElement>('[name=q]')
    if(active===search&&ev.key==='ArrowDown'){const first=$('#crowd .beast-open');if(first){ev.preventDefault();first.focus()}return}
    if(writing(active))return
    const letter=ev.key.toLowerCase()
    if(/^(Arrow|Home$|End$)/.test(ev.key)){
      const all=[...root.querySelectorAll<HTMLElement>('#crowd .beast-open')],at=active?all.indexOf(active):-1
      if(at<0)return
      ev.preventDefault()
      const next=all[neighbour(all.map(x=>x.getBoundingClientRect()),at,ev.key)]
      next.focus()
      next.scrollIntoView({block:'nearest'})
    }else if(ev.key==='Escape'&&shownId)void act('back','')
    else if(ev.key==='/'&&search){ev.preventDefault();search.focus();search.select()}
    else if(letter==='r'&&memory.view==='meet'&&!shownId&&!ev.repeat){ev.preventDefault();void act('roll-all','')}
    else if(letter==='f'&&!ev.repeat){
      const id=active?.closest('.person')?.querySelector<HTMLElement>('.beast-open')?.dataset.key??shownId
      if(id){ev.preventDefault();void act('star',id).catch(report)}
    }
  }
  document.addEventListener('keydown',onKey)
  stop=()=>{document.removeEventListener('keydown',onKey);watcher.disconnect();stop=()=>{}}

  ctx.onReturn(id=>{
    if(!root.isConnected)return true
    if(id&&byId(id))view(id,false)
    else if(shownId)leave()
    return true
  })
  const asked=ctx.focus==='meet',open=ctx.focus&&byId(ctx.focus)?ctx.focus:ctx.entry()
  if(asked)memory.view='meet'
  if(memory.unasked&&people().length&&memory.view==='meet')memory.view=''
  memory.unasked=false
  // The first visit shows who there is. Without anybody it goes straight to meeting somebody.
  if(!memory.view){memory.view=people().length?'people':'meet';memory.unasked=memory.view==='meet'}
  if(!asked&&open&&byId(open)&&isPerson(byId(open)!)){
    shownId=open
    if(ctx.focus)ctx.follow(open)
  }
  draw()
  if(memory.focus){$(memory.focus)?.focus({preventScroll:true});if(shownId)window.scrollTo(0,top());memory.focus=''}
}
