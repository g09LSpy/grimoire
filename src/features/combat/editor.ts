// The Combat tab. Every change makes a new state (model.ts), which the session keeps, saves and can undo (session.ts).
import {entry,escape as e,revise} from '../../core/journal.ts'
import type {VaultRecord} from '../../sync/vault.ts'
import {dossier} from '../campaign/engine.ts'
import {bridge} from '../characters/tracker-bridge.ts'
import {conditionItems,creatures,category,custom,type Item} from '../library/data.ts'
import {pageOf,sheetOf} from '../library/pages.ts'
import {brewOf} from '../library/catalog.ts'
import {makeRollable,rollInto,tray,type Mode,type Roll} from '../library/stat-rolls.ts'
import {countOf} from '../library/combat-link.ts'
import {areaView,onePool,points,readBlast,rollSaves,saveOf,strike,tick} from './area.ts'
import {castOf,openState,trackersOf} from './cast.ts'
import {facesOf,linkLore,type Faces,type Lore} from './faces.ts'
import {chosenIn,diceView,fightView,type Scene} from './fight-view.ts'
import * as M from './model.ts'
import {dropNote,fightSession,recoverFights,useNote,type FightSession,type Note} from './session.ts'
import {endView,fightsView,finderView,guestForm,hitsView,running,setupView} from './setup-view.ts'
import {war} from './words.ts'

export type CombatHost={root:HTMLElement,records:()=>VaultRecord[],focus:string,notify:(s:string)=>void,open:(id:string)=>void,go:(tab:string)=>void,
  /** Saves changed or new entries and draws the page again. */ save:(rows:VaultRecord[])=>Promise<void>,
  entry:()=>string|undefined,follow:(id?:string)=>void,onReturn:(show:(id?:string)=>boolean)=>void,back:()=>void,picture:(imageId?:string)=>string|undefined}

// Where the DM was, for as long as the app runs.
const place={vault:'',fight:'',chosen:'',list:false}
const most=24

/** Where the keyboard was, so that it can be put back after the page was drawn again. */
type Spot={exact?:string,like?:string,at:number,typed:string}

export async function mount(host:CombatHost){
  const {root}=host
  let rows=host.records(),outdated:Note[]=[]
  const recovered=await recoverFights(rows)
  rows=recovered.rows??rows
  outdated=recovered.outdated
  const [monsters,conditions]=await Promise.all([creatures(rows),conditionItems(rows)])
  if(!root.isConnected)return
  const items=new Map(monsters.map(x=>[x.id,x]))
  // A condition is stored under a name without commas, so it is looked up that way too.
  const lore=new Map<string,Item>(conditions.map(x=>['conditions:'+M.plainName(x.title).toLowerCase(),x])),byId=new Map(conditions.map(x=>[x.id,x]))
  const loreOf:Lore={find:name=>lore.get(name.trim().toLowerCase().replace(/^(\w+):\s*/,'$1:')),conditions:conditions.map(x=>x.title)}
  const names=conditions.map(x=>M.plainName(x.title))
  let cast=castOf(rows),faces:Faces=facesOf(rows,items,host.picture),session:FightSession|undefined,chosen='',reading=false,found:Item[]=[]
  let busy=false,sent='',opener:Spot|undefined

  root.innerHTML='<div class="library war" data-page="combat"></div><dialog class="war-dialog" aria-labelledby="war-title"></dialog><datalist id="war-spells"></datalist>'
  const page=root.querySelector<HTMLElement>('.war')!,box=root.querySelector('dialog')!
  const $=<T extends HTMLElement>(q:string)=>root.querySelector<T>(q)!
  const report=(err:unknown)=>host.notify(err instanceof Error?err.message:String(err))
  const rowOf=(id:string)=>rows.find(r=>r.id===id)
  const state=()=>session!.state()

  // ---- Drawing
  const keyOf=(el:HTMLElement)=>el.dataset.war?`[data-war="${el.dataset.war}"][data-key="${CSS.escape(el.dataset.key??'')}"]`:
    el.dataset.pick?`[data-pick="${el.dataset.pick}"][data-key="${CSS.escape(el.dataset.key??'')}"]`:el.dataset.lib?undefined:
    el.classList.contains('war-panel')?'.war-panel':
    el.tagName==='BUTTON'&&!(el as HTMLButtonElement).name&&el.closest('form')?`form[data-form="${el.closest('form')!.dataset.form??''}"] button:not([name],[data-war])`:
    el.tagName==='SUMMARY'?`[data-fold="${el.parentElement!.dataset.fold??''}"]>summary`:
    (el as HTMLInputElement).name?`form[data-form="${el.closest('form')?.dataset.form??''}"] [name="${(el as HTMLInputElement).name}"]${el.tagName==='BUTTON'?`[value="${(el as HTMLButtonElement).value}"]`:''},${el.id?'#'+el.id:'none'}`:undefined
  function spotOf(el:HTMLElement|null):Spot|undefined{
    if(!el||!page.contains(el))return
    const like=el.dataset.war?`[data-war="${el.dataset.war}"]`:undefined
    return {exact:keyOf(el),like,at:like?[...page.querySelectorAll(like)].indexOf(el):0,typed:(el as HTMLInputElement).value??''}
  }
  /** Back to the same thing, or else to what took its place, or else to something close that is always there. */
  function restore(spot:Spot){
    const usable=(q:string)=>[...page.querySelectorAll<HTMLElement>(q)].filter(x=>!x.matches(':disabled')&&x.checkVisibility())
    const alike=spot.like?usable(spot.like):[]
    const el=(spot.exact?usable(spot.exact)[0]:undefined)??alike[Math.min(spot.at,alike.length-1)]??
      (spot.like==='[data-war="cure"]'?usable('[name=condition]')[0]:undefined)??usable('.war-bar .primary,.war-bar [data-war=resume]')[0]??usable('.war-panel,button')[0]
    el?.focus({preventScroll:true})
    // Tabbing into a number selects it, and so does coming back to it.
    if(el?.tagName==='INPUT'&&el.dataset.pick&&(el as HTMLInputElement).value===(el as HTMLInputElement).defaultValue)(el as HTMLInputElement).select()
  }
  // What was typed or chosen and not sent yet.
  const fieldKey=(x:HTMLInputElement)=>(x.closest('form')?.dataset.form??'')+'|'+(x.dataset.pick?x.dataset.pick+'|'+x.dataset.key:x.name)
  const chosenAt=(x:unknown)=>(x as HTMLSelectElement).selectedIndex
  const dirty=(x:HTMLInputElement)=>x.tagName==='SELECT'?chosenAt(x)!==Math.max(0,[...(x as unknown as HTMLSelectElement).options].findIndex(o=>o.defaultSelected)):
    x.type==='checkbox'?x.checked!==x.defaultChecked:x.value!==x.defaultValue
  const fields=()=>[...page.querySelectorAll<HTMLInputElement>('input,select,textarea')].filter(x=>x.name||x.dataset.pick==='initiative')
  /** Shows the fields that belong to a choice. */
  function shape(form:HTMLFormElement){
    const field=(name:string)=>form.elements.namedItem(name) as HTMLInputElement|null,until=field('until'),own=field('own')
    if(until)field('who')!.hidden=['','save','now'].includes(until.value)
    if(own)own.hidden=field('condition')!.value!=='*'
  }
  /** Draws again without losing the place on the page, what is typed or what is unfolded. */
  function keep(draw:()=>void,fresh:boolean){
    const active=document.activeElement as HTMLElement|null,spot=spotOf(active)
    const typed=new Map(fields().filter(x=>(x.dataset.keep!==undefined||!fresh)&&!(x.closest('form')?.dataset.form===sent&&x.dataset.keep===undefined)&&dirty(x)).map(x=>[fieldKey(x),[x.value,x.checked] as const]))
    const folds=new Map([...page.querySelectorAll<HTMLDetailsElement>('[data-fold]')].map(d=>[d.dataset.fold,d.open]))
    const scrollers=['.war-list','.war-panel','.war-text','.war-scroll','.war-side'],tops=scrollers.map(q=>page.querySelector(q)?.scrollTop??0)
    sent=''
    draw()
    for(const x of fields()){
      const was=typed.get(fieldKey(x))
      if(was&&!(fresh&&x.name==='points')){x.value=was[0];x.checked=was[1]}
    }
    for(const f of page.querySelectorAll<HTMLFormElement>('form[data-form=condition]'))shape(f)
    for(const d of page.querySelectorAll<HTMLDetailsElement>('[data-fold]'))d.open=folds.get(d.dataset.fold)??d.open
    scrollers.forEach((q,i)=>{const el=page.querySelector(q);if(el&&!(fresh&&['.war-panel','.war-text','.war-side'].includes(q)))el.scrollTop=tops[i]})
    if(spot)restore(spot)
  }
  // A field reports its change while the click or the Tab that left it is still going on. Drawing right then would take
  // the button away under the mouse, or the next field under the cursor, so the page waits until that is over.
  let pressed=false,late=false
  function drawSoon(){
    late=true
    if(!pressed)setTimeout(()=>{if(late&&!pressed&&root.isConnected)draw()})
  }
  root.onpointerdown=()=>{pressed=true}
  const released=()=>{
    if(!pressed)return
    pressed=false
    if(late)drawSoon()
  }
  function draw(fresh=false){
    late=false
    keep(()=>{
      page.toggleAttribute('data-reading',reading&&!!session)
      if(!session){page.dataset.view='fights';page.innerHTML=notesView()+fightsView(rows,faces,rows.some(r=>r.kind==='Campaign'));return}
      const s=state(),title=rowOf(session.id)?.title??'Fight',asks=notesView(session.id)
      if(!s.fight.turn){
        page.dataset.view=s.fight.ended?'end':'setup'
        page.innerHTML=asks+(s.fight.ended?endView(title,s,cast,!!rowOf(session.id)?.fields.done&&!session.pending(),session.canUndo()):setupView(title,s,cast,faces,session.canUndo()))
        return
      }
      page.dataset.view='fight'
      chosen=place.chosen=M.unitOf(s,chosen)||chosen===M.lairKey?chosenIn(s,cast,chosen):s.fight.turn
      const scene:Scene={title,state:s,cast,faces,chosen,conditions:names,undo:session.canUndo(),redo:session.canRedo()}
      page.innerHTML=asks+fightView(scene)
      dress(page.querySelector('.war-text .creature'))
    },fresh)
    if(page.dataset.view==='setup'&&found)find()
  }
  function dress(block:Element|null){
    if(!block)return
    if(M.foeOf(state(),chosen))makeRollable(block)
    linkLore(block,loreOf)
  }
  function drawDice(){
    const at=$('#war-tray'),typed=at.querySelector<HTMLInputElement>('input')?.value??'',open=at.querySelector<HTMLDetailsElement>('.tray-log')?.open
    if(open!==undefined)tray.open=open
    const lib=(document.activeElement as HTMLElement|null)?.dataset
    at.innerHTML=diceView()
    at.querySelector('input')!.value=typed
    if(lib?.lib)at.querySelector<HTMLElement>(`[data-lib="${lib.lib}"][data-key="${CSS.escape(lib.key??'')}"]`)?.focus({preventScroll:true})
  }
  const notesView=(id?:string)=>outdated.map((n,i)=>id&&n.id!==id?'':`<div class="recovered" role="alert"><p>The last changes of “${e(rowOf(n.id)?.title??'a fight')}” did not get into the vault. Since then something was changed elsewhere, or saving failed. Which should stay?</p>
    <div class="actions">${war('note-use','Use the unsaved changes',String(i))}${war('note-drop','Keep what is saved now',String(i))}</div></div>`).join('')

  // ---- Opening and closing
  function saved(next:VaultRecord[]){
    rows=next
    cast=castOf(rows)
  }
  /** Looks first whether something of an earlier visit is still waiting to be saved. */
  async function open(id:string){
    session?.end()
    session=undefined
    const left=await recoverFights(rows)
    if(left.rows)saved(left.rows)
    outdated=left.outdated
    if(root.isConnected)show(id)
  }
  function show(id:string){
    const row=rowOf(id)
    if(!row){host.notify('This encounter is gone.');draw();return}
    try{
      session=fightSession({row:()=>rowOf(id)!,cast:()=>cast,saved},openState(row,rows,cast))
      chosen=place.fight===id?place.chosen:place.chosen=''
      Object.assign(place,{vault:bridge.vault(),fight:id,list:false})
      reading=false
      draw(true)
      host.follow(id)
    }catch(err){
      // One damaged fight may not stand in the way of all others.
      session?.end()
      session=undefined
      place.list=true
      draw(true)
      host.notify('“'+row.title+'” cannot be opened: '+(err instanceof Error?err.message:String(err)))
    }
  }
  async function close(){
    if(!await bridge.settle())return false
    session?.end()
    session=undefined
    place.list=true
    reading=false
    host.follow()
    faces=facesOf(rows,items,host.picture)
    draw(true)
    return true
  }
  const change=(next:M.State,fresh=false)=>{
    if(next===state())return false
    session!.change(next)
    draw(fresh)
    return true
  }
  function pick(key:string,show=true){
    const other=chosen!==key
    chosen=key
    reading=show
    draw(other)
    if(show&&!wide()){window.scrollTo(0,0);$('.war-panel').focus({preventScroll:true})}
  }
  /** On a phone the page itself scrolls, so a new turn has to bring its fighter into sight. */
  function face(){
    if(!wide())window.scrollTo(0,0)
    if(!reading||wide())page.querySelector('.now-acting')?.scrollIntoView({block:'nearest'})
  }
  const wide=()=>matchMedia('(min-width:51.01rem)').matches

  // ---- Windows of the tab itself
  function dialog(html:string){
    if(!box.open)opener=spotOf(document.activeElement as HTMLElement|null)
    box.innerHTML=html
    if(!box.open)box.showModal()
    box.scrollTop=0
  }
  // The button that opened the window may have been drawn again since.
  box.onclose=()=>{
    if(opener&&(!document.activeElement||document.activeElement===document.body))restore(opener)
    opener=undefined
  }
  const head=(title:string)=>`<div class="split"><h2 id="war-title">${e(title)}</h2>${war('shut','Close','','quiet')}</div>`
  function read(x:Item){
    dialog(`<div class="split"><span class="sr" id="war-title">${e(x.title)}</span>${war('shut','Close','','quiet')}</div>`+pageOf('rule',sheetOf(x,x.custom?brewOf(rowOf(x.id)):undefined),{custom:!!x.custom}))
    linkLore(box,loreOf)
  }
  function rule(name:string,kind:string){
    const x=loreOf.find(kind+':'+name)
    if(x)read(x)
    else host.notify('No rules text for '+name+' in this journal.')
  }
  function addDialog(){
    const s=state(),missing=[...cast.heroes.values()].filter(h=>{const u=M.unitOf(s,h.id+'#1');return !u||u.gone})
    dialog(`<div class="muster-add">${head('Add to the fight')}<h3>Creatures</h3>${finderView()}<p><small>They roll initiative at once.</small></p>
      ${missing.length?`<h3>Characters</h3><div class="actions">${missing.map(h=>war('add-hero',h.name,h.id)).join('')}</div>`:''}${guestForm()}</div>`)
    find()
  }
  function find(){
    const holder=box.open&&box.querySelector('#war-find')?box:page,field=holder.querySelector<HTMLInputElement>('#war-find'),out=holder.querySelector('#war-found')
    if(!field||!out)return
    const q=field.value.trim().toLowerCase(),hits=q?monsters.filter(x=>x.title.toLowerCase().includes(q)):[]
    hits.sort((a,b)=>Number(b.title.toLowerCase().startsWith(q))-Number(a.title.toLowerCase().startsWith(q)))
    found=hits.slice(0,most)
    out.innerHTML=hitsView({query:q,hits:found,more:hits.length-most},faces)
  }
  const many=()=>countOf((box.open?box:page).querySelector<HTMLInputElement>('[name=many]')?.value??'')

  // ---- Buttons
  const dice=(roll:Roll,who:string)=>{const r=rollInto(tray,who,roll);if(page.dataset.view==='fight')drawDice();return r}
  const cut=(key:string):[string,string]=>{const i=key.indexOf('|');return i<0?[key,'']:[key.slice(0,i),key.slice(i+1)]}
  async function act(op:string,key:string){
    const s=session?.state(),c=s&&M.combatant(s,cast,cut(key)[0]),rest=cut(key)[1]
    switch(op){
      case 'open-fight':if(await bridge.settle())await open(key);break
      case 'fights':return void await close()
      case 'note-use':case 'note-drop':{
        const n=outdated[+key]
        if(session&&!await bridge.settle())return
        if(op==='note-use')saved(await useNote(n));else dropNote(n)
        outdated=outdated.filter(x=>x!==n)
        faces=facesOf(rows,items,host.picture)
        if(session&&op==='note-use'){session.end();show(session.id)}
        else draw()
        break
      }
      case 'shut':box.close();break
      case 'rule':{const x=byId.get(key);if(x)read(x);break}
      case 'condition-text':rule(key,'conditions');break
      case 'spell-text':rule(key,'spells');break
    }
    if(!s||!session)return
    switch(op){
      case 'undo':case 'redo':if(session[op]())draw();break
      case 'pick':pick(key);break
      case 'list':reading=false;draw();$<HTMLElement>('.fighter[aria-current]')?.focus();break
      case 'entry':host.open(session.id);break
      case 'open':host.open(key);break
      // Before the fight
      case 'count':{const [row,n]=key.split('|').map(Number);change(M.setCount(s,row,n));break}
      case 'unguest':change({...s,fight:{...s.fight,units:s.fight.units.filter(u=>u.key!==key)}});break
      case 'begin':{
        const box=(name:string)=>$<HTMLInputElement>(`[name=${name}]`).checked
        if(!s.fight.units.some(u=>!u.is||u.side==='foe')||s.fight.units.length<2)throw Error('Add at least one foe and someone to fight it.')
        const unknown=M.everyone(s,cast).find(c=>c.foe&&c.max<1)
        if(unknown)throw Error('The page of '+unknown.foe!.name+' names no Hit Points. Type them in first.')
        const foes=s.fight.units.filter(u=>!u.is).map(u=>u.key),start=box('scores')?M.unplace(s,foes):s
        const rolled=M.rollInitiative(start,cast,{who:'foes',score:box('scores')}),ready=box('party')?M.rollInitiative(rolled,cast,{who:'all'}):rolled
        place.chosen=chosen=''
        if(!change(M.begin(ready,cast),true))throw Error('Nobody here can act.')
        face()
        const late=state().fight.units.filter(u=>!M.placed(u)).map(u=>u.name)
        if(late.length)host.notify('No initiative yet: '+late.join(', ')+'. They act last until you give them one.')
        break
      }
      // Turns
      case 'next':{
        const next=M.advance(s,cast)
        if(next===s)throw Error('Nobody here can act any more. End the fight, or undo.')
        // On a phone the list stays open unless a fighter was.
        chosen=next.fight.turn!
        change(next,true)
        face()
        break
      }
      case 'end':change(M.finish(s),true);break
      case 'resume':{const again=M.resume(s,cast);if(!change(again,true))throw Error('Nobody here can act.');break}
      case 'again':change(M.again(s),true);break
      case 'write':{
        await session.flush()
        const row=rowOf(session.id)!,before=dossier(row).Outcome?.trim()
        await host.save([revise(row,{fields:{...row.fields,done:true,dossier:{...dossier(row),Outcome:[before,M.summary(s,cast).text].filter(Boolean).join('\n\n')}}})])
        host.notify('Written to '+row.title);break
      }
      // Windows
      case 'area':dialog(areaView(s,cast,names));break
      case 'deal':dialog(areaView(s,cast,names,key));break
      case 'area-kind':tick(box,x=>x.kind===key);break
      case 'area-foes':tick(box,x=>x.side==='foe');break
      case 'area-save':rollSaves(box.querySelector('form')!,s,cast);break
      case 'add':addDialog();break
      case 'add-foe':{
        const x=items.get(key)!,n=many(),next=M.addFoes(s,cast,x,n)
        change(s.fight.turn?M.rollInitiative(next,cast):next)
        host.notify((n>1?n+' × ':'')+x.title+(M.combatant(state(),cast,x.id+'#1')!.max<1?' names no Hit Points. '+(s.fight.turn?'Set them under “Change this fighter”.':'Type them in before you begin.'):s.fight.turn?' joined the fight':' added'));break
      }
      case 'add-hero':{
        const row=rowOf(key)!,hero=cast.heroes.get(key)!
        change(s.fight.turn?M.note(M.addHero(s,hero,trackersOf(row,cast)),hero.name+' joined'):M.addHero(s,hero,trackersOf(row,cast)))
        addDialog();host.notify(hero.name+' is in the fight. Set an initiative.');break
      }
      case 'lair':{
        change(M.setLair(s,cast,!s.fight.lair))
        if(!s.fight.lair&&!M.hasLair(state(),cast)){
          dialog(`${head('In the lair')}<p>Creatures that are stronger in their lair now have their extra legendary actions and resistances.</p>
            <form data-form="lair" class="stack"><label>Your own lair actions<textarea name="lair" maxlength="4000" placeholder="The 2024 stat blocks have none. Write yours here, and the lair gets a turn on initiative 20."></textarea></label><button class="primary">Save the lair</button></form>`)
        }
        break
      }
      // One fighter
      case 'cure':{const name=rest;if(c?.conditions.some(x=>x.toLowerCase()===name.toLowerCase()))change(M.toggleCondition(s,cast,c.key,name));break}
      case 'exhaust':change(M.setExhaustion(s,cast,c!.key,Number(rest)));break
      case 'drop':change(M.concentrate(s,cast,key));break
      case 'check-kept':case 'check-lost':change(M.keepConcentration(s,cast,key,op==='check-kept'));break
      case 'check-roll':{
        const dc=c!.unit.checks![0],bonus=saveOf(c!,'CON'),r=rollInto(tray,c!.name,{kind:'d20',label:'Concentration, DC '+dc,bonus})
        change(M.keepConcentration(s,cast,key,r.total>=dc,'rolled '+r.total));host.notify(c!.name+' rolls '+r.total+' against DC '+dc);break
      }
      case 'death-roll':{
        const n=1+Math.floor(Math.random()*20)
        change(M.answer(M.deathSave(s,cast,key,n),key,'death'));host.notify(c!.name+' rolls '+n);break
      }
      case 'death-20':change(M.answer(M.deathSave(s,cast,key,20),key,'death'));break
      case 'death-1':change(M.answer(M.deathSave(s,cast,key,1),key,'death'));break
      case 'stable':change(M.setSaves(s,cast,key,3,0));break
      case 'saves':{const [kind,n]=rest.split('|');change(M.setSaves(s,cast,c!.key,kind==='good'?+n:c!.successes,kind==='bad'?+n:c!.failures));break}
      case 'legendary':change(M.setLegendary(s,cast,c!.key,+rest));break
      case 'legendary-use':change(M.useLegendary(s,cast,c!.key,rest));break
      case 'resist':change(M.setResisted(s,cast,c!.key,+rest));break
      case 'used':{const at=rest.lastIndexOf('|');change(M.setUsed(s,cast,c!.key,rest.slice(0,at),+rest.slice(at+1)));break}
      case 'recharge':{
        const from=c!.stats!.powers.find(p=>p.name===rest)!.recharge!,r=rollInto(tray,c!.name,{kind:'recharge',label:rest,bonus:from})
        if(r.total>=from)change(M.setUsed(s,cast,c!.key,rest,0))
        else change(M.answer(M.note(s,rest+' of '+c!.name+' does not recharge, rolled '+r.total),c!.key,rest))
        host.notify(rest+': rolled '+r.total+(r.total>=from?', ready again':', not yet'));break
      }
      case 'ready':change(M.setUsed(s,cast,c!.key,rest,0));break
      case 'regain':change(M.answer(M.heal(s,cast,c!.key,+rest),c!.key,'regeneration'));break
      case 'no-regain':change(M.answer(s,key,'regeneration'));break
      case 'perish':change(M.perish(s,cast,key));break
      case 'save-again':change(M.answer(s,c!.key,'save '+rest));break
      case 'react':change(M.setReacted(s,key,!c!.unit.reacted));break
      case 'up':case 'down':change(M.shift(s,cast,key,op==='up'?-1:1));break
      case 'leave':case 'return':change(M.setGone(s,cast,key,op==='leave'));break
    }
  }

  // ---- Forms
  async function submit(form:HTMLFormElement,button:HTMLButtonElement|null){
    const field=(name:string)=>(form.elements.namedItem(name) as HTMLInputElement|null)
    const text=(name:string)=>field(name)?.value.trim()??'',num=(name:string)=>text(name)===''?undefined:Number(text(name))
    if(form.dataset.form==='new'){
      const row=entry('Prep',text('title')||'New fight','',{foes:[]})
      if(session&&!await bridge.settle())return
      Object.assign(place,{vault:bridge.vault(),fight:row.id,list:false})
      return host.save([row])
    }
    const s=state()
    // What was sent need not be kept when the page is drawn again.
    if(!box.contains(form))sent=form.dataset.form??''
    switch(form.dataset.form){
      case 'hit':{
        const n=points(text('points')),how=button?.value||'hurt',critical=!!field('critical')?.checked
        const next=how==='heal'?M.heal(s,cast,chosen,n):how==='temp'?M.shield(s,cast,chosen,n):
          M.hurt(s,cast,chosen,how==='half'?Math.floor(n/2):how==='double'?n*2:n,{critical})
        field('points')!.value=''
        if(!change(next))host.notify(how==='temp'?'They already have as many temporary Hit Points.':'Nothing changes.')
        break
      }
      case 'condition':{
        const name=M.plainName(text('condition')==='*'?text('own'):text('condition')),until=text('until'),who=text('who'),now=s.fight.round
        if(!name)throw Error('Choose a condition first.')
        const timer=!until?undefined:until==='save'?{who:chosen,when:'save' as const,round:now}:until==='now'?{who:s.fight.turn!,when:'end' as const,round:now}:until==='minute'?{who,when:'start' as const,round:M.nextRound(s,cast,who,'start')+9}:
          {who,when:until as 'start'|'end',round:M.nextRound(s,cast,who,until as 'start'|'end')}
        change(M.toggleCondition(s,cast,chosen,name,timer));break
      }
      case 'concentrate':if(text('spell'))change(M.concentrate(s,cast,chosen,text('spell')));break
      case 'edit':{
        const was=M.combatant(s,cast,chosen)!,hp=num('hp'),max=num('max')??was.max
        if(hp!==undefined&&hp!==was.hp&&hp>max)throw Error(hp+' is more than the maximum of '+max+'. Raise the maximum too, or give temporary Hit Points.')
        let next=M.editFighter(s,cast,chosen,{name:field('name')?.value,max:num('max'),ac:num('ac'),note:text('note')})
        // With a new maximum the wounded keep the number that stands beside it. The unhurt stay unhurt.
        if(hp!==undefined&&(hp!==was.hp||max!==was.max&&was.hp<was.max))next=M.editFighter(next,cast,chosen,{hp})
        const start=num('initiative'),before=M.placed(was.unit)?was.unit.initiative:undefined
        if(start!==before)next=M.setInitiative(next,chosen,start)
        change(next);host.notify('Changed');break
      }
      case 'lair':{const lair=text('lair');if(box.open)box.close();change(M.setLair(s,cast,true,lair));host.notify('Lair saved');break}
      case 'dice':{const formula=text('dice');points(formula);dice({kind:'dice',label:formula,formula},'Dice');break}
      case 'guest':{
        const next=M.addGuest(s,{name:text('name'),hp:Math.max(1,num('hp')??1),ac:num('ac'),bonus:num('bonus'),side:text('side')==='foe'?'foe':'party'})
        const name=next.fight.units.at(-1)!.name
        if(box.open)box.close()
        change(s.fight.turn?M.rollInitiative(next,cast,{who:'all'}):next);host.notify(name+' added');break
      }
      case 'area':{
        const next=strike(s,cast,readBlast(form))
        box.close()
        change(next);break
      }
    }
  }

  // ---- Listening
  const guard=(work:()=>unknown)=>{
    if(busy)return
    busy=true
    const said=box.querySelector('.error')
    if(said)said.textContent=''
    Promise.resolve().then(work).catch(err=>{
      const error=box.open?box.querySelector('.error'):null
      if(error)error.textContent=err instanceof Error?err.message:String(err)
      else report(err)
    }).finally(()=>{busy=false;sent=''})
  }
  root.onclick=ev=>{
    const target=ev.target as Element
    if(target===box)return box.close()
    const b=target.closest<HTMLElement>('[data-war],[data-lib]')
    if(!b)return
    ev.stopPropagation()
    const key=b.dataset.key??''
    if(b.dataset.war)return guard(()=>act(b.dataset.war!,key))
    switch(b.dataset.lib){
      case 'dice':dice(JSON.parse(key),M.combatant(state(),cast,chosen)?.name??'');break
      case 'dice-mode':tray.mode=key as Mode;drawDice();break
      case 'dice-critical':tray.critical=!tray.critical;drawDice();break
      case 'dice-clear':tray.log=[];tray.critical=false;drawDice();break
    }
  }
  root.onsubmit=ev=>{
    const form=ev.target as HTMLFormElement
    ev.preventDefault()
    guard(()=>submit(form,ev.submitter as HTMLButtonElement|null))
  }
  root.oninput=ev=>{if((ev.target as HTMLElement).id==='war-find')find()}
  root.onchange=ev=>{
    const el=ev.target as HTMLInputElement
    if(el.form?.dataset.form==='condition'){shape(el.form);if(el.name==='condition'&&el.value==='*')(el.form.elements.namedItem('own') as HTMLElement).focus()}
    if(el.name==='pool')onePool(el.form!,el.checked)
    const {pick:what,key=''}=el.dataset,lairText=el.name==='lair'&&page.contains(el)
    if(!what&&!lairText||!session)return
    const s=state(),kind=s.fight.units.filter(u=>M.foeOf(s,u.key)?.id===key).map(u=>u.key),n=el.value.trim()===''?undefined:Number(el.value)
    // From here on this is no longer something typed and not sent.
    if('defaultValue' in el)el.defaultValue=el.value
    guard(()=>{
      const next=lairText?M.setLair(s,cast,true,el.value):what==='hero'?el.checked?M.addHero(s,cast.heroes.get(key)!,trackersOf(rowOf(key)!,cast)):M.dropHero(s,key):
        what==='initiative'?M.setInitiative(s,key,n):what==='tough'&&el.value?M.toughen(s,cast,key,el.value as M.Toughness):
        what==='hp'&&n?M.giveHp(s,cast,key,n):what==='surprise'?M.setSurprised(s,kind,el.checked):what==='lair'?M.setLair(s,cast,el.checked):s
      if(next!==s)session!.change(next)
      drawSoon()
    })
  }
  function leave(){
    document.removeEventListener('keydown',onKey)
    for(const type of ['pointerup','pointercancel'])document.removeEventListener(type,released)
  }
  const onKey=(ev:KeyboardEvent)=>{
    if(!root.isConnected)return leave()
    const at=ev.target as HTMLElement
    if(page.dataset.view!=='fight'||document.querySelector('dialog[open]')||at.closest('input,textarea,select')||ev.altKey)return
    if(ev.ctrlKey||ev.metaKey){if(ev.key.toLowerCase()==='z'){ev.preventDefault();guard(()=>act(ev.shiftKey?'redo':'undo',''))}return}
    const row=at.closest('.war-list')&&at.closest('.fighter')
    if(row&&(ev.key==='ArrowDown'||ev.key==='ArrowUp')){
      const all=[...page.querySelectorAll<HTMLElement>('.fighter')].filter(x=>x.offsetParent)
      ev.preventDefault()
      return all[all.indexOf(row as HTMLElement)+(ev.key==='ArrowDown'?1:-1)]?.focus()
    }
    // A key that is held down would run through the rounds.
    if(ev.repeat)return
    if(ev.key==='n')guard(()=>act('next',''))
    else if(ev.key==='u')guard(()=>act('undo',''))
    else if(ev.key==='d'){ev.preventDefault();page.querySelector<HTMLInputElement>('[name=points]')?.focus()}
  }
  document.addEventListener('keydown',onKey)
  for(const type of ['pointerup','pointercancel'])document.addEventListener(type,released)
  host.onReturn(id=>{
    if(!root.isConnected)return true
    if(box.open){box.close();return false}
    if(id){if(session?.id!==id)guard(async()=>{if(await bridge.settle())await open(id)});return true}
    // Back from a fighter on a phone leads to the turn order first.
    if(reading&&!wide()){reading=false;draw();return false}
    if(session)guard(close)
    return true
  })

  // ---- Which fight to show first
  const wanted=host.focus||(place.vault===bridge.vault()&&!place.list?place.fight:'')||(place.list?'':rows.filter(r=>r.kind==='Prep'&&running(r)).sort((a,b)=>b.updatedAt.localeCompare(a.updatedAt))[0]?.id??'')
  const first=wanted&&rowOf(wanted)?.kind==='Prep'?wanted:''
  if(first)show(first)
  else{if(host.entry())host.follow();draw()}

  // Spells are only needed for reading, so they come after the page.
  const spells=[...await category('spells'),...rows.filter(r=>r.kind==='Homebrew').map(custom).filter(x=>x.group==='spells')]
  if(!root.isConnected)return
  for(const x of spells){lore.set('spells:'+x.title.toLowerCase(),x);byId.set(x.id,x)}
  $('#war-spells').innerHTML=spells.map(x=>`<option value="${e(x.title)}">`).join('')
  if(session&&page.dataset.view==='fight')dress(page.querySelector('.war-text .creature'))
}
