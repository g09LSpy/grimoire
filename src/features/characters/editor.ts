// Entry point of the Characters tab: opens the roster and the builder and wires their events.
import {escape as e} from '../../core/journal.ts'
import type {VaultRecord as Row} from '../../sync/vault.ts'
import {blank,exportJson,heroRecord,importJson,read} from './draft.ts'
import {heroFromEntry} from './convert.ts'
import {loadCatalog} from './lists.ts'
import {randomize,saveProblem,warnings} from './build.ts'
import {newBuilder} from './state.ts'
import {applyAction,applyInput} from './changes.ts'
import {button,strip} from './ui.ts'
import {rosterView} from './roster.ts'
import {steps,tabs} from './steps/index.ts'
import {totals} from './steps/abilities.ts'
import {bindSpells} from './steps/spells.ts'
import {portraitAllowed,shrinkPortrait} from './portrait.ts'

type Host={
  save:(r:Row)=>Promise<void>,dirty:(flag:boolean)=>void,show:(r:Row)=>void,
  notify:(s:string)=>void,download:(b:Blob,n:string)=>void
}

export function mount(root:HTMLElement,rows:Row[],host:Host){
  root.className='heroes stack'
  const b=newBuilder(rows)
  let dirty=false,saving=false
  const change=()=>{dirty=true;host.dirty(true)}
  const byId=(id:string)=>rows.find(r=>r.id===id)

  function party(){
    b.existing=undefined;b.mode='';dirty=false;host.dirty(false)
    root.innerHTML=rosterView(rows)
    const file=root.querySelector<HTMLInputElement>('#hero-file')!
    file.onchange=async()=>{
      try{
        const chosen=file.files?.[0]
        if(!chosen)return
        if(chosen.size>2e6)throw Error('Use a character JSON under 2 MB.')
        await start('advanced',undefined,importJson(await chosen.text()))
      }catch(err){host.notify(String(err))}
    }
  }

  async function start(which:string,r?:Row,imported?:any){
    root.inert=true
    try{
      b.data=await loadCatalog(rows)
      if(!root.isConnected)return
      b.existing=r;b.title=r?.title||imported?.title||'';b.body=r?.body||String(imported?.body||'')
      b.hero=imported?.hero||(r?.fields.hero?read(r.fields.hero):blank())
      if(!r?.fields.hero&&!imported)b.hero=heroFromEntry(r)
      b.locks.clear();b.mode=which;b.tab=which==='open'&&r?.fields.hero?tabs.sheet:tabs.identity
      b.nextClass=b.hero.levels.at(-1)!
      b.formula='4d6dl1';b.low=b.high=0
      if(which==='quick'){randomize(b);change()}
      if(imported)change()
      draw()
    }finally{root.inert=false}
  }

  function refresh(){
    root.querySelector('#numbers')!.innerHTML=strip(b.hero)
    root.querySelector('#warnings')!.innerHTML=warnings(b.hero,b.title,b.data)
      .map(s=>'<p class="hero-note">'+e(s)+'</p>').join('')
    const box=root.querySelector('#totals')
    if(box)box.innerHTML=totals(b.hero)
  }

  const banner=()=>'<section class="hero-banner"><h2>'+e(b.title||'New character')+'</h2><div class="actions">'+
    button('back',dirty?'Discard changes':'Company ledger')+button('save','Save character','primary')+
    '</div><div id="numbers"></div></section>'

  const tabBar=()=>'<div class="hero-tabs">'+
    steps.map(([name],i)=>button('tab:'+i,name,i===b.tab?'active':'')).join('')+'</div>'

  const pager=()=>'<div class="actions">'+(b.tab?button('tab:'+(b.tab-1),'Previous'):'')+
    (b.tab<tabs.sheet?button('tab:'+(b.tab+1),'Next · '+steps[b.tab+1][0],'primary'):button('save','Save character','primary'))+
    '</div>'

  function draw(){
    const [name,view]=steps[b.tab]
    root.innerHTML=banner()+tabBar()+'<section class="panel stack"><h3>'+e(name)+'</h3>'+view(b)+
      '<div role="status" id="warnings"></div>'+pager()+'</section>'
    refresh()
    bindPortrait()
    if(b.tab===tabs.spells)bindSpells(root,b,change)
  }

  function bindPortrait(){
    const upload=root.querySelector<HTMLInputElement>('#hero-portrait')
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
    const problem=saveProblem(b.hero,b.title)
    if(problem){b.tab=problem.tab;draw();throw Error(problem.message)}
    const converting=b.existing&&!b.existing.fields.hero
    if(converting&&!confirm('Convert this entry to a character sheet? Original fields will be kept in the vault. '+
      'Check the level, ability scores and HP before continuing.'))return
    const row=heroRecord(b)
    saving=true;root.inert=true
    try{await host.save(row)}finally{saving=false;root.inert=false}
  }

  const field=(k:string)=>root.querySelector<HTMLInputElement>('[data-h="'+k+'"]')?.value.trim()||''

  async function act(key:string){
    const [op,arg]=key.split(':')
    if(saving)return
    switch(op){
      case 'guided':case 'quick':case 'advanced':return start(op)
      case 'open':case 'edit':return start(op,byId(arg))
      case 'notes':return host.show(byId(arg)!)
      case 'import':return root.querySelector<HTMLInputElement>('#hero-file')!.click()
      case 'back':if(!dirty||confirm('Discard unsaved character changes?'))party();return
      case 'tab':b.tab=+arg;draw();root.scrollIntoView({block:'start'});return
      case 'print':window.print();return
      case 'export':return host.download(new Blob([exportJson(b)],{type:'application/json'}),'Grimoire-character.json')
      case 'dice':b.formula=arg;draw();return
      case 'save':return save()
      default:
        if(!applyAction(b,op,arg,field))return
        change();draw()
    }
  }

  root.oninput=ev=>{
    const el=ev.target as HTMLInputElement,key=el.dataset.h
    if(!key||saving)return
    const {changed,redraw}=applyInput(b,key,el.value,el.checked)
    if(changed)change()
    if(key==='name')root.querySelector('h2')!.textContent=b.title||'New character'
    if(redraw==='draw')draw()
    else if(redraw==='refresh')refresh()
  }
  root.onclick=ev=>{
    const key=(ev.target as Element).closest<HTMLElement>('[data-hero]')?.dataset.hero
    if(key)act(key).catch(err=>host.notify(err instanceof Error?err.message:String(err)))
  }
  party()
}
