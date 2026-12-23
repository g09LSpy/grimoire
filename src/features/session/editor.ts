// The evening: preparing it and writing the recap in Sessions, and playing it on the Campaign page.
import type {Context} from '../../core/context.ts'
import {entry,revise} from '../../core/journal.ts'
import type {VaultRecord as Row} from '../../sync/vault.ts'
import {bridge} from '../characters/tracker-bridge.ts'
import {officialGoods} from '../campaign/lists.ts'
import {citations} from '../campaign/references.ts'
import type {Hero} from '../combat/model.ts'
import {roll,type Rolled,type Source} from '../tables/roll.ts'
import {ruleTables,tableLibrary} from '../tables/sources.ts'
import {openDesk,type Change,type Desk} from './desk.ts'
import {live} from './live.ts'
import type {Scene} from './parts.ts'
import {noSession,plannerView,type View} from './planner-view.ts'
import * as P from './plan.ts'
import {readiness} from './prepare-view.ts'
import {tonightView} from './tonight-view.ts'

// Where the DM was, for as long as the app runs.
const place={vault:'',id:'',view:'prepare' as View,table:''}
const reason=(err:unknown)=>err instanceof Error?err.message:String(err)

function write(row:Row,name:string,text:string):Row{
  if(name==='*body')return row.body===text?row:P.record(row,{},{body:text})
  if(name==='*title')return !text.trim()||row.title===text.trim()?row:P.record(row,{},{title:P.oneLine(text)})
  const [kind,at]=name.split('|')
  if(at===undefined)return P.setField(row,name,text)
  // A line that was emptied is still there until the DM leaves it.
  if(!text.trim())return row
  const put=<T extends {text:string}>(list:T[])=>list.map((x,i)=>i===Number(at)?{...x,text:P.oneLine(text)}:x)
  return kind==='secret'?P.setSecrets(row,put):P.setEvents(row,put)
}
/** The session a visit to the Sessions tab opens. */
function chosen(ctx:Context):Row|undefined{
  const {records}=ctx,find=(id?:string)=>records.find(r=>r.id===id&&r.kind==='Sessions')
  const [asked,view]=ctx.focus.split('|')
  if(place.vault!==bridge.vault())Object.assign(place,{vault:bridge.vault(),id:'',view:'prepare'})
  const wanted=find(asked)??find(ctx.entry())??find(place.id),row=wanted??P.tonight(records)??P.lastSession(records)
  if(row&&(asked||row.id!==place.id))place.view=view==='recap'||!asked&&P.stageOf(row)==='Finished'?'recap':'prepare'
  place.id=row?.id??''
  return row
}

export function mountEvening(root:HTMLElement,ctx:Context,where:'Campaign'|'Sessions'){
  const row=where==='Campaign'?P.tonight(ctx.records):chosen(ctx)
  root.className='evening'
  root.dataset.stage=row?P.stageOf(row):'none'
  live.refresh=undefined
  if(!row)root.innerHTML=noSession(where)
  let desk:Desk|undefined,heroes:Map<string,Hero>|undefined,rolled:Rolled|undefined,goods:string[]=[],rules:Source[]=[]
  let undo:{text:string,change:Change}|undefined,saving=''
  const id=row?.id??''
  const rows=()=>desk?.rows()??ctx.records
  const scene=():Scene=>({row:rows().find(r=>r.id===id)!,rows:rows(),heroes,typed:name=>desk?.typed(name),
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
  let pressed=false,late=false
  function draw(){
    if(!root.isConnected||!row)return
    // A button may not move away between the press and the click.
    if(pressed){late=true;return}
    late=false
    const s=scene()
    if(!s.row){root.innerHTML='<p class="empty">This session is gone.</p>';return}
    const active=document.activeElement as HTMLInputElement|null,inside=active&&root.contains(active)?active:null
    const spot=inside&&spotOf(inside),range=inside&&'selectionStart' in inside&&inside.type!=='date'&&inside.type!=='checkbox'?[inside.selectionStart,inside.selectionEnd]:undefined
    const typed=new Map(drafts().map(x=>[formKey(x)+x.name,x.value])),folds=new Map([...root.querySelectorAll<HTMLDetailsElement>('[data-fold]')].map(d=>[d.dataset.fold,d.open]))
    root.dataset.stage=P.stageOf(s.row)
    root.innerHTML=(where==='Campaign'?tonightView(s):plannerView(s,place.view))+`<div class="saving"><span role="status"></span></div>`
    for(const x of drafts())x.value=typed.get(formKey(x)+x.name)??''
    for(const d of root.querySelectorAll<HTMLDetailsElement>('[data-fold]'))d.open=folds.get(d.dataset.fold)??d.open
    status()
    const back=spot?root.querySelector<HTMLInputElement>(spot):null
    back?.focus({preventScroll:true})
    if(back&&range&&range[0]!==null&&'setSelectionRange' in back)try{back.setSelectionRange(range[0],range[1])}catch{/* Not a field with a cursor. */}
  }
  function status(text=saving){
    saving=text
    const at=root.querySelector('.saving')
    if(!at)return
    at.querySelector('span')!.textContent=undo?undo.text:text
    at.querySelector('button')?.remove()
    if(!undo)return
    const b=document.createElement('button')
    Object.assign(b,{type:'button',className:'quiet',textContent:'Put it back'})
    b.dataset.eve='undo'
    at.append(b)
  }
  const told=(state:'waiting'|'saved'|'failed',text='')=>{
    status(state==='waiting'?'Saving…':state==='saved'?'Saved':'Not saved yet. '+text)
    const ready=root.querySelector('.ready')
    if(state==='saved'&&ready&&!root.querySelector('.ready :focus'))ready.innerHTML=readiness(scene())
  }

  // ---- Changes
  const own=(change:(r:Row)=>Row):Change=>({id,change})
  async function save(changes:Change[],added?:Row[],back?:typeof undo){
    undo=undefined
    await desk!.save(changes,added)
    undo=back
    draw()
  }
  const titled=(rid:string)=>rows().find(r=>r.id===rid)?.title??'It'
  const take=(rid:string)=>{
    const before=rows().find(r=>r.id===id)!.fields.relations
    return save([own(r=>P.unplan(r,rid))],undefined,{text:titled(rid)+' is no longer part of this session.',change:own(r=>P.record(r,{relations:before}))})
  }
  /** Leaves for another page, or draws all of this one, because its frame shows the session too. */
  const leaveFor=async(tab:string)=>{await desk?.flush();ctx.go(tab)}
  async function begin(){
    const other=rows().find(r=>r.kind==='Sessions'&&r.id!==id&&P.inPlay(r))
    if(other)throw Error('“'+other.title+'” is still in play. Finish it first, under Recap in Sessions.')
    await desk!.save([own(r=>P.begin(r))])
    await leaveFor('Campaign')
  }
  async function another(from?:Row){
    const waiting=rows().filter(r=>r.kind==='Sessions'&&r.id!==from?.id&&P.stageOf(r)==='Planning'),target=waiting.length?P.tonight(waiting)!:P.nextSession(rows(),'',from)
    // A session that is planned already takes over what this one left.
    const changes=waiting.length&&from?[{id:target.id,change:(r:Row)=>P.carryOver(r,from,rows())}]:[]
    if(desk)await desk.save(changes,waiting.length?[]:[target])
    else await bridge.saveRows(changes,waiting.length?[]:[target])
    Object.assign(place,{vault:bridge.vault(),id:target.id,view:'prepare'})
    ctx.follow()
    ctx.go('Sessions')
  }
  function choose(next:string,view?:View){
    const r=rows().find(x=>x.id===next)
    if(!r)return
    place.id=next
    place.view=view??(P.stageOf(r)==='Finished'?'recap':'prepare')
    ctx.follow(next)
    return leaveFor('Sessions')
  }
  async function add(group:P.Group,title:string){
    const name=P.oneLine(title),kinds=P.groups[group],same=rows().find(r=>kinds.includes(r.kind)&&!r.fields.done&&r.title.trim().toLowerCase()===name.toLowerCase())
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
    const cut=key.indexOf('|'),group=key.slice(0,cut) as P.Group,rid=key.slice(cut+1),at=Number(key)
    switch(op){
      case 'new':return another()
      case 'next':return another(scene().row)
      case 'begin':return begin()
      case 'finish':await desk!.save([own(r=>P.finish(r))]);return leaveFor('Sessions')
      case 'view':place.view=key as View;await desk!.flush();undo=undefined;draw();break
      case 'open-recap':return choose(key,'recap')
      case 'undo':{const back=undo;if(back)await save([back.change]);break}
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
        const [change,list]=op==='no-secret'?[P.setSecrets,P.secretsOf(scene().row)]:[P.setEvents,P.eventsOf(scene().row)] as any,was=list[at]
        if(!was)break
        await save([own(r=>change(r,(all:unknown[])=>all.filter((_,i)=>i!==at)))],undefined,{text:'“'+was.text.slice(0,60)+'” was removed.',
          change:own(r=>change(r,(all:unknown[])=>[...all.slice(0,at),was,...all.slice(at)]))})
        break
      }
      case 'roll-start':{
        const r=draws('Strong start')
        await save([own(x=>P.setField(x,'Strong start',[P.field(x,'Strong start').trim(),r.text].filter(Boolean).join('\n\n')))]);break
      }
      case 'roll-name':{
        const input=root.querySelector<HTMLInputElement>('form[data-key="people"] input')!
        input.value=['Given name','Family name'].map(t=>draws(t).text).join(' ')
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
        const before=(desk!.typed('*body')??scene().row.body)
        await save([own(r=>P.record(r,{},{body:P.compose(r,rows())}))],undefined,before.trim()?{text:'The recap was replaced.',change:own(r=>P.record(r,{},{body:before}))}:undefined);break
      }
      case 'recap-add':await save([own(r=>P.record(r,{},{body:r.body.trimEnd()+'\n\n'+P.compose(r,rows())}))]);break
    }
  }
  function submit(form:HTMLFormElement){
    const input=form.querySelector<HTMLInputElement>('input,textarea')!,text=input.value.trim()
    if(!text)return
    input.value=''
    const lines=text.split(/\r?\n/).map(P.oneLine).filter(Boolean)
    const work=()=>form.dataset.form==='jot'?save([own(r=>P.jot(r,text))]):
      form.dataset.form==='secret'?save([own(r=>P.setSecrets(r,list=>[...list,...lines.map(t=>({text:t.replace(/^[-*•]\s+/,''),told:false}))]))]):
      form.dataset.form==='event'?save([own(r=>P.setEvents(r,list=>[...list,...lines.map(t=>({at:'',text:t}))]))]):add(form.dataset.key as P.Group,text)
    const key=formKey(form)
    guard(()=>work().catch(err=>{
      // Nothing that was typed may get lost.
      const now=key&&root.querySelector<HTMLInputElement>(key+' :is(input,textarea)')
      if(now&&!now.value)now.value=text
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
    if(el.dataset.field)desk!.type(el.dataset.field,el.value)
  }
  root.onchange=ev=>{
    const el=ev.target as HTMLInputElement,{tick,key='',field,pick}=el.dataset
    if(pick==='table')place.table=el.value
    if(pick==='session')guard(()=>choose(el.value))
    if(field){
      const [kind,at]=field.split('|')
      if(at!==undefined&&!el.value.trim())guard(()=>act('no-'+kind,at),field)
      else if(field==='*title'&&!el.value.trim())el.value=scene().row.title
      else desk!.type(field,el.value)
    }
    if(!tick)return
    const on=el.checked,change:Change=tick==='scene'?{id:key,change:r=>revise(r,{fields:{...r.fields,done:on}})}:
      tick==='here'?own(r=>P.setAbsent(r,key,!on)):own(r=>P.setSecrets(r,list=>list.map((x,i)=>i===Number(key)?{...x,told:on}:x)))
    guard(()=>save([change]).catch(err=>{if(el.isConnected)el.checked=!on;throw err}))
  }
  root.onpointerdown=()=>{pressed=true}
  const released=()=>{
    if(!root.isConnected){for(const type of ['pointerup','pointercancel'])document.removeEventListener(type,released);return}
    // The click comes right after this.
    pressed=false
    if(late)setTimeout(()=>{if(late)draw()})
  }
  for(const type of ['pointerup','pointercancel'])document.addEventListener(type,released)

  desk=openDesk(id,ctx.records,write,told)
  place.table||=tableLibrary(rows()).sources[0]?.id??''
  draw()
  live.refresh=()=>{
    if(!root.isConnected)return false
    desk!.reload().then(draw).catch(report)
    return true
  }
  if(where==='Sessions'){
    const usual=P.tonight(ctx.records)??P.lastSession(ctx.records)
    ctx.follow(id===usual?.id?undefined:id)
    ctx.onReturn(next=>{const to=next??usual?.id;if(to&&to!==id){place.id=to;ctx.focus='';ctx.go('Sessions')}return true})
    officialGoods().then(all=>{goods=[...all.values()].map(x=>x.title);draw()}).catch(()=>{})
  }else{
    party().catch(()=>{})
    ruleTables().then(list=>{rules=list;draw()}).catch(()=>{})
  }
  async function party(){
    if(!ctx.records.some(r=>r.kind==='Characters'))return
    const [{castOf},{registerHomebrew}]=await Promise.all([import('../combat/cast.ts'),import('../characters/homebrew.ts')])
    await registerHomebrew(ctx.records)
    heroes=castOf(rows()).heroes
    draw()
  }
}
