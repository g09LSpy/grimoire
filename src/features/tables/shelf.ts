// The random tables in Prep: find one, roll it with one tap, and note the result for tonight.
import type {Context} from '../../core/context.ts'
import {entry,escape as e} from '../../core/journal.ts'
import type {VaultRecord as Row} from '../../sync/vault.ts'
import {icon} from '../../ui/components.ts'
import {bridge} from '../characters/tracker-bridge.ts'
import {steps} from '../session/parts.ts'
import {noteDown} from '../session/note.ts'
import {stageOf} from '../session/plan.ts'
import {readLines,roll,type Origin,type Rolled,type Source} from './roll.ts'
import {ruleTables,tableLibrary} from './sources.ts'
import {parts} from './starter.ts'

const headings:[Origin,string][]=[['Yours','Your tables'],['Homebrew','Your homebrew'],['Starter','Comes with Grimoire'],['Rule book','From the rule book']]
// For as long as the app runs.
const memory={vault:'',query:'',chosen:'',results:[] as {id:string,rolled:Rolled}[],/** The page is drawn again after a copy, and the keyboard was on the result. */ focus:false}
const button=(op:string,label:string,key='',cls='',name='')=>`<button type="button" class="${cls}" data-roll="${op}" data-key="${e(key)}"${name?` aria-label="${e(name)}" title="${e(name)}"`:''}>${label}</button>`

export function searchTables(sources:Source[],query:string){
  const words=query.toLowerCase().split(/\s+/).filter(Boolean)
  // The small tables that others are made of only show up when they are asked for.
  return sources.filter(s=>words.length||!parts.has(s.id)).filter(s=>{
    const text=[s.title,s.about,s.origin,s.body].join(' ').toLowerCase()
    return words.every(w=>text.includes(w))
  })
}
const size=(s:Source)=>s.table?s.table.dice??'':(n=>n===1?'made of others':n+' lines')(readLines(s.body??'').length)
function result(rows:Row[],source?:Source){
  const [now,...before]=memory.results
  if(!now)return `<div class="cast"><p class="empty">Pick a table to roll on it.</p></div>`
  return `<div class="cast"><p class="eyebrow">${e(now.rolled.title)}</p><p class="answer">${e(now.rolled.text||'Nothing')}</p>${steps(now.rolled)}
    <div class="actions">${button('again',icon('dice')+'Roll again',now.id,'primary')}${button('note','Note for tonight',now.id)}${source?.origin==='Yours'?`<button type="button" data-action="edit" data-id="${e(source.id)}">Edit this table</button>`:source?.origin==='Homebrew'?`<button type="button" data-action="reference" data-id="Rules|${e(source.id)}">Open in Rules</button>`:source?.body?button('copy','Make it yours',now.id):source?`<button type="button" data-action="reference" data-id="Rules|${e(source.id)}">Open in Rules</button>`:''}</div>
    ${before.length?`<details class="earlier"><summary>Earlier rolls</summary><ol class="log">${before.map(x=>`<li><small>${e(x.rolled.title)}</small> <span>${e(x.rolled.text)}</span></li>`).join('')}</ol></details>`:''}</div>`
}

export function mountTables(root:HTMLElement,ctx:Context){
  if(memory.vault!==bridge.vault())Object.assign(memory,{vault:bridge.vault(),query:'',chosen:'',results:[]})
  let rows=ctx.records,rules:Source[]=[]
  const all=()=>[...tableLibrary(rows).sources,...rules],find=(id:string)=>all().find(s=>s.id===id)
  root.className='tables-page'
  root.innerHTML=`<div class="tables-list"><div class="toolbar"><label class="find"><span class="sr">Find a table</span>${icon('search')}<input type="search" name="table-query" placeholder="Find a table: tavern, weather, trinket" autocomplete="off" value="${e(memory.query)}"></label><button type="button" data-action="new" data-id="Tables">${icon('plus')}New table</button></div><div class="tables-found"></div></div><div class="tables-result" aria-live="polite"></div>`
  const list=root.querySelector<HTMLElement>('.tables-found')!,out=root.querySelector<HTMLElement>('.tables-result')!
  function drawList(){
    const found=searchTables(all(),memory.query)
    list.innerHTML=headings.map(([origin,title])=>{
      const group=found.filter(s=>s.origin===origin)
      if(!group.length)return origin==='Yours'&&!memory.query?`<section><h3>${title}</h3><p class="empty">None yet. Write one choice per line, or take one of the tables below and make it yours.</p></section>`:''
      return `<section><h3>${title}</h3><ul class="dice-list">${group.map(s=>`<li>${button('roll',`${icon('dice')}<span><strong>${e(s.title)}</strong><small>${e([s.about,size(s)].filter(Boolean).join(' · '))}</small></span>`,s.id,s.id===memory.chosen?'chosen':'')}</li>`).join('')}</ul></section>`
    }).join('')||'<p class="empty">No table has these words.</p>'
  }
  const drawResult=()=>{const focus=(document.activeElement as HTMLElement|null)?.dataset?.roll,inside=out.contains(document.activeElement);out.innerHTML=result(rows,find(memory.results[0]?.id??''));if(inside&&focus)out.querySelector<HTMLElement>(`[data-roll="${focus}"]`)?.focus()}
  function rollOn(id:string){
    const source=find(id)
    if(!source)return
    memory.results=[{id,rolled:roll(source,tableLibrary(rows).library)},...memory.results].slice(0,12)
    memory.chosen=id
    list.querySelectorAll<HTMLElement>('[data-roll]').forEach(b=>b.classList.toggle('chosen',b.dataset.key===id))
    drawResult()
    // On a phone the result stands above the list, perhaps out of sight.
    if(out.getBoundingClientRect().top<0)out.scrollIntoView({block:'start'})
  }
  let busy=false
  async function act(op:string,id:string){
    if(op==='roll'||op==='again')return rollOn(id)
    if(op==='note'){
      const {rolled}=memory.results[0],noted=await noteDown(rolled.title+': '+rolled.text)
      rows=noted.rows
      ctx.notify('Noted in '+noted.session.title+(stageOf(noted.session)==='Planning'?', which has not begun yet':''))
    }
    if(op==='copy'){
      const source=find(id)!,own=entry('Tables',source.title,source.body)
      memory.chosen=own.id
      memory.results[0].id=own.id
      memory.query=''
      memory.focus=true
      await ctx.save([own])
      ctx.notify('“'+source.title+'” is yours now, and takes the place of the other one everywhere.')
    }
  }
  root.onclick=ev=>{
    const b=(ev.target as Element).closest<HTMLElement>('[data-roll]')
    if(!b||busy)return
    ev.stopPropagation()
    busy=true
    act(b.dataset.roll!,b.dataset.key??'').catch(err=>ctx.notify(err instanceof Error?err.message:String(err))).finally(()=>{busy=false})
  }
  root.querySelector('input')!.oninput=ev=>{memory.query=(ev.target as HTMLInputElement).value;drawList()}
  drawList()
  drawResult()
  if(memory.focus)out.querySelector<HTMLElement>('[data-roll=again]')?.focus({preventScroll:true})
  memory.focus=false
  ruleTables().then(found=>{if(root.isConnected){rules=found;drawList();drawResult()}}).catch(()=>{})
}
