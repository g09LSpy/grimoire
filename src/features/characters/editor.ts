// The Characters chapter: the company at a glance, the page of one character, a new level, and the builder.
import {escape as e} from '../../core/journal.ts'
import type {Asset,VaultRecord as Row} from '../../sync/vault.ts'
import {blank,exportJson,heroRecord,importJson,read} from './draft.ts'
import {heroFromEntry} from './convert.ts'
import {isWorkbenchSheet,rebuild} from './rebuild.ts'
import {loadCatalog,type Catalog} from './lists.ts'
import {randomize,saveProblem,warnings} from './build.ts'
import {classFacts,derive} from './engine.ts'
import {newBuilder} from './state.ts'
import {applyAction,applyInput} from './changes.ts'
import {button,strip} from './ui.ts'
import {bindRoster,opener,rosterRows,rosterView} from './roster.ts'
import {bindTable} from './table.ts'
import {bridge} from './tracker-bridge.ts'
import {closedPanel,leftovers} from './tracker-panel.ts'
import {dropNote,recoverTrackers,useNote,type Note} from './tracker-session.ts'
import {steps,tabs} from './steps/index.ts'
import {totals} from './steps/abilities.ts'
import {carried} from './steps/equipment.ts'
import {bindSpells} from './steps/spells.ts'
import {portraitAllowed,shrinkPortrait} from './portrait.ts'
import {choices,openChoices} from './choices.ts'
import {adoptWritten,keepWounds,pick,reconcile} from './growth.ts'
import {changes,companyView,frame,type Panel,type View} from './company-view.ts'
import {hookFields,hooksView,isHook,setHook,today,type HookKey} from './hooks-view.ts'
import {award,memberOf,partyRows,rested,restFor,rollFor,setParty,unrested,withParty,type Slept} from './overview.ts'
import {numbers as numbersOf,pageView} from './page-view.ts'
import {changeList,gainText,levelView,raised,riseFrom,setRoll,typedProblem,type Rise} from './level-view.ts'
import {faceIn,ownFace} from '../pictures/own.ts'
import {chooseFace} from '../people/faces.ts'
import {giveFace} from '../people/record.ts'
import type {Draft as Person} from '../people/generate.ts'
import {draftOf,keepDraft,patiently} from '../session/note.ts'

type Host={
  save:(r:Row,added?:Asset[])=>Promise<void>,dirty:(flag:boolean)=>void,show:(r:Row)=>void,
  notify:(s:string)=>void,download:(b:Blob,n:string)=>void,
  /** The character in the address, so that reload and Back work. */
  entry:()=>string|undefined,follow:(id?:string)=>void,onReturn:(show:(id?:string)=>boolean)=>void
}

// For as long as the app runs: which part was open, and the page to show after a save has redrawn the app.
const memory={view:'party' as View,arrive:'',scroll:0,/** The day that a tap on the spotlight replaced. */ lit:new Map<string,string>()}
/** What was typed and not kept yet, each with the words that stood there when the typing began. */
type Typed=Partial<Record<HookKey,{now:string,was:string}>>
const typedDraft=(id:string):Typed|undefined=>{
  try{const kept=draftOf('hooks/'+id);return kept?JSON.parse(kept):undefined}catch{return undefined}
}
const typedHooks=(id:string)=>{
  const kept=typedDraft(id)
  return kept&&Object.fromEntries(Object.entries(kept).map(([k,x])=>[k,x.now])) as Partial<Record<HookKey,string>>
}

export function mount(root:HTMLElement,rows:Row[],host:Host){
  root.className='heroes stack'
  const b=newBuilder(rows)
  let dirty=false,saving=false,outdated:Note[]=[],panel:Panel={},editing='',rise:Rise|undefined
  /** What the party had before its rest. */
  let before:Slept[]=[]
  const change=()=>{dirty=true;host.dirty(true)}
  const clean=()=>{dirty=false;host.dirty(false)}
  const byId=(id:string)=>rows.find(r=>r.id===id)
  const $=<T extends HTMLElement=HTMLElement>(s:string)=>root.querySelector<T>(s)
  const report=(err:unknown)=>host.notify(err instanceof Error?err.message:String(err))
  // Tracker changes save without a redraw, so this copy of the entries has to follow.
  const update=(next:Row[])=>{rows=b.rows=next}
  const table=bindTable(root,b,{update,notify:host.notify,numbers})
  let library:Promise<Catalog>|undefined
  const catalog=()=>library??=loadCatalog(rows).catch(err=>{library=undefined;throw err})

  function numbers(){
    const box=$('#numbers')
    if(!box)return
    const m=b.mode==='page'&&b.existing?memberOf(b.existing):undefined
    box.innerHTML=m?numbersOf(m):strip(b.hero)
  }

  /** The button to come back to after a save, which takes the focus away. */
  let resume=''
  // ---- Drawing. What the DM had open, chosen or half typed stays where it was.
  function swap(html:string,top=false){
    const was=document.activeElement as HTMLInputElement|null,held=was&&root.contains(was)?was:undefined
    const open=new Set([...root.querySelectorAll<HTMLDetailsElement>('details[data-open][open]')].map(d=>d.dataset.open))
    const shut=new Set([...root.querySelectorAll<HTMLDetailsElement>('details[data-open]:not([open])')].map(d=>d.dataset.open))
    const key=held&&(['hero','h','pick','rise','rest','healed'] as const).find(k=>held.dataset[k]!==undefined)
    const alike=()=>[...root.querySelectorAll<HTMLElement>(`[data-${key}]`)].filter(x=>x.dataset[key!]===held!.dataset[key!])
    // "Save character" stands above and below: the focus returns to the same one.
    const at=key?alike().indexOf(held!):-1,part=held?.matches('summary')?held.closest<HTMLElement>('[data-open]')?.dataset.open:undefined
    const y=window.scrollY
    root.style.minHeight=root.offsetHeight+'px'
    root.innerHTML=html
    if(!top)for(const d of root.querySelectorAll<HTMLDetailsElement>('details[data-open]')){
      // A choice that is made folds away by itself.
      if(open.has(d.dataset.open)&&!d.dataset.open!.startsWith('choice/'))d.open=true
      else if(shut.has(d.dataset.open)&&d.classList.contains('open-choice'))d.open=false
    }
    root.style.minHeight=''
    if(!top)window.scrollTo(0,y)
    if(!held&&resume&&!top)[...root.querySelectorAll<HTMLElement>('[data-hero]')].find(x=>x.dataset.hero===resume)?.focus({preventScroll:true})
    resume=''
    if(!held||top)return
    const again=key?alike()[at]??alike()[0]:held.id?$('#'+CSS.escape(held.id))??undefined:
      part?[...root.querySelectorAll<HTMLElement>('[data-open]')].find(x=>x.dataset.open===part)?.querySelector<HTMLElement>('summary')??undefined:undefined
    const near=held.dataset.hero?.startsWith('pick:')?$('.open-choice summary')??$('#choices summary'):undefined
    // A choice that is made folds up, and leads on to the next one.
    const folded=again?.closest('details:not([open])')
    const to=folded&&!again!.matches('summary')?$('.open-choice summary')??folded.querySelector<HTMLElement>('summary'):again??near
    to?.focus({preventScroll:true})
    if(to===again&&again instanceof HTMLInputElement&&held.selectionStart!==null&&again.selectionStart!==null)again.setSelectionRange(held.selectionStart,held.selectionEnd)
  }
  const heading=()=>$('h2[tabindex]')?.focus({preventScroll:true})
  /** Where the chapter begins, below the painting. */
  const start_=()=>{const bar=document.querySelector('.bar')?.getBoundingClientRect().height??0;window.scrollTo(0,Math.min(window.scrollY,root.getBoundingClientRect().top+window.scrollY-bar-8))}

  // ---- The company
  function company(top=false){
    table.close()
    b.existing=undefined;b.mode='';rise=undefined;clean()
    root.dataset.view=memory.view
    const party=partyRows(rows),counts={party:party.length,all:rosterRows(rows).length}
    const body=memory.view==='hooks'?hooksView(rows,editing,typedHooks):memory.view==='ledger'?rosterView(rows):companyView(rows,b.data,panel,opener)
    swap(leftovers(outdated,rows)+frame(memory.view,counts,body)+(memory.view==='ledger'?'':'<input hidden type="file" id="hero-file" accept=".json,application/json">'),top)
    if(memory.view==='ledger')bindRoster(root,rows)
    const file=$<HTMLInputElement>('#hero-file')!
    file.onchange=async()=>{
      try{
        const chosen=file.files?.[0]
        if(!chosen)return
        if(chosen.size>2e6)throw Error('Use a character JSON under 2 MB.')
        await start('advanced',undefined,importJson(await chosen.text()))
      }catch(err){report(err)}finally{file.value=''}
    }
    // The first drawing does not wait for the rules. The choices that are still open come a moment later.
    if(!b.data&&memory.view==='party'&&party.some(r=>r.fields.hero))catalog().then(data=>{
      b.data=data
      if(root.isConnected&&!b.mode&&!panel.rest&&!panel.xp&&party.some(r=>{const m=memberOf(r);return m&&openChoices(m.hero,data).length}))company()
    }).catch(report)
  }
  function go(view:View){
    memory.view=view;panel={};editing='';before=[]
    host.follow()
    company()
  }

  /** Saves changes of several characters at once, without a redraw of the app. */
  async function keep(list:{id:string,change:(r:Row)=>Row}[],message=''){
    const at=(document.activeElement as HTMLElement|null)?.dataset?.hero
    root.inert=true;saving=true
    try{
      update(await patiently(()=>bridge.saveRows(list)))
      if(message)host.notify(message)
    }finally{root.inert=false;saving=false;resume=at??''}
  }
  const members=()=>partyRows(rows).map(memberOf).filter(m=>m!==undefined)

  async function party(op:string){
    const night=panel.rest
    switch(op){
      case 'party-short':case 'party-long':
        panel={rest:{kind:op==='party-short'?'short':'long',spend:{},healed:{}}};company();heading();return
      case 'party-xp':panel={xp:true};company();$('#xp-amount')?.focus();return
      case 'party-cancel':panel={};company();return
      case 'party-roll':
        if(!night)return
        if(!Object.values(night.spend).some(s=>Object.values(s).some(Boolean)))return host.notify('Choose how many Hit Dice each of them spends.')
        night.rolled??={}
        for(const m of members()){
          const id=m.row.id
          // A total from dice rolled at the table stays as it was typed.
          if(!Object.values(night.spend[id]??{}).some(Boolean)||night.healed[id]&&!night.rolled[id])continue
          night.healed[id]=rollFor(m,night.spend[id]);night.rolled[id]=true
        }
        return company()
      case 'party-apply':{
        if(!night)return
        const going=members().filter(m=>!restFor(m,night).problem),waiting=going.filter(m=>Object.values(night.spend[m.row.id]??{}).some(Boolean)&&!night.healed[m.row.id])
        if(waiting.length)return host.notify('Roll the Hit Dice of '+waiting.map(m=>m.row.title).join(' and ')+' first, or type what they regain.')
        if(!going.length)return host.notify('Nobody can rest: a rest needs at least 1 Hit Point to start.')
        const was=going.map(m=>({id:m.row.id,was:m.t}))
        await keep(going.map(m=>({id:m.row.id,change:r=>rested(r,night)})),going.length===1?going[0].row.title+' has rested':'The party has rested')
        before=was.flatMap(x=>{const m=memberOf(byId(x.id)!);return m?[{...x,after:m.t}]:[]})
        panel={undo:night.kind==='short'?'Short Rest':'Long Rest'}
        resume='party-undo'
        return company()
      }
      case 'party-undo':{
        const busy:string[]=[]
        await keep(before.map(x=>({id:x.id,change:r=>{const back=unrested(r,x);if(back===r)busy.push(r.title);return back}})))
        host.notify(busy.length?'Something changed since the rest for '+[...new Set(busy)].join(' and ')+', so that stays as it is':'The rest is undone')
        before=[];panel={};resume='party-short'
        return company()
      }
      default:{
        const n=Math.trunc(Number($<HTMLInputElement>('#xp-amount')?.value)),who=members()
        if(!(n>0))return host.notify('Type the number of points first.')
        const each=op==='party-share'?Math.floor(n/who.length):n
        if(!each)return host.notify('That is less than one point each.')
        await keep(who.map(m=>({id:m.row.id,change:r=>award(r,each)})),each.toLocaleString('en')+' XP for each of them')
        panel={};resume='party-xp'
        company()
      }
    }
  }

  // ---- One character
  /** A sheet that cannot be read still has a page, which leads to its history. */
  const readable=(r:Row)=>{try{return read(r.fields.hero)}catch{return blank()}}
  async function page(id:string){
    const r=byId(id)
    if(!r?.fields.hero)return company()
    root.inert=true
    try{
      b.data=await catalog()
      await recovery
      if(!root.isConnected)return
      const now=byId(id)
      if(!now)return company()
      if(!b.mode)memory.scroll=window.scrollY
      Object.assign(b,{existing:now,title:now.title,body:now.body,hero:readable(now),notes:[],panel:closedPanel(),mode:'page'})
      rise=undefined;panel={};editing='';clean()
      host.follow(id)
      if(memberOf(now))table.open()
      else table.close()
      root.dataset.view='page'
      swap(pageView(b),true)
      start_()
    }catch(err){report(err)}finally{root.inert=false}
    heading()
  }

  // ---- A new level
  function drawRise(top=false){
    root.dataset.view='rise'
    swap(levelView(b,rise!),top)
    bindSpellList()
    stillOpen()
    if(top){start_();heading()}
  }
  function bindSpellList(){
    const box=$('#spellbook')
    if(box)bindSpells(root,b,()=>{change();stillOpen()})
  }
  function stillOpen(){
    const box=$('#left-open')
    if(!box)return
    const n=openChoices(b.hero,b.data).length
    box.textContent=n?(n===1?'One choice is':n+' choices are')+' still open. You can make them later too.':''
  }
  async function levelUp(id:string){
    if(b.mode!=='page'||b.existing?.id!==id)await page(id)
    if(b.mode!=='page')return
    // Hit Points lost a moment ago belong to the sheet that grows.
    if(!await bridge.settle())return
    const now=byId(id)!
    if(!memberOf(now))return
    if(read(now.fields.hero).levels.length>=20)return host.notify('Level 20 is the last one.')
    table.close()
    b.existing=now;b.hero=read(now.fields.hero);b.mode='level'
    rise=riseFrom(b.hero)
    b.hero=raised(rise,b.data)
    drawRise(true)
  }
  function risen(op:string,arg:string){
    const r=rise!
    change()
    if(op==='rise-free'){
      // The number written by hand goes, before and after the level, so the gain shows what the level is worth.
      for(const c of [r.base,b.hero]){
        const max=derive(c).hp
        delete c.overrides[arg]
        if(arg==='hp')keepWounds(c,max)
      }
      return drawRise()
    }
    if(op==='rise-class'){
      const klass=decodeURIComponent(arg)
      if(!klass||klass===r.klass)return
      r.klass=klass;r.rolled=0;r.typed=0
      if(r.mode==='Roll')r.mode='Average'
      b.hero=raised(r,b.data)
    }else{
      r.mode=arg as Rise['mode']
      if(r.mode==='Roll')r.rolled=1+Math.floor(Math.random()*(classFacts(r.klass)?.die??8))
      setRoll(b.hero,r)
    }
    drawRise()
    if(op==='rise-hp'&&arg==='Typed')$('[data-rise=typed]')?.focus()
  }

  // ---- The builder
  async function start(which:string,r?:Row,imported?:any,tab?:number){
    root.inert=true
    try{
      b.data=await catalog()
      // What an earlier visit left behind is saved first, so the sheet opens with it.
      await recovery
      if(!root.isConnected)return
      if(!b.mode)memory.scroll=window.scrollY
      r=r&&byId(r.id)
      b.existing=r;b.title=r?.title||imported?.title||'';b.body=r?.body||String(imported?.body||'')
      b.hero=imported?.hero||(r?.fields.hero?read(r.fields.hero):blank())
      b.notes=[];b.panel=closedPanel();rise=undefined;panel={};editing=''
      if(!r?.fields.hero&&!imported)await fromEntry(r)
      if(!root.isConnected)return
      reconcile(b.hero,b.data)
      table.open()
      b.locks.clear();b.mode=which;b.tab=tab??tabs.identity
      b.nextClass=b.hero.levels.at(-1)!;b.hpMode='Average'
      b.formula='4d6dl1';b.low=b.high=0
      clean()
      if(which==='quick'){randomize(b);change()}
      if(imported)change()
      draw(true)
    }finally{root.inert=false}
    heading()
  }

  async function fromEntry(r?:Row){
    if(!r||!isWorkbenchSheet(r)){b.hero=heroFromEntry(r);return}
    const made=rebuild(r,b.data)
    b.hero=made.hero;b.body=made.body;b.notes=made.notes
    const picture=bridge.picture(r.imageId)
    // A picture the browser cannot read stays on the entry as it is.
    if(picture)b.hero.portrait=await shrinkPortrait(picture as File).catch(()=>'')
  }

  const rebuilt=()=>b.notes.length&&!b.existing?.fields.hero?'<section class="hero-note" id="rebuilt"><h3>Rebuilt from the workbench</h3>'+
    '<p>Every original field stays on the entry. Check these points, then save the character.</p><ul>'+
    b.notes.map(n=>'<li>'+e(n)+'</li>').join('')+'</ul></section>':''

  function refresh(){
    numbers()
    const back=$('[data-hero=back]')
    if(back)back.textContent=backWords()
    $('#warnings')!.innerHTML=warnings(b.hero,b.title,b.data)
      .map(s=>'<p class="hero-note">'+e(s)+'</p>').join('')
    const box=$('#totals')
    if(box)box.innerHTML=totals(b.hero)
    const shield=$('#carried')
    if(shield)shield.textContent=carried(b.hero)
  }

  const backWords=()=>dirty?'Discard changes':b.existing?.fields.hero?'Back to the page':'The company'
  const banner=()=>'<section class="hero-banner"><h2 tabindex="-1">'+e(b.title||'New character')+'</h2><div class="actions">'+
    button('back',backWords())+button('save','Save character','primary')+
    '</div><div id="numbers"></div></section>'

  const tabBar=()=>'<div class="hero-tabs">'+
    steps.map(([name],i)=>button('tab:'+i,name,i===b.tab?'active':'')).join('')+'</div>'

  const pager=()=>'<div class="actions">'+(b.tab?button('tab:'+(b.tab-1),'Previous'):'')+
    (b.tab<tabs.sheet?button('tab:'+(b.tab+1),'Next · '+steps[b.tab+1][0],'primary'):button('save','Save character','primary'))+
    '</div>'

  function draw(top=false){
    const [name,view]=steps[b.tab]
    adoptWritten(b.hero,b.data)
    root.dataset.view='builder'
    swap(banner()+rebuilt()+tabBar()+'<section class="panel stack"><h3>'+e(name)+'</h3>'+view(b)+
      '<div role="status" id="warnings"></div>'+pager()+'</section>',top)
    refresh()
    bindPortrait()
    if(b.tab===tabs.spells)bindSpells(root,b,()=>{change();refresh()})
    if(top){start_();heading()}
  }

  function bindPortrait(){
    const upload=$<HTMLInputElement>('#hero-portrait')
    if(!upload)return
    upload.onchange=async()=>{
      const file=upload.files?.[0]
      if(!file)return
      if(!portraitAllowed(file))return host.notify('Use a PNG or JPEG up to 5 MB.')
      root.inert=true
      try{
        const image=await shrinkPortrait(file)
        if(!root.isConnected)return
        b.hero.portrait=image
        change();draw()
      }catch{host.notify('Could not decode this portrait.')}finally{root.inert=false}
    }
  }

  async function save(){
    if(rise&&b.mode==='level'&&typedProblem(rise)){$('[data-rise=typed]')?.focus();throw Error(typedProblem(rise))}
    const problem=b.mode==='level'?undefined:saveProblem(b.hero,b.title)
    if(problem){b.tab=problem.tab;draw();throw Error(problem.message)}
    const converting=b.existing&&!b.existing.fields.hero
    if(converting&&!confirm('Convert this entry to a character sheet? Original fields will be kept in the vault. '+
      'Check the level, ability scores and HP before continuing.'))return
    await store(heroRecord(b))
  }
  /** Saves one entry. The app is drawn again and this chapter opens on its page. */
  async function store(row:Row,added:Asset[]=[]){
    saving=true;root.inert=true;memory.arrive=row.id
    try{await host.save(row,added)}catch(err){memory.arrive='';throw err}finally{saving=false;root.inert=false}
  }

  async function decide(op:string,key:string){
    const note=outdated.find(n=>n.key===decodeURIComponent(key))
    if(!note)return
    if(op==='use-note')update(await useNote(note))
    else dropNote(note)
    outdated=outdated.filter(n=>n!==note)
    company()
  }

  function portrait(){
    const r=b.existing!,h=b.hero
    // The small portrait inside a sheet has no name, but it can be taken away too.
    const now=faceIn(r)||((r.fields.hero as {portrait?:string}).portrait?ownFace('sheet'):'')
    const who={values:{species:h.species,who:'',age:'',face:now},trade:''} as unknown as Person
    chooseFace(who,r.title,(face,own)=>{
      const paint=(row:Row)=>{const next=giveFace(row,face);return {...next,fields:{...next.fields,hero:{...next.fields.hero as object,portrait:''}}}}
      const id=r.id
      ;(own?store(paint(byId(id)!),[own]):keep([{id,change:paint}],'Portrait changed').then(()=>page(id))).catch(report)
    })
  }

  const field=(k:string)=>$<HTMLInputElement>('[data-h="'+k+'"]')?.value.trim()||''
  const discard=()=>!dirty||confirm(b.mode==='level'?'Leave without this level?':'Discard unsaved character changes?')

  async function act(key:string){
    if(saving)return
    if(key.startsWith('track:'))return table.act(key.slice(6))
    const [op,...rest]=key.split(':'),arg=rest.join(':')
    if(op.startsWith('party-'))return party(op)
    if(op.startsWith('rise-')&&rise){
      if(op==='rise-save')return save()
      if(op!=='rise-cancel')return risen(op,arg)
      if(discard())return page(b.existing!.id)
      return
    }
    switch(op){
      case 'guided':case 'quick':case 'advanced':return start(op)
      case 'open':case 'show':return byId(arg)?.fields.hero?page(arg):start('open',byId(arg))
      case 'edit':case 'rebuild':return start(op,byId(arg))
      case 'choices':return start('edit',byId(arg),undefined,tabs.levels)
      case 'level-up':return levelUp(arg)
      case 'view':return go(arg as View)
      case 'to-hooks':editing=b.existing!.id;memory.view='hooks';host.follow();company();$('.hook-form textarea')?.focus();return
      case 'hooks':editing=arg;company();$('.hook-form textarea')?.focus();return
      case 'hook-cancel':{
        if(typedHooks(arg)&&!confirm('Throw away what you typed here?'))return
        keepDraft('hooks/'+arg,'')
        editing='';company();$(`[data-hero="hooks:${CSS.escape(arg)}"]`)?.focus({preventScroll:true});return
      }
      case 'light':{
        const now=byId(arg)!,lit=(now.fields.hero as {spotlight?:string}).spotlight===today()
        if(!lit)memory.lit.set(arg,(now.fields.hero as {spotlight?:string}).spotlight??'')
        await keep([{id:arg,change:r=>setHook(r,{spotlight:lit?memory.lit.get(arg)??'':today()})}])
        return company()
      }
      case 'company':{
        const on=!withParty(byId(arg)!)
        await keep([{id:arg,change:r=>setParty(r,on)}],on?'Travels with the party':'No longer with the party')
        return page(arg)
      }
      case 'face':return portrait()
      case 'notes':return host.show(byId(arg)!)
      case 'use-note':case 'drop-note':return decide(op,arg)
      case 'import':return $<HTMLInputElement>('#hero-file')!.click()
      case 'back':
        if(!discard())return
        if(b.mode!=='page'&&b.existing?.fields.hero)return page(b.existing.id)
        {
          const from=b.existing?.id
          host.follow();company(true)
          window.scrollTo(0,memory.scroll)
          ;($(`[data-hero="open:${CSS.escape(from??'')}"]`)??$('.company-tabs [aria-current]'))?.focus({preventScroll:true})
        }
        return
      case 'tab':b.tab=+arg;draw(true);return
      case 'print':window.print();return
      case 'export':return host.download(new Blob([exportJson(b)],{type:'application/json'}),'Grimoire-character.json')
      case 'dice':b.formula=arg;draw();return
      case 'save':return save()
      default:
        if(!applyAction(b,op,arg,field))return
        change()
        if(b.mode==='level')drawRise()
        else draw()
    }
  }

  /** A name typed or picked from a long list. */
  function typedPick(el:HTMLInputElement,done=false){
    const x=choices(b.hero,b.data).find(x=>x.id===el.dataset.pick),wanted=el.value.trim().toLowerCase()
    const found=x?.from().find(p=>p.toLowerCase()===wanted)
    if(!x||!wanted)return
    if(!found){if(done)host.notify('"'+el.value.trim()+'" is not in this list. Pick one of the names it offers.');return}
    pick(b.hero,b.data,x,found)
    change()
    if(b.mode==='level')drawRise()
    else draw()
  }
  function restInput(el:HTMLInputElement){
    const n=Math.max(0,Math.min(el.dataset.rest?+el.max:99999,Math.trunc(+el.value||0))),night=panel.rest!
    const [id,die]=(el.dataset.rest??el.dataset.healed!).split('|')
    if(die){
      night.spend[id]={...night.spend[id],[die]:n}
      // Another number of dice asks for another roll.
      if(night.rolled?.[id]){
        night.healed[id]=0;night.rolled[id]=false
        root.querySelector<HTMLInputElement>(`[data-healed="${CSS.escape(id)}"]`)!.value='0'
      }
    }else{night.healed[id]=n;(night.rolled??={})[id]=false}
    const m=memberOf(byId(id)!)
    if(m)root.querySelector(`[data-changes="${CSS.escape(id)}"]`)!.innerHTML=changes(restFor(m,night))
  }

  // Someone who types "Ro" in a list means Rogue. A redraw after the R would make the o a search of its own, so typing
  // in a list counts once it pauses, or when the DM goes on to something else. Never between pressing and releasing the
  // pointer: a redraw there takes the button away before it is clicked.
  let keyed=-Infinity,pressed=false,waiting:{el:HTMLInputElement,run:()=>void,timer:number}|undefined
  const due=()=>{if(!pressed)settle()}
  function wait(el:HTMLInputElement,run:()=>void,ms:number){
    if(waiting&&waiting.el!==el)settle()
    if(waiting)clearTimeout(waiting.timer)
    waiting={el,run,timer:window.setTimeout(due,ms)}
  }
  function settle(){
    if(!waiting)return
    const {run,timer}=waiting
    clearTimeout(timer);waiting=undefined
    if(root.isConnected)run()
  }
  root.onpointerdown=()=>{
    pressed=true
    const up=()=>{
      pressed=false
      removeEventListener('pointerup',up,true);removeEventListener('pointercancel',up,true)
      setTimeout(due)
    }
    addEventListener('pointerup',up,true);addEventListener('pointercancel',up,true)
  }
  root.addEventListener('focusout',ev=>{
    if(waiting?.el!==ev.target||pressed)return
    // Outside this chapter waits a link that may leave it. Inside, the next field gets the focus first and keeps it.
    if(ev.relatedTarget&&root.contains(ev.relatedTarget as Node))setTimeout(due)
    else settle()
  })
  root.onkeydown=ev=>{
    const el=ev.target as HTMLElement
    if(el.tagName==='SELECT')keyed=ev.timeStamp
    if(ev.key!=='Enter')return
    const go=el.id==='xp-amount'?'party-share':el.id==='hp-amount'?'track:damage':''
    if(go){ev.preventDefault();$(`[data-hero="${go}"]`)?.click()}
  }
  root.onchange=ev=>{
    const el=ev.target as HTMLInputElement
    if(!saving&&el.isConnected&&el.dataset.pick!==undefined)wait(el,()=>typedPick(el,true),0)
  }
  root.oninput=ev=>{
    const el=ev.target as HTMLInputElement
    if(saving)return
    if(el.tagName==='SELECT'&&ev.timeStamp-keyed<900){
      // Whoever leaves within that pause is asked first.
      if(b.mode&&b.mode!=='page')change()
      wait(el,()=>taken(el),700)
      return
    }
    // A name picked from the list counts at once, a typed one when it is finished: "Light" may become "Lightning Bolt".
    if(el.dataset.pick!==undefined){
      const how=(ev as InputEvent).inputType
      if(!how||how==='insertReplacementText')typedPick(el)
      return
    }
    taken(el)
    if(waiting&&waiting.el!==el)settle()
  }
  function taken(el:HTMLInputElement){
    const key=el.dataset.h,form=el.closest<HTMLFormElement>('form[data-hooks]')
    if(form){
      const id=form.dataset.hooks!,typed=typedValues(form,id)
      keepDraft('hooks/'+id,Object.keys(typed).length?JSON.stringify(typed):'')
      return
    }
    if(panel.rest&&(el.dataset.rest||el.dataset.healed))return restInput(el)
    if(el.dataset.rise&&rise){
      if(el.dataset.rise==='klass')return el.value?risen('rise-class',encodeURIComponent(el.value)):undefined
      change()
      rise.typed=Math.trunc(+el.value||0)
      setRoll(b.hero,rise)
      $('#gain')!.innerHTML=gainText(b.hero,rise)
      $('#differences')!.innerHTML=changeList(rise,b.hero)
      return
    }
    if(table.input(el)||!key)return
    const {changed,redraw}=applyInput(b,key,el.value,el.checked)
    if(changed)change()
    if(key==='name')$('h2')!.textContent=b.title||'New character'
    if(redraw==='draw')draw()
    else if(redraw==='refresh')refresh()
  }
  const lines=(v:unknown)=>String(v??'').replaceAll('\r\n','\n')
  const written=(id:string,k:string)=>lines((byId(id)?.fields.hero as Record<string,unknown>|undefined)?.[k])
  /** Only the fields that differ from the sheet, so that an old draft cannot put back what was changed elsewhere. */
  function typedValues(form:HTMLFormElement,id:string):Typed{
    const kept=typedDraft(id),out:Typed={}
    for(const [k,v] of new FormData(form))if(isHook(k)&&lines(v)!==written(id,k))out[k]={now:lines(v),was:kept?.[k]?.was??written(id,k)}
    return out
  }
  root.onsubmit=ev=>{
    ev.preventDefault()
    const form=ev.target as HTMLFormElement,id=form.dataset.hooks
    if(!id||saving)return
    const typed=typedValues(form,id),keys=Object.keys(typed) as HookKey[]
    const changed=hookFields.filter(([k])=>typed[k]&&typed[k].was!==written(id,k)).map(([,label])=>label)
    if(changed.length&&!confirm('Changed since you began typing: '+changed.join(', ')+'. Replace it with what stands here?'))return
    const values=Object.fromEntries(keys.map(k=>[k,typed[k]!.now]))
    keep([{id,change:r=>setHook(r,values)}],'Hooks kept').then(()=>{keepDraft('hooks/'+id,'');editing='';company();$(`[data-hero="hooks:${CSS.escape(id)}"]`)?.focus({preventScroll:true})}).catch(report)
  }
  root.onclick=ev=>{
    const key=(ev.target as Element).closest<HTMLElement>('[data-hero]')?.dataset.hero
    if(!key)return
    settle()
    act(key).catch(report)
  }
  host.onReturn(id=>{
    settle()
    if(saving||!discard())return false
    clean()
    // What was changed at the table is saved before the page goes.
    void bridge.leave().then(()=>id&&byId(id)?.fields.hero?page(id):company(true)).catch(report)
    return true
  })

  const first=memory.arrive||host.entry()||''
  memory.arrive=''
  company()
  const recovery=recoverTrackers(rows).then(found=>{
    if(!root.isConnected)return
    outdated=found.outdated
    if(found.rows)update(found.rows)
    if(!b.mode&&(found.rows||outdated.length))company()
  }).catch(report)
  // Changes that wait for a decision are shown before the page they belong to.
  if(first&&byId(first)?.fields.hero)void recovery.then(()=>outdated.length||b.mode||!root.isConnected?undefined:page(first))
}
