// The Gear chapter: wares and recipes in the library, and beside them the shops, treasure and the party's stash.
import type {Context} from '../../core/context.ts'
import {entry,escape as e} from '../../core/journal.ts'
import type {VaultRecord as Row} from '../../sync/vault.ts'
import {icon} from '../../ui/components.ts'
import {pictureUrl} from '../../ui/picture.ts'
import {links} from '../campaign/engine.ts'
import {bridge} from '../characters/tracker-bridge.ts'
import {category} from '../library/data.ts'
import {mount as mountLibrary,openSection} from '../library/editor.ts'
import {copper,price} from '../library/ui.ts'
import {blankDraft,rollAll,type Chance as People,type Draft as Person} from '../people/generate.ts'
import {save as personRow} from '../people/record.ts'
import {draftOf,keepDraft,patiently} from '../session/note.ts'
import {cutLine,eventsOf,inPlay,jot,oneLine,plan,stageOf,tonight} from '../session/plan.ts'
import {tableLibrary} from '../tables/sources.ts'
import {askDeal,chooseItem,peek} from './deal.ts'
import {holdingOf,stackAt,type Stack} from './holding.ts'
import {act as button,openStore,ownerName,type Store} from './parts.ts'
import {partsNav,type Part} from './nav.ts'
import type {Chance,Source} from './pool.ts'
import {asked,isShop,keeperOf,mostRate,leastRate,newGood,newName,newOddity,newShop,newStock,newTill,offered,setKeeper,setShop,shopOf,sameGood,stocked,type Good,type Town} from './shop.ts'
import {newShopView,shopView,streetView,type Keeper,type Shelf,type ShopDraft} from './shop-view.ts'
import {readKey,stashView} from './stash-view.ts'
import {buy,coinsTo,handOut,handOver,putIn,sell,setHoard,setPurse,setStack,splitCoins,takeBack,takeOut,together,undoOf,type Change,type Undo} from './trades.ts'
import {hoardOf,hoardText,oneMore,ordered,rerollLine,rollTreasure,type Line,type LineKind,type Size} from './treasure.ts'
import {askOf,fightsOf,treasureView,type TreasureDraft} from './treasure-view.ts'
import {places,type Place,type ShopKind} from './words.ts'

type ShopMaker=ShopDraft&{keeper:{mode:'new',person:Person}|{mode:'known',id:string}|{mode:'none'}}
type Drafts={shop?:ShopMaker,treasure?:TreasureDraft}
const newMemory=()=>({part:'wares' as Part,making:false,shop:undefined as ShopMaker|undefined,treasure:undefined as TreasureDraft|undefined,buyer:'',
  past:{shop:[] as ShopMaker[],treasure:[] as TreasureDraft[]},recent:[] as string[],people:new Map<string,string[]>(),open:new Set<string>(),allGifts:false,undo:undefined as Undo&{treasure?:TreasureDraft,noted?:{id:string,text:string}}|undefined,/** What the last deal said, for as long as it can be taken back. */ said:''})
// For as long as the app runs. What is being made up also outlives a reload.
let memory=newMemory(),home=''
const shelf=()=>'gear/'+home.split('\n')[1]
const keep=()=>keepDraft(shelf(),JSON.stringify({shop:memory.shop,treasure:memory.treasure} satisfies Drafts))
function enter(campaign:string){
  const place=bridge.vault()+'\n'+campaign
  if(home===place)return
  home=place
  const {part}=memory
  memory={...newMemory(),part}
  try{
    const kept=JSON.parse(draftOf(shelf())) as Drafts
    if(Array.isArray(kept.treasure?.lines))memory.treasure=kept.treasure
    if(Array.isArray(kept.shop?.stock)&&kept.shop.keeper)memory.shop=kept.shop
  }catch{/* None was kept. */}
}
const callings:Record<ShopKind,[trade:string,calling:string]>={general:['market','Shopkeeper'],smithy:['craft','Smith'],alchemist:['scholar','Alchemist'],arcane:['scholar','Dealer in magic'],
  temple:['temple','Keeper of the temple stall'],tailor:['craft','Tailor'],jeweller:['craft','Jeweller'],stable:['farm','Stable keeper'],market:['market','Market trader'],fence:['underworld','Dealer in found things']}

export async function mountGear(ctx:Context){
  const {root}=ctx
  enter(ctx.records.find(r=>r.kind==='Campaign')?.id??'')
  const [equipment,magic]=await Promise.all(['equipment','magic-items'].map(category)),official=[...equipment,...magic]
  if(!root.isConnected)return
  let store:Store,busy=false,shownId=''
  const image=(id?:string)=>pictureUrl(ctx.assets.find(a=>a.id===id)?.blob??bridge.picture(id))
  const know=(rows:Row[])=>{ctx.records=rows;store=openStore(rows,official,equipment,image)}
  know(ctx.records)
  const $=<T extends HTMLElement=HTMLElement>(s:string)=>root.querySelector<T>(s)
  const report=(err:unknown)=>ctx.notify(err instanceof Error?err.message:String(err))
  const item=(id:string)=>store.item(id)
  const chance=(source:Source)=>store.chance(source,memory.recent)
  const people=():People=>({library:tableLibrary(store.rows).library,rows:store.rows,recent:memory.people,homebrew:store.rows.filter(r=>r.kind==='Homebrew'&&(r.fields.brew as {type?:unknown}|undefined)?.type==='species').map(r=>r.title)})
  const evening=()=>tonight(store.rows)

  // ---- Saving
  /** Saves a deal, draws the page and offers to take it back. */
  async function deal(text:string,changes:Change[],added:Row[]=[],undoable=true){
    if(busy)throw Error('Another change is being saved. Try again in a moment.')
    busy=true
    // An inert page lets go of the keyboard.
    const at=document.activeElement
    root.inert=true
    try{
      const before=store.rows,list=together(changes)
      const now=await patiently(()=>bridge.saveRows(list,added))
      know(now)
      memory.undo=undoable&&list.length?undoOf(text,list.map(c=>c.id),before,now):undefined
      if(!root.isConnected)return
      root.inert=false
      draw(at)
      say(text)
    }finally{busy=false;root.inert=false}
  }
  function say(text:string){
    memory.said=text
    if(told())ctx.notify('')
    else ctx.notify(text)
  }
  /** Writes the last deal at the bottom of the page. */
  function told(){
    const box=$('.last-deal'),text=memory.said
    if(!box)return false
    box.innerHTML=`<span>${e(text)}</span>${memory.undo?button('undo','Undo'):''}${button('hush',icon('close'),'','square','Close this message')}`
    box.hidden=false
    return true
  }
  /** What an opened treasure had that is not saved, one step back. */
  function setAside(){
    // Opening and editing put the fields of a line in another order.
    const plain=(lines:Line[])=>JSON.stringify(lines.map(l=>Object.entries(l).filter(([,v])=>v!==undefined&&v!==false).sort(([a],[b])=>a<b?-1:1))),same=(a:Line[],b:Line[])=>plain(a)===plain(b)
    const t=memory.treasure,row=t?.from?store.row(t.from):undefined,saved=row&&hoardOf(row)
    if(!t?.from||!saved||same(saved.lines,t.lines)&&saved.place===t.place)return
    past('treasure')
    ctx.notify('The changes to '+t.title+' were not saved. One step back brings them.')
  }

  // ---- The frame
  function show(part:Part,focus=true){
    memory.part=part
    shownId=''
    ctx.follow()
    if(part==='wares'||part==='recipes'){
      openSection('Gear',part==='recipes'?'recipes':'')
      return library(focus)
    }
    returns()
    draw()
    if(focus)$('.gear-nav [aria-current]')?.focus({preventScroll:true})
  }
  async function library(focus=false){
    root.className=''
    delete root.dataset.view
    await mountLibrary(ctx,{part:to=>show(to as Part),stash:store.campaign})
    ctx.focus=''
    // Somebody may have gone to another part before the wares were there.
    if(!['wares','recipes'].includes(memory.part))return show(memory.part)
    if(focus)root.querySelector<HTMLElement>('.shelves [aria-current]')?.focus({preventScroll:true})
  }
  function draw(from:Element|null=document.activeElement){
    root.oninput=onInput
    root.onchange=onChange
    root.onsubmit=ev=>ev.preventDefault()
    root.onclick=onClick
    const was=from as HTMLInputElement|null,held=was&&root.contains(was)?was:undefined
    for(const d of root.querySelectorAll<HTMLDetailsElement>('.carrier'))if(d.open)memory.open.add(d.dataset.owner!);else memory.open.delete(d.dataset.owner!)
    const {part}=memory,shop=shownId?store.row(shownId):undefined,evening_=evening(),x=evening_&&{title:evening_.title+(stageOf(evening_)==='Planning'?' (being planned)':'')}
    if(shownId&&(!shop||part==='shops'&&!isShop(shop)))shownId=''
    if(memory.treasure?.from&&!hoardOf(store.row(memory.treasure.from)??{kind:'',fields:{}}))delete memory.treasure.from
    const why=root.querySelector<HTMLDetailsElement>('.why')?.open
    const body=part==='stash'?stashView(store,memory.open,memory.allGifts):part==='treasure'?treasureView(store,memory.treasure??=firstTreasure(),{back:memory.past.treasure.length>0,evening:x?.title}):
      shownId?shopView(store,shop!,memory.buyer,x&&{...x,has:links(evening_!).some(l=>l.id===shownId)}):memory.making?newShopView(store,memory.shop??=firstShop(),keeperShown(),memory.past.shop.length>0):streetView(store)
    root.className='gear'
    root.dataset.view=part==='shops'?(shownId?'shop':memory.making?'new-shop':'street'):part
    root.innerHTML=partsNav(part)+`<div class="gear-body">${body}</div><p class="last-deal" role="status" hidden></p>`
    if(memory.undo&&memory.said)told()
    if(why)root.querySelector<HTMLDetailsElement>('.why')!.open=true
    if(!held)return
    // The page is new, but the keyboard stays where it was.
    const {gear,key}=held.dataset,same=gear?`[data-gear="${gear}"][data-key="${CSS.escape(key??'')}"]:not(:disabled)`:held.name?`[name="${held.name}"]`:''
    const line=held.closest<HTMLElement>('[data-line]')?.dataset.line
    const to=same&&$(same)||line&&$(`[data-line="${CSS.escape(line)}"] button:not(:disabled)`)||$('.gear-nav [aria-current]')
    to?.focus({preventScroll:true})
  }
  const top=()=>root.getBoundingClientRect().top+window.scrollY-(document.querySelector('.bar')?.getBoundingClientRect().height??0)
  const toTop=()=>window.scrollTo(0,Math.min(window.scrollY,top()))

  // ---- What is being made up
  /** Remembers what is on the table, for one step back. */
  function past(what:'shop'|'treasure'){
    const now=structuredClone(memory[what])
    if(now)memory.past={...memory.past,[what]:[...memory.past[what],now].slice(-40)}
  }
  /** Takes the steps of one treasure away. Others that were set aside stay. */
  function forget(draft?:string){memory.past={...memory.past,treasure:memory.past.treasure.filter(p=>p.draft!==draft)}}
  function step(change:()=>void){
    past(memory.part==='treasure'?'treasure':'shop')
    change()
    keep()
    draw()
  }
  const locked=(d:ShopMaker,k:string)=>d.locks.includes(k)
  function newKeeper(kind:ShopKind):Person{
    const [where,calling]=callings[kind],d=blankDraft(where)
    d.values.calling=calling
    d.trade=where
    d.locks=['calling']
    return rollAll(people(),d,1)
  }
  const shelved=(g:Good):Shelf=>({...g,key:crypto.randomUUID()})
  /** New goods between those that are kept. */
  const filled=(c:Chance,d:ShopMaker)=>newStock(c,d,d.stock.filter(g=>g.locked)).map(g=>'key' in g?g as Shelf:shelved(g))
  function rolledShop(d:ShopMaker):ShopMaker{
    const c=chance(d.source)
    return {...d,title:locked(d,'title')?d.title:newName(c,d.kind,d.title),oddity:locked(d,'oddity')?d.oddity:newOddity(c,d.oddity),till:newTill(c,d.town),stock:filled(c,d),
      keeper:d.keeper.mode==='new'?{mode:'new',person:newKeeper(d.kind)}:d.keeper}
  }
  const firstShop=()=>rolledShop({title:'',oddity:'',kind:'general',town:'town',source:'mixed',locks:[],stock:[],till:0,keeper:{mode:'new',person:blankDraft()}})
  function keeperShown():Keeper{
    const k=memory.shop!.keeper
    if(k.mode!=='new')return k
    const v=k.person.values
    return {mode:'new',name:v.name,line:[[v.species,v.age.toLowerCase()].filter(Boolean).join(', '),v.look,v.voice].filter(Boolean).join('. ').replaceAll('..','.')}
  }
  const firstTreasure=():TreasureDraft=>({draft:crypto.randomUUID(),title:'',place:'',size:'chest',fight:'',level:1,heads:4,own:false,generosity:100,source:'mixed',lines:[]})
  const treasure=()=>memory.treasure!
  const lineOf=(key:string)=>treasure().lines.find(l=>l.key===key)!

  function onInput(ev:Event){
    const box=ev.target as HTMLInputElement,d=memory.shop
    if(memory.part!=='shops'||!d||!['title','oddity'].includes(box.name))return
    if(box.name==='title')d.title=box.value
    else d.oddity=box.value
    // What the DM writes is kept. The page is not drawn again under the cursor.
    if(!locked(d,box.name)){
      d.locks.push(box.name)
      const lock=$(`[data-gear=lock][data-key=${box.name}]`)
      if(lock){lock.setAttribute('aria-pressed','true');lock.innerHTML=icon('lock')}
      const die=$<HTMLButtonElement>(`[data-gear=roll-${box.name==='title'?'name':'oddity'}]`)
      if(die)die.disabled=true
    }
    keep()
  }
  function onChange(ev:Event){
    const box=ev.target as HTMLSelectElement,{name,value}=box
    if(name==='buyer'){memory.buyer=value;return draw()}
    if(memory.part==='shops'&&memory.making&&memory.shop){
      const d=memory.shop
      if(name==='kind')return step(()=>{memory.shop=rolledShop({...d,kind:value as ShopKind,stock:d.stock.filter(g=>g.locked)})})
      if(name==='town')return step(()=>{
        const c=chance(d.source),next={...d,town:value as Town}
        memory.shop={...next,till:newTill(c,next.town),stock:filled(c,next)}
      })
      if(name==='source')return step(()=>{memory.shop={...d,source:value as Source,stock:filled(chance(value as Source),d)}})
      if(name==='keeper')return step(()=>{d.keeper=value==='new'?{mode:'new',person:newKeeper(d.kind)}:value?{mode:'known',id:value}:{mode:'none'}})
    }
    if(memory.part==='treasure'){
      const d=treasure()
      const whole=(most:number)=>Math.min(most,Math.max(1,Math.round(Number(value))||1))
      const next:Partial<TreasureDraft>|undefined=name==='place'?{place:value as Place}:name==='size'?{size:value as Size,...value==='fight'&&!d.fight?{fight:fightsOf(store.rows)[0]?.id??''}:{}}:name==='fight'?{fight:value}:
        name==='who'?{own:value==='own'}:name==='heads'?{heads:whole(12)}:name==='level'?{level:whole(20)}:name==='generosity'?{generosity:Number(value)}:name==='source'?{source:value as Source}:undefined
      // The list stays until the DM rolls. Only the reasoning above it changes.
      if(next){Object.assign(d,next);keep();draw()}
    }
  }

  // ---- Everything that is pressed
  const campaign=()=>{if(!store.campaign)throw Error('Start a campaign first. The stash belongs to one.');return store.campaign}
  const owners=(but='')=>[...store.campaign?[store.campaign]:[],...store.heroes].filter(r=>r.id!==but).map((r):[string,string]=>[r.id,ownerName(r)])
  const some=(n:number,name:string)=>(n>1?n+' × ':'')+name
  const shopRow=()=>store.row(shownId)!
  const goodAt=(key:string)=>{const g=shopOf(shopRow())!.stock[Number(key)];if(!g)throw Error('This is no longer on the shelf.');return g}
  const held=(key:string)=>{
    const {owner,at}=readKey(key),row=store.row(owner),s=row&&stackAt(holdingOf(row).pack,at)
    if(!row||!s)throw Error('This is no longer there.')
    return {row,at,s}
  }
  const stockWith=(g:Good):Change=>({id:shownId,change:r=>setShop(r,{stock:stocked(shopOf(r)!.stock,{...g,kept:true})})})
  const priced=(s:Stack):Good=>{const each=store.value(s);return {...s,...each===undefined?{}:{price:each}}}
  /** What was handed out is noted for the recap, but only while an evening is being played. */
  const noted=(text:string):Change[]=>{const now=evening();return now&&inPlay(now)?[{id:now.id,change:r=>jot(r,text)}]:[]}

  function openShop(id:string,follows=true){
    memory.part='shops'
    memory.making=false
    shownId=id
    if(follows)ctx.follow(id)
    draw()
    window.scrollTo(0,top())
    $('.shop h2')?.focus({preventScroll:true})
  }
  function openHoard(id:string,follows=true){
    const r=store.row(id),h=r&&hoardOf(r)
    if(!r||!h)return
    memory.part='treasure'
    if(memory.treasure?.from)setAside()
    else if(memory.treasure?.lines.length)past('treasure')
    memory.treasure={...memory.treasure??firstTreasure(),draft:id,title:r.title,place:h.place,lines:structuredClone(h.lines),from:id}
    if(follows)ctx.follow(id)
    keep()
    draw()
    toTop()
    $('.treasure h2')?.focus({preventScroll:true})
  }
  function leave(){
    const id=shownId
    if(memory.part==='treasure'&&memory.treasure?.from){setAside();memory.treasure=firstTreasure();keep()}
    shownId=''
    draw()
    if(id)$(`[data-gear=shop][data-key="${CSS.escape(id)}"]`)?.focus()
  }
  function give(key:string){
    const {row,at,s}=held(key),to=owners(row.id)
    askDeal({title:'Give '+store.name(s),button:'Give',who:{label:'To whom',list:to,now:row.kind==='Campaign'?to[0]?.[0]:store.campaign?.id},most:s.qty,qty:s.qty>1&&row.kind!=='Campaign'?1:Math.min(1,s.qty),done:async d=>{
      if(!d.qty)throw Error('Enter how many, as a whole number.')
      const target=store.row(d.who!)!,text=some(d.qty,store.name(s))+(target.kind==='Campaign'?' put in the stash':' given to '+target.title)
      await deal(text,handOver(row,target,at,d.qty,item(s.id)))
    }})
  }
  function sellAway(key:string,shop?:Row){
    const {row,at,s}=held(key),full=offered(s,item(s.id)),till=shop&&shopOf(shop)!.till,each=full===undefined?undefined:till===undefined?full:Math.min(full,till)
    const x=item(s.id)
    askDeal({title:'Sell '+store.name(s),button:'Sell',most:s.qty,qty:1,each:each??'unknown',
      hint:each===undefined?'Nobody has said what this is worth. Name a price.':full!==each?'The shop cannot pay all of what it is worth.':x?'This is half of what it is worth, as the rules have it.':'Gems and art objects fetch their full value.',
      tell:d=>d.qty?ownerName(row)+' gets '+price(d.each*d.qty)+'.':'',done:async d=>{
        if(!d.qty)throw Error('Enter how many, as a whole number.')
        await deal(`${some(d.qty,store.name(s))} sold for ${price(d.each*d.qty)}`,shop?sell(shop,row,at,d.qty,d.each,x):[takeOut(row.id,at,d.qty,d.each*d.qty)])
      }})
  }
  function coins(row:Row){
    const {purse}=holdingOf(row),name=row.kind==='Campaign'?'the party':row.title
    askDeal({title:'Coins of '+name,button:'Do it',who:{label:'What happens',list:[['add','They get'],['spend','They spend'],['set','It is exactly'],...store.campaign&&row!==store.campaign?[['from','Taken from the stash'],['to','Put in the stash']] as [string,string][]:[]],now:'add'},sum:'How much',
      hint:'In the purse now: '+price(purse)+'.',done:async d=>{
        const n=d.each,stash=store.campaign
        if(d.who==='set')return deal(`${ownerName(row)} now has ${price(n)}`,[setPurse(row.id,n)])
        if(!n)throw Error('Enter an amount such as 12 gp 3 sp.')
        const changes=d.who==='spend'?[coinsTo(row.id,-n)]:d.who==='from'?[coinsTo(stash!.id,-n),coinsTo(row.id,n)]:d.who==='to'?[coinsTo(row.id,-n),coinsTo(stash!.id,n)]:[coinsTo(row.id,n)]
        await deal(ownerName(row)+({add:' gets ',spend:' spends ',from:' takes ',to:' puts in the stash: '} as Record<string,string>)[d.who!]+price(n),changes)
      }})
  }
  /** Hands out lines of the treasure on the table, and takes them off it. */
  async function distribute(lines:Line[],to:Row,text:string,rest:Line[]){
    const d=treasure(),from=d.from,done=!rest.length,before=structuredClone(d)
    const changes=handOut(lines,to,campaign(),item)
    // Lines of a kept treasure stay on record there when everything goes at once.
    if(from)changes.push({id:from,change:r=>setHoard(r,done?{given:new Date().toISOString()}:{lines:rest},store.value)})
    const names=lines.map(l=>l.kind==='coins'?price(l.worth):some(l.qty,store.name(l)))
    const words=(to.kind==='Campaign'?'The party found ':to.title+' got ')+names.join(', '),log=noted(words)
    changes.push(...log)
    memory.treasure=done?{...d,draft:crypto.randomUUID(),lines:[],from:undefined,title:''}:{...d,lines:rest}
    if(done&&from)ctx.follow()
    try{await deal(text,changes)}catch(err){memory.treasure=before;if(from)ctx.follow(from);throw err}
    // One step back would bring back what is given away. Undo takes the whole deal back.
    forget(d.draft)
    draw()
    if(memory.undo)Object.assign(memory.undo,{treasure:before},log.length?{noted:{id:log[0].id,text:oneLine(words)}}:{})
    keep()
  }
  async function saveShop(){
    const d=memory.shop!,error=$('.keep-bar .error')!
    error.textContent=''
    if(!d.title.trim()){error.textContent='Give it a name first.';$('[name=title]')?.focus();return}
    const added:Row[]=[]
    let id=d.keeper.mode==='known'?d.keeper.id:undefined
    if(d.keeper.mode==='new'){const row=personRow(d.keeper.person,store.rows);added.push(row);id=row.id}
    const row=newShop(oneLine(d.title),{kind:d.kind,town:d.town,rate:100,till:d.till,oddity:d.oddity.trim()||undefined,source:d.source,stock:d.stock.map(({key:_,locked,...g})=>({...g,...locked?{kept:true}:{}}))},id)
    try{await deal(row.title+' is open',[],[...added,row],false)}catch(err){error.textContent=err instanceof Error?err.message:String(err);return}
    memory.shop=undefined
    memory.past.shop=[]
    keep()
    openShop(row.id)
    say(row.title+' is open'+(added.length?', and '+added[0].title+' is in NPCs':''))
  }

  async function act(op:string,key:string){
    const d=memory.shop,t=memory.treasure
    switch(op){
      case 'part':return show(key as Part)
      case 'hush':memory.said='';$('.last-deal')!.hidden=true;return
      case 'undo':{
        const last=memory.undo
        if(!last)return
        const {noted,treasure}=last,changes=takeBack(last,store.rows).filter(c=>c.id!==noted?.id)
        // The line in the log of the evening goes too, and what was noted since stays.
        if(noted)changes.push({id:noted.id,change:r=>{const line=eventsOf(r).findLast(l=>l.text===noted.text);return line?cutLine(r,'Events',line):r}})
        await deal('Taken back: '+last.text,changes,[],false)
        if(!treasure)return
        // What was made since then is one step back.
        const made=memory.treasure
        if(made?.lines.length&&(made.draft!==treasure.draft||memory.past.treasure.some(p=>p.draft===made.draft)))past('treasure')
        memory.treasure=treasure
        keep()
        if(treasure.from&&memory.part==='treasure')ctx.follow(treasure.from)
        if(memory.part==='treasure')draw()
        return say('Taken back: '+last.text)
      }
      case 'peek':{const [id,as]=key.split('|');return peek(store,id,as||undefined,to=>{ctx.follow();ctx.focus=to;memory.part='wares';void library()})}
      case 'open':return ctx.open(key)

      // The stash
      case 'coins':case 'purse':return coins(store.row(key)!)
      case 'gifts':memory.allGifts=true;return draw()
      case 'split':{
        const {each,rest,changes}=splitCoins(campaign(),store.heroes)
        return deal(`${price(each)} for each of ${store.heroes.length}${rest?', and '+price(rest)+' stays':''}`,changes)
      }
      case 'add':{
        const row=store.row(key)!
        return chooseItem(store,'Add to '+(row.kind==='Campaign'?'the stash':'what '+row.title+' carries'),s=>deal(some(s.qty,store.name(s))+(row.kind==='Campaign'?' put in the stash':' given to '+row.title),[putIn(row.id,s)]))
      }
      case 'give':return give(key)
      case 'sell':return sellAway(key)
      case 'stack':{
        const {row,at,s}=held(key)
        return askDeal({title:store.name(s),button:'Save',qty:s.qty,note:s.note??'',hint:'Set the number to 0 to take it off the list.',done:x=>deal(x.qty?store.name(s)+' is changed':store.name(s)+' is taken off the list',[setStack(row.id,at,x.qty,x.note)])})
      }

      // Shops
      case 'new-shop':memory.making=true;draw();return toTop()
      case 'street':memory.making=false;draw();return toTop()
      case 'shop':return openShop(key)
      case 'back':if(ctx.entry())ctx.back();else leave();return
      case 'roll-shop':return step(()=>{memory.shop=rolledShop(d!)})
      case 'undo-roll':{
        const what=memory.part==='treasure'?'treasure':'shop',last=memory.past[what].pop()
        if(!last)return
        Object.assign(memory,{[what]:last})
        keep()
        return draw()
      }
      case 'roll-name':return step(()=>{d!.title=newName(chance(d!.source),d!.kind,d!.title)})
      case 'roll-oddity':return step(()=>{d!.oddity=newOddity(chance(d!.source),d!.oddity)})
      case 'roll-keeper':return step(()=>{d!.keeper={mode:'new',person:newKeeper(d!.kind)}})
      case 'lock':return step(()=>{d!.locks=locked(d!,key)?d!.locks.filter(k=>k!==key):[...d!.locks,key]})
      case 'lock-good':return step(()=>{d!.stock=d!.stock.map(g=>g.key===key?{...g,locked:!g.locked}:g)})
      case 'drop-good':return step(()=>{d!.stock=d!.stock.filter(g=>g.key!==key)})
      case 'roll-good':{
        const next=newGood(chance(d!.source),d!,d!.stock)
        if(!next)return ctx.notify('Nothing else suits this shop.')
        return step(()=>{d!.stock=d!.stock.map(g=>g.key===key?{...next,key}:g)})
      }
      case 'add-shelf':return chooseItem(store,'Put on the shelves',s=>step(()=>{d!.stock=[...d!.stock,{...shelved(priced(s)),locked:true}]}))
      case 'save-shop':return saveShop()
      case 'buy':{
        const g=goodAt(key),shop=shopRow(),s=shopOf(shop)!,buyer=store.row($<HTMLSelectElement>('[name=buyer]')!.value)!,each=asked(g,s.rate)
        return askDeal({title:'Buy '+store.name(g),button:'Buy',most:g.qty,qty:1,each:each??'unknown',hint:ownerName(buyer)+' has '+price(holdingOf(buyer).purse)+'.',
          tell:x=>x.qty?'That is '+price(x.each*x.qty)+(x.each*x.qty>holdingOf(buyer).purse?', more than there is in the purse.':'.'):'',
          done:async x=>{
            if(!x.qty)throw Error('Enter how many, as a whole number.')
            await deal(`${some(x.qty,store.name(g))} bought for ${price(x.each*x.qty)}`,buy(shop,g,x.qty,x.each,buyer,store.value(g)===undefined&&x.each?x.each:undefined))
          }})
      }
      case 'sell-here':return sellAway(key,shopRow())
      case 'edit-good':{
        const g=goodAt(key)
        return askDeal({title:store.name(g),button:'Save',qty:g.qty,each:g.price??'unknown',blank:true,eachLabel:'Usual price each',hint:'Set the number to 0 to take it off the shelf.',done:x=>deal(store.name(g)+(x.qty?' is changed':' is off the shelf'),[{id:shownId,change:r=>{
          const {stock}=shopOf(r)!,at=stock.findIndex(o=>sameGood(o,g))
          if(at<0)throw Error('This is no longer on the shelf.')
          const {price:_,...old}=stock[at],rest=stock.toSpliced(at,1)
          return setShop(r,{stock:x.qty?stocked(rest,{...old,qty:x.qty,kept:true,...x.each>=0?{price:x.each}:{}}):rest},{whole:!x.qty})
        }}])})
      }
      case 'add-good':return chooseItem(store,'Put on the shelves',s=>deal(store.name(s)+' is on the shelf',[stockWith(priced(s))]))
      case 'rate':{
        const {rate}=shopOf(shopRow())!,to=key==='0'?100:Math.min(mostRate,Math.max(leastRate,rate+Number(key)))
        return deal('Prices are at '+to+'%',[{id:shownId,change:r=>setShop(r,{rate:to})}])
      }
      case 'till':{
        const {till}=shopOf(shopRow())!
        return askDeal({title:'The till',button:'Save',sum:'It holds',hint:'It holds '+price(till)+' now. The shop cannot buy for more than this.',done:x=>deal('The till holds '+price(x.each),[{id:shownId,change:r=>setShop(r,{till:x.each})}])})
      }
      case 'restock':{
        const c=chance(shopOf(shopRow())!.source??'mixed')
        return deal('New stock is in. What was put there by hand is still there',[{id:shownId,change:r=>{
          const s=shopOf(r)!
          return setShop(r,{stock:newStock(c,s,s.stock.filter(g=>g.kept),4),till:Math.max(s.till,newTill(c,s.town))},{whole:true})
        }}])
      }
      case 'keeper':{
        const now=keeperOf(shopRow(),store.rows),list=store.rows.filter(r=>r.kind==='NPCs').sort((a,b)=>a.title.localeCompare(b.title)).map((r):[string,string]=>[r.id,r.title])
        return askDeal({title:'Behind the counter',button:'Save',who:{label:'Who',list:[['new','Somebody new'],['','Nobody in particular'],...list],now:now?.id??'new'},done:async x=>{
          const made=x.who==='new'?personRow(newKeeper(shopOf(shopRow())!.kind),store.rows):undefined,id=made?.id??x.who
          await deal((id?(made?.title??store.row(id!)?.title):'Nobody')+' is behind the counter',[{id:shownId,change:r=>setKeeper(r,id)}],made?[made]:[],false)
        }})
      }
      case 'tonight':case 'tonight-hoard':{
        const now=evening()
        if(!now)return
        return deal(store.row(key)!.title+' is in '+now.title,[{id:now.id,change:r=>plan(r,key)}],[],false)
      }

      // Treasure
      case 'roll-treasure':return step(()=>{t!.lines=rollTreasure(chance(t!.source),askOf(t!,store),t!.lines,store.value);if(!t!.lines.length)ctx.notify('Nothing to find here. Make it larger, or more generous.')})
      case 'roll-line':{
        const next=rerollLine(chance(t!.source),t!.lines,key,askOf(t!,store),store.value)
        if(next===t!.lines)return ctx.notify('There is nothing else to roll here.')
        return step(()=>{t!.lines=next})
      }
      case 'lock-line':return step(()=>{t!.lines=t!.lines.map(l=>l.key===key?{...l,locked:!l.locked}:l)})
      case 'more-line':{
        const next=oneMore(chance(t!.source),t!.lines,key as LineKind,askOf(t!,store))
        if(!next)return ctx.notify('Nothing of that kind to be found'+(t!.source==='own'?' in your homebrew.':'.'))
        return step(()=>{t!.lines=ordered([...t!.lines,next])})
      }
      case 'add-line':return chooseItem(store,'Add to this treasure',s=>step(()=>{
        const tier=store.tier(s)
        t!.lines=ordered([...t!.lines,{...s,key:crypto.randomUUID(),kind:tier?'magic':'thing',locked:true,...tier?{tier}:{}}])
      }))
      case 'edit-line':{
        const l=lineOf(key),sum=l.kind==='coins'
        return askDeal({title:sum?'Coins':store.name(l),button:'Save',qty:sum?undefined:l.qty,each:l.worth??store.value(l)??'unknown',blank:!sum,eachLabel:sum?'How much':'Worth each',note:l.note??'',hint:sum?'Set it to 0 to take the coins away.':'Set the number to 0 to take it away.',done:async x=>step(()=>{
          const {note:_,worth:__,...rest}=l,gone=sum?!x.each:!x.qty,own=l.worth!==undefined||x.each!==store.value(l)
          t!.lines=t!.lines.flatMap(o=>o!==l?[o]:gone?[]:[{...rest,qty:sum?1:x.qty,...own&&x.each>=0?{worth:x.each}:{},...x.note.trim()?{note:x.note.trim()}:{},locked:true}])
        })})
      }
      case 'give-line':{
        const l=lineOf(key),sum=l.kind==='coins'
        campaign()
        return askDeal({title:'Give '+(sum?price(l.worth):store.name(l)),button:'Give',who:{label:'To whom',list:owners(),now:store.heroes[0]?.id},...sum?{}:{most:l.qty,qty:l.qty},done:async x=>{
          if(!x.qty)throw Error('Enter how many, as a whole number.')
          const to=store.row(x.who!)!,part={...l,qty:sum?1:x.qty},rest=t!.lines.flatMap(o=>o!==l?[o]:o.qty>part.qty?[{...o,qty:o.qty-part.qty}]:[])
          await distribute([part],to,(sum?price(l.worth):some(part.qty,store.name(l)))+(to.kind==='Campaign'?' put in the stash':' given to '+to.title),rest)
        }})
      }
      case 'to-stash':return distribute(t!.lines,campaign(),'The treasure is in the stash',[])
      case 'keep-hoard':return askTitle(async title=>{
        const row=entry('Notes',title,hoardText(t!.lines,store.value),{dossier:{Collection:'Treasure'},hoard:{lines:t!.lines,place:t!.place,text:hoardText(t!.lines,store.value)}})
        await deal(row.title+' is kept for later',[],[row],false)
        forget(t!.draft)
        memory.treasure=firstTreasure()
        keep()
        draw()
        say(row.title+' is kept for later. You find it below, and in Notes.')
      })
      case 'save-hoard':return deal(t!.title+' is saved',[{id:t!.from!,change:r=>setHoard(r,{lines:t!.lines,place:t!.place},store.value)}],[],false)
      case 'hoard':return openHoard(key)
      case 'again':return deal(t!.title+' is waiting to be found again',[{id:t!.from!,change:r=>setHoard(r,{given:undefined})}],[],false)
      case 'new-treasure':setAside();memory.treasure=firstTreasure();ctx.follow();keep();draw();return toTop()
    }
  }
  function askTitle(done:(title:string)=>Promise<void>){
    const where=places.find(([p])=>p===treasure().place)![1].toLowerCase()
    askDeal({title:'Keep it for later',button:'Keep it',note:treasure().place?'Treasure of '+where:'Treasure',noteLabel:'What to call it',done:async d=>{
      if(!d.note.trim())throw Error('Give it a name first.')
      await done(oneLine(d.note))
    }})
  }
  function onClick(ev:Event){
    const b=(ev.target as Element).closest<HTMLElement>('[data-gear]')
    if(!b)return
    ev.stopPropagation()
    void act(b.dataset.gear!,b.dataset.key??'').catch(report)
  }
  const returns=()=>ctx.onReturn(id=>{
    if(!root.isConnected)return true
    const row=id?store.row(id):undefined
    if(row&&isShop(row))openShop(row.id,false)
    else if(row&&hoardOf(row))openHoard(row.id,false)
    else leave()
    return true
  })

  // ---- Where to begin
  const asked_=ctx.focus,id=asked_&&store.row(asked_)?asked_:asked_?'':ctx.entry()??'',row=id?store.row(id):undefined
  if(asked_==='stash'||asked_==='treasure'||asked_==='shops'){memory.part=asked_;ctx.focus=''}
  else if(row&&isShop(row)){returns();ctx.focus='';return openShop(row.id,!!asked_)}
  else if(row&&hoardOf(row)){returns();ctx.focus='';return openHoard(row.id,!!asked_)}
  else if(asked_||id&&item(id))memory.part='wares'
  if(memory.part==='wares'||memory.part==='recipes')return library()
  returns()
  draw()
}
