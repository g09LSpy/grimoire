// The evening: preparing it and writing the recap in Sessions, and playing it on the Campaign page.
import type {Context} from '../../core/context.ts'
import {entry,revise} from '../../core/journal.ts'
import type {VaultRecord as Row} from '../../sync/vault.ts'
import {bridge} from '../characters/tracker-bridge.ts'
import {officialGoods} from '../campaign/lists.ts'
import {links} from '../campaign/engine.ts'
import {citations} from '../campaign/references.ts'
import type {Hero} from '../combat/model.ts'
import {roll,type Rolled,type Source} from '../tables/roll.ts'
import {ruleTables,tableLibrary} from '../tables/sources.ts'
import {lostWords,openDesk,type Change,type Desk,type Lost} from './desk.ts'
import {live} from './live.ts'
import {draftOf,keepDraft} from './note.ts'
import {known,knownOptions,type Scene} from './parts.ts'
import {noSession,plannerView,type View} from './planner-view.ts'
import * as P from './plan.ts'
import {readiness} from './prepare-view.ts'
import {tonightView} from './tonight-view.ts'

// Where the DM was, for as long as the app runs.
const place={vault:'',id:'',view:'prepare' as View,table:'',/** The page was changed by its own button, so the keyboard goes along. */ focus:false}
const reason=(err:unknown)=>err instanceof Error?err.message:String(err)

const lists:Record<string,P.Lines>={secret:'Secrets and clues',event:'Events'}
// Lines of both lists, by a name of their own. An index would point at the neighbour as soon as a line is gone.
type Named={list:P.Lines,ref:P.Ref}
function write(row:Row,name:string,text:string,named:Map<string,Named>):Row{
  if(name==='*body')return P.setBody(row,text)
  if(name==='*title')return !text.trim()||row.title===text.trim()?row:P.record(row,{},{title:P.oneLine(text)},undefined,{small:false})
  const [kind,key]=name.split('|')
  if(key===undefined)return P.setField(row,name,text)
  const line=named.get(key)
  // A line that was emptied is still there until the DM leaves it.
  return !text.trim()?row:line?P.putLine(row,line.list,line.ref,{text}):P.addLines(row,lists[kind],[text])
}
/** The session a visit to the Sessions tab opens. */
function chosen(ctx:Context):Row|undefined{
  const {records}=ctx,find=(id?:string)=>records.find(r=>r.id===id&&r.kind==='Sessions')
  const [asked,view]=ctx.focus.split('|')
  if(place.vault!==bridge.vault())Object.assign(place,{vault:bridge.vault(),id:'',view:'prepare'})
  const wanted=find(asked)??find(ctx.entry()??'')??find(place.id),row=wanted??P.tonight(records)??P.lastSession(records)
  if(row&&(asked||row.id!==place.id))place.view=view==='recap'||!asked&&P.stageOf(row)==='Finished'?'recap':'prepare'
  place.id=row?.id??''
  return row
}

const mounted=new WeakMap<HTMLElement,()=>void>()
export function mountEvening(root:HTMLElement,ctx:Context,where:'Campaign'|'Sessions'){
  mounted.get(root)?.()
  const row=where==='Campaign'?P.tonight(ctx.records):chosen(ctx)
  root.className='evening'
  root.dataset.stage=row?P.stageOf(row):'none'
  live.refresh=undefined
  if(!row)root.innerHTML=noSession(where)
  let desk:Desk|undefined,heroes:Map<string,Hero>|undefined,rolled:Rolled|undefined,goods:string[]=[],rules:Source[]=[]
  let undo:{text:string,/** Typing here ends the offer. */ field?:string,change:Change}|undefined,saving='',lost:Lost[]=[]
  const id=row?.id??''
  const rows=()=>desk?.rows()??ctx.records
  const named=new Map<string,Named>()
  let names=0
  function tokens(list:P.Lines):string[]{
    const seen=new Map<string,number>(),used=new Set<string>(),r=rows().find(x=>x.id===id)
    return !r?[]:P.linesOf(r,list).map(line=>{
      const nth=seen.get(line.raw)??0
      seen.set(line.raw,nth+1)
      const fits=(all:boolean)=>[...named].find(([key,n])=>n.list===list&&!used.has(key)&&(all?n.ref.raws.includes(line.raw):n.ref.raws[0]===line.raw))?.[0]
      const key=fits(false)??fits(true)??'n'+names++
      if(named.has(key))named.get(key)!.ref.nth=nth
      else named.set(key,{list,ref:{raws:[line.raw],nth}})
      used.add(key)
      return key
    })
  }
  const scene=():Scene=>({row:rows().find(r=>r.id===id)!,rows:rows(),heroes,typed:name=>desk?.typed(name),tokens,lost,
    tables:[...tableLibrary(rows()).sources,...rules],table:place.table||'',rolled,goods})
  const report=(err:unknown)=>ctx.notify(reason(err))

  // ---- Drawing, without losing what is typed, unfolded or in focus
  const formKey=(el:Element)=>{const f=el.closest<HTMLElement>('form[data-form]');return f&&`form[data-form="${f.dataset.form}"]${f.dataset.key?`[data-key="${f.dataset.key}"]`:''}`}
  const drafts=()=>[...root.querySelectorAll<HTMLInputElement>('form[data-form] :is(input,textarea)')]
  const quote=(s='')=>CSS.escape(s)
  function spotOf(el:HTMLElement):string|undefined{
    const {eve,key,tick,field,pick}=el.dataset
    if(eve)return `[data-eve="${eve}"][data-key="${quote(key)}"]`
    if(tick)return `[data-tick="${tick}"][data-key="${quote(key)}"]`
    if(field)return `[data-field="${quote(field)}"]`
    if(pick)return `[data-pick="${pick}"]`
    if(el.dataset.action)return `[data-action="${el.dataset.action}"][data-id="${quote(el.dataset.id)}"]`
    const form=formKey(el)
    return form?form+' '+((el as HTMLInputElement).name?`[name="${(el as HTMLInputElement).name}"]`:'button:not([data-eve])'):undefined
  }
  const draftKey=(el:Element)=>id+'/'+formKey(el)
  // Where the keyboard goes when what it was on is gone: the other arrow, the way back, or the heading of that part.
  function instead(spot:string,part?:string){
    const {op,key}=/^\[data-eve="(?<op>[\w-]+)"\]\[data-key="(?<key>.*)"\]$/.exec(spot)?.groups??{}
    const other=op==='up'?'down':op==='down'?'up':''
    return (other?root.querySelector<HTMLElement>(`[data-eve="${other}"][data-key="${key}"]`):null)??root.querySelector<HTMLElement>('.saving button')??
      (part?root.querySelector<HTMLElement>(`[data-part="${part}"] h2`):null)??root.querySelector<HTMLElement>('.eve-bar')
  }
  let pressed=false,late=false
  function draw(){
    if(!root.isConnected||!row)return
    // A button may not move away between the press and the click.
    if(pressed){late=true;return}
    late=false
    const s=scene()
    if(!s.row){root.innerHTML='<p class="empty">This session is gone.</p>';return}
    const active=document.activeElement as HTMLInputElement|null,inside=active&&root.contains(active)?active:null
    const part=inside?.closest<HTMLElement>('[data-part]')?.dataset.part,spot=inside&&spotOf(inside),range=inside&&'selectionStart' in inside&&inside.type!=='date'&&inside.type!=='checkbox'?[inside.selectionStart,inside.selectionEnd]:undefined
    const typed=new Map(drafts().map(x=>[formKey(x)+x.name,x.value])),folds=new Map([...root.querySelectorAll<HTMLDetailsElement>('[data-fold]')].map(d=>[d.dataset.fold,d.open]))
    root.dataset.stage=P.stageOf(s.row)
    root.innerHTML=(where==='Campaign'?tonightView(s):plannerView(s,place.view))+`<div class="saving"><span role="status"></span></div>`
    for(const x of drafts())x.value=typed.get(formKey(x)+x.name)??draftOf(draftKey(x))
    for(const d of root.querySelectorAll<HTMLDetailsElement>('[data-fold]'))d.open=folds.get(d.dataset.fold)??d.open
    status()
    const back=(spot?root.querySelector(spot)??instead(spot,part):null) as HTMLInputElement|null
    back?.focus({preventScroll:true})
    if(back?.matches(spot!)&&range&&range[0]!==null&&'setSelectionRange' in back)try{back.setSelectionRange(range[0],range[1])}catch{/* Not a field with a cursor. */}
  }
  function status(text=saving){
    saving=text
    const at=root.querySelector('.saving')
    if(!at)return
    at.querySelector('span')!.textContent=undo?undo.text:text
    // The button stays the same one. Leaving a field may not take it away under the mouse.
    const old=at.querySelector('button')
    if(!undo)old?.remove()
    else if(!old)at.insertAdjacentHTML('beforeend','<button type="button" class="quiet" data-eve="undo" data-key="">Put it back</button>')
  }
  const told=(state:'waiting'|'saved'|'failed',text='')=>{
    status(state==='waiting'?'Saving…':state==='saved'?'Saved':'Not saved yet. '+text)
    const ready=root.querySelector('.ready')
    if(state==='saved'&&ready&&!root.querySelector('.ready :focus'))ready.innerHTML=readiness(scene())
    // The list of all sessions below shows the title too.
    if(state==='saved')for(const x of document.querySelectorAll(`#chapter [data-action=open][data-id="${CSS.escape(id)}"] strong`))x.textContent=titled(id)
  }

  // ---- Changes
  const own=(change:(r:Row)=>Row):Change=>({id,change})
  async function save(changes:Change[],added?:Row[],back?:typeof undo){
    // A way back that failed is still there to be tried again.
    await desk!.save(changes,added)
    undo=back
    draw()
  }
  const titled=(rid:string)=>rows().find(r=>r.id===rid)?.title??'It'
  const take=(rid:string)=>{
    let before:unknown
    const others=P.otherRoles(scene().row,rid)
    return save([own(r=>{before=r.fields.relations;return P.unplan(r,rid)})],undefined,{change:own(r=>P.record(r,{relations:before})),
      text:titled(rid)+' is no longer part of this session'+(others.length?', nor linked as '+others.join(', '):'')+'.'})
  }
  /** Leaves for another page, or draws all of this one, because its frame shows the session too. */
  const leaveFor=async(tab:string)=>{await desk?.flush();ctx.go(tab)}
  async function begin(){
    const other=rows().find(r=>r.kind==='Sessions'&&r.id!==id&&P.inPlay(r))
    if(other)throw Error('“'+other.title+'” is still in play. Finish it first, under Recap in Sessions.')
    await desk!.save([own(r=>P.begin(r))])
    place.focus=true
    await leaveFor('Campaign')
  }
  async function another(open?:Row){
    // Only the latest session leaves something for the next one.
    const last=P.lastSession(rows()),from=open&&(open.id===last?.id||P.inPlay(open))?open:last
    const waiting=rows().filter(r=>r.kind==='Sessions'&&r.id!==from?.id&&P.stageOf(r)==='Planning'),target=waiting.length?P.tonight(waiting)!:P.nextSession(rows(),'',from)
    // A session that is planned already takes over what this one left.
    const changes=waiting.length&&from?[{id:target.id,change:(r:Row)=>P.carryOver(r,from,rows())}]:[]
    if(desk)await desk.save(changes,waiting.length?[]:[target])
    else await bridge.saveRows(changes,waiting.length?[]:[target])
    Object.assign(place,{vault:bridge.vault(),id:target.id,view:'prepare',focus:true})
    ctx.follow()
    ctx.go('Sessions')
  }
  /** Another session in the same place, without drawing the rest of the app. */
  async function choose(next:string,view?:View,returned=false){
    const r=rows().find(x=>x.id===next)
    if(!r)return
    const held=document.activeElement?.matches('[data-pick="session"]')
    await desk?.close()
    if(!root.isConnected)return
    ctx.records=rows()
    ctx.focus=next+(view?'|'+view:'')
    if(!returned)place.focus=!held
    mountEvening(root,ctx,where)
    ctx.focus=''
    if(held)root.querySelector<HTMLElement>('[data-pick="session"]')?.focus({preventScroll:true})
  }
  async function add(group:P.Group,title:string){
    const name=P.oneLine(title),kinds=P.groups[group],same=rows().find(r=>kinds.includes(r.kind)&&(group!=='fights'||P.isEncounter(r))&&!r.fields.done&&r.title.trim().toLowerCase()===name.toLowerCase())
    if(same&&links(scene().row).some(l=>l.id===same.id)){ctx.notify('“'+same.title+'” is part of this session already.');return}
    if(same)return save([own(r=>P.plan(r,same.id))])
    if(group==='rewards'){
      const found=[...await officialGoods()].find(([,x])=>x.title.toLowerCase()===name.toLowerCase())
      if(found)return save([own(r=>citations(r).some(c=>c.id===found[0])?r:P.record(r,{citations:[...(r.fields.citations as unknown[]|undefined??[]),{id:found[0],title:found[1].title}]}))])
      // Coins and favours are no entries. They go into the text.
      return save([own(r=>P.setField(r,'Rewards',[P.field(r,'Rewards').trim(),name].filter(Boolean).join('\n')))])
    }
    const made=entry(kinds[0]==='Quests'?'Threads':kinds[0],name,'',group==='fights'?{foes:[]}:{})
    return save([own(r=>P.plan(r,made.id))],[made])
  }
  const draws=(title:string)=>{
    const {library}=tableLibrary(rows()),source=library.title(title)
    if(!source)throw Error('The table “'+title+'” is gone.')
    return roll(source,library)
  }
  async function act(op:string,key:string){
    const cut=key.indexOf('|'),group=key.slice(0,cut) as P.Group,rid=key.slice(cut+1)
    switch(op){
      case 'new':return another()
      case 'next':return another(scene().row)
      case 'begin':return begin()
      case 'finish':await desk!.save([own(r=>P.finish(r))]);place.focus=true;return leaveFor('Sessions')
      case 'view':place.view=key as View;await desk!.flush();undo=undefined;draw();break
      case 'open-recap':return choose(key,'recap')
      case 'undo':if(undo)await save([undo.change]);break
      case 'jump':{
        const part=root.querySelector(`[data-part="${key}"]`)
        part?.scrollIntoView({block:'start'})
        part?.querySelector('h2')?.focus({preventScroll:true})
        break
      }
      case 'up':case 'down':await save([own(r=>P.shift(r,rows(),group,rid,op==='up'?-1:1))]);break
      case 'unplan':await take(rid);break
      case 'uncite':{
        const before=scene().row.fields.citations
        await save([own(r=>P.record(r,{citations:citations(r).filter(c=>c.id!==key)}))],undefined,{text:'The item was removed.',change:own(r=>P.record(r,{citations:before}))});break
      }
      case 'no-secret':case 'no-event':{
        const list:P.Lines=op==='no-secret'?'Secrets and clues':'Events',line=named.get(key)
        if(!line)break
        // What the line says when it goes, words typed a moment ago included.
        let gone:P.Line|undefined
        const words=(P.find(scene().row,list,line.ref)?.text??'').slice(0,60)
        await save([own(r=>{gone=P.find(r,list,line.ref);return gone?P.cutLine(r,list,gone):r})],undefined,
          {text:'“'+words+'” was removed.',change:own(r=>gone?P.pasteLine(r,list,gone):r)})
        break
      }
      case 'words-use':case 'words-drop':{
        const x=lost[Number(key)]
        if(!x)break
        if(op==='words-use'){
          const [kind,line]=x.name.split('|'),ref={raws:x.raws??[],nth:0}
          await desk!.save([own(r=>line===undefined?write(r,kind,x.text,named):P.putLine(r,lists[kind],ref,{text:x.text}))])
        }
        lost=lost.filter(y=>y!==x)
        desk!.lose(lost)
        draw();break
      }
      case 'roll-start':{
        const r=draws('Strong start')
        await save([own(x=>P.setField(x,'Strong start',[P.field(x,'Strong start').trim(),r.text].filter(Boolean).join('\n\n')))]);break
      }
      case 'roll-name':{
        const input=root.querySelector<HTMLInputElement>('form[data-key="people"] input')!
        input.value=['Given name','Family name'].map(t=>draws(t).text).join(' ')
        keepDraft(draftKey(input),input.value)
        input.focus();break
      }
      case 'roll':{
        const pick=root.querySelector<HTMLSelectElement>('[data-pick="table"]')!,{sources,library}=tableLibrary(rows())
        const source=[...sources,...rules].find(t=>t.id===pick.value)
        if(!source)break
        place.table=source.id
        rolled=roll(source,library);draw();break
      }
      case 'note-roll':if(rolled){const line=rolled.title+': '+rolled.text;await save([own(r=>P.jot(r,line))]);ctx.notify('Noted down')}break
      case 'recap-new':{
        const before=desk!.typed('*body')??scene().row.body
        // The words before stay in the history of the entry as well.
        await save([own(r=>P.record(r,{},{body:P.compose(r,rows())},undefined,{small:false,whole:!!before.trim()}))],undefined,
          before.trim()?{text:'The recap was replaced.',field:'*body',change:own(r=>P.setBody(r,before))}:undefined);break
      }
      case 'recap-add':await save([own(r=>P.setBody(r,r.body.trimEnd()+'\n\n'+P.compose(r,rows())))]);break
    }
  }
  function submit(form:HTMLFormElement){
    const input=form.querySelector<HTMLInputElement>('input,textarea')!,text=input.value.trim()
    if(!text)return
    input.value=''
    keepDraft(draftKey(input),'')
    const lines=text.split(/\r?\n/).map(P.oneLine).filter(Boolean)
    const work=()=>form.dataset.form==='jot'?save([own(r=>P.jot(r,text))]):
      form.dataset.form==='secret'?save([own(r=>P.addLines(r,'Secrets and clues',lines))]):
      form.dataset.form==='event'?save([own(r=>P.addLines(r,'Events',lines))]):add(form.dataset.key as P.Group,text)
    const key=formKey(form),draft=draftKey(form)
    guard(()=>work().catch(err=>{
      // Nothing that was typed may get lost.
      const now=key&&root.querySelector<HTMLInputElement>(key+' :is(input,textarea)')
      if(now&&!now.value){now.value=text;keepDraft(draft,text)}
      throw err
    }))
  }
  const running=new Set<string>()
  /** A second press of the same button while the first is being saved does nothing. */
  function guard(work:()=>unknown,name=''){
    if(name&&running.has(name))return
    if(name)running.add(name)
    Promise.resolve().then(work).catch(report).finally(()=>running.delete(name))
  }

  // ---- Listening
  root.onclick=ev=>{
    const b=(ev.target as Element).closest<HTMLElement>('[data-eve]')
    if(b)guard(()=>act(b.dataset.eve!,b.dataset.key??''),b.dataset.eve+'|'+b.dataset.key)
  }
  if(!row)return
  root.onsubmit=ev=>{ev.preventDefault();submit(ev.target as HTMLFormElement)}
  root.onkeydown=ev=>{
    const el=ev.target as HTMLElement
    if(ev.key!=='Enter'||ev.shiftKey||ev.isComposing||el.tagName!=='TEXTAREA')return
    const form=el.closest('form')
    if(form){ev.preventDefault();form.requestSubmit()}
    else if(el.dataset.field?.includes('|')){
      ev.preventDefault()
      root.querySelector<HTMLElement>(`form[data-form="${el.dataset.field.split('|')[0]}"] textarea`)?.focus()
    }
  }
  root.oninput=ev=>{
    const el=ev.target as HTMLInputElement
    if(el.dataset.field){
      if(undo?.field===el.dataset.field){undo=undefined;status()}
      desk!.type(el.dataset.field,el.value)
      return
    }
    const form=el.closest<HTMLElement>('form[data-form]')
    if(!form)return
    keepDraft(draftKey(el),el.value)
    const offers=form.querySelector('datalist')
    if(offers)offers.innerHTML=knownOptions(known(scene(),form.dataset.key as P.Group,el.value))
  }
  // Several lines pasted into a box for one title become several entries.
  root.onpaste=ev=>{
    const el=ev.target as HTMLInputElement,form=el.closest<HTMLElement>('form[data-form=add]')
    const lines=(ev.clipboardData?.getData('text')??'').split(/\r?\n/).map(t=>P.oneLine(t.replace(/^\s*[-*•]\s+/,''))).filter(Boolean)
    if(!form||el.tagName!=='INPUT'||el.value||lines.length<2)return
    ev.preventDefault()
    guard(async()=>{for(const line of lines)await add(form.dataset.key as P.Group,line)})
  }
  root.onchange=ev=>{
    const el=ev.target as HTMLInputElement,{tick,key='',field,pick}=el.dataset
    if(pick==='table')place.table=el.value
    if(pick==='session')guard(()=>choose(el.value))
    if(field){
      const [kind,at]=field.split('|')
      if(at!==undefined&&!el.value.trim())guard(()=>act('no-'+kind,at),field)
      else if(field==='*title'&&!el.value.trim())el.value=scene().row.title
      else if(el.value!==(desk!.typed(field)??el.defaultValue))desk!.type(field,el.value)
    }
    if(!tick)return
    const on=el.checked,change:Change=tick==='scene'?{id:key,change:r=>revise(r,{fields:{...r.fields,done:on}})}:
      tick==='here'?own(r=>P.setAbsent(r,key,!on)):own(r=>P.putLine(r,'Secrets and clues',named.get(key)!.ref,{told:on}))
    guard(()=>save([change]).catch(err=>{if(el.isConnected)el.checked=!on;throw err}))
  }
  root.onpointerdown=()=>{pressed=true}
  const released=()=>{
    if(!root.isConnected)return stop()
    // The click comes right after this.
    pressed=false
    if(late)setTimeout(()=>{if(late)draw()})
  }
  const stop=()=>{for(const type of ['pointerup','pointercancel'])document.removeEventListener(type,released)}
  mounted.set(root,stop)
  for(const type of ['pointerup','pointercancel'])document.addEventListener(type,released)

  lost=lostWords(id)
  desk=openDesk(id,ctx.records,(r,name,text)=>write(r,name,text,named),told,name=>named.get(name.split('|')[1])?.ref.raws)
  place.table||=tableLibrary(rows()).sources[0]?.id??''
  draw()
  if(place.focus)root.querySelector<HTMLElement>('.eve-bar')?.focus({preventScroll:true})
  place.focus=false
  live.refresh=()=>{
    if(!root.isConnected)return false
    desk!.reload().then(draw).catch(report)
    return true
  }
  if(where==='Sessions'){
    const usual=P.tonight(ctx.records)??P.lastSession(ctx.records)
    // Back leads from any other session to the usual one first, and then out of the chapter.
    if(id!==usual?.id)ctx.follow(id)
    else if(ctx.entry())ctx.back()
    ctx.onReturn(next=>{
      const to=next??usual?.id
      if(to&&to!==id)choose(to,undefined,true).catch(report)
      return true
    })
    officialGoods().then(all=>{goods=[...all.values()].map(x=>x.title);draw()}).catch(()=>{})
  }else ruleTables().then(list=>{rules=list;draw()}).catch(()=>{})
  party().catch(()=>{})
  async function party(){
    if(!ctx.records.some(r=>r.kind==='Characters'))return
    const [{castOf},{registerHomebrew}]=await Promise.all([import('../combat/cast.ts'),import('../characters/homebrew.ts')])
    await registerHomebrew(ctx.records)
    heroes=castOf(rows()).heroes
    draw()
  }
}
