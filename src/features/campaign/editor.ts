import type {Context} from '../../core/context.ts'
import type {VaultRecord as Row} from '../../sync/vault.ts'
import {escape as e,markdown,buildIndex,entry} from '../../core/journal.ts'
import {levels,links,validateLinks,recap,dossier} from './engine.ts'
import {bindCombat,combat,combatSummary} from './encounter.ts'
import {tabOf,categories} from '../library/data.ts'

type Citation={title:string,id:string}
function citations(r:Row):Citation[]{
  const refs=r.fields.citations
  return Array.isArray(refs)?refs.filter(x=>typeof x?.id==='string'&&typeof x.title==='string'&&categories.includes(x.id.split('/')[0])):[]
}

const sections:Record<string,string[]>={
  World:['Places','Factions','Events','Lore'],Story:['Story','Arcs','Chapters','Adventures','Scenes','Quests','Threads','Clues'],
  Sessions:['Sessions'],NPCs:['NPCs','Tables'],Notes:['Notes','Guide'],Prep:['Prep','Tables']
}
const story='Date|Objectives|*Secrets|*Branching outcomes|*Consequences|Rewards'
const fields:Record<string,string>={
  Campaign:'Party|Progression',
  NPCs:'Status:Active,Missing,Deceased|Disposition:Ally,Neutral,Hostile|Importance:Minor,Important,Central|Age|Appearance|Personality|Goals|*Secrets|*Background|*Dialogue|Last interaction|Stat block|Equipment',
  Places:'Type:Continent,Country,Kingdom,Region,City,Town,Village,Location,Building,Dungeon,Point of interest|Ruler|Population|Government|Culture|Resources|Trade|*Secrets|*Current events',
  Lore:'Subject:Religion,Deity,Culture,Government,Politics,Trade,History,Resource|Date|*Secrets',
  Factions:'Leadership|Objectives|Influence|Resources|Party reputation|Progress|*Secrets',
  Events:'Date|Status:Unresolved,Resolved,Historical|*Consequences',
  Quests:'Scope:Main,Side|Status:Proposed,Active,Blocked,Failed,Completed|Optional objectives|'+story,
  Sessions:'Date|Stage:Planning,In play,Finished|In-game time|*Preparation checklist|*Secrets and clues|Important rules|Rewards|*Previous recap|*Events|Completed objectives|New quests|Relationship changes|Unresolved consequences|Progression|*Next steps',
  Prep:'Environment|Objectives|*Tactics|Reinforcements|Rewards|*Outcome',
  Notes:'Collection',Guide:'Collection',Tables:'Purpose:Names,Encounters,Other|Next entry',
  Threads:'Status:Unresolved,Resolved|'+story,Clues:'Status:Hidden,Discovered,Revealed|Revelation|'+story
}
for(const k of sections.Story)fields[k]??=story
const templates:Record<string,string>={
  Town:'Local authority|Districts|Current trouble',Tavern:'Host|Patrons|Rumours',Dungeon:'Entrance|Hazards|Discoveries|Exit',
  Wilderness:'Terrain|Signs|Complication',Boss:'Opening move|Phases|Escape',Social:'Wants|Leverage|Concessions',Exploration:'Route|Obstacles|Discovery',
  Witness:'What they saw|What they hide',Merchant:'Stock|Terms|Contacts',Contact:'Favour owed|Leverage|Meeting place',
  Journal:'Events|Questions|Follow-up',Research:'Sources|Findings|Open questions'
}
const options=(a:string[],v='')=>a.map(s=>`<option ${s===v?'selected':''}>${e(s)}</option>`).join('')
const button=(id:string,label:string)=>`<button type="button" id="${id}">${label}</button>`
const open=(r:Row,label=r.title)=>`<button type="button" data-action="open" data-id="${e(r.id)}">${e(label)}</button>`
const q=(id:string)=>document.getElementById(id) as HTMLInputElement
const roleNames=['Related','Parent','Prerequisite','Member of','Located in','Leader','Ally','Enemy','Ruler','Quest giver','Objective','Planned','Appears in','Reward','Stat block','Map','Active arc','Bookmark']
const keys=(r:Row)=>Object.hasOwn(fields,r.kind)?fields[r.kind].split('|'):[]
const name=(s:string)=>s.split(':')[0].replace(/^\*/,'')
const tables=(rows:Row[],purpose:string)=>rows.filter(r=>r.kind==='Tables'&&dossier(r).Purpose===purpose)
function draws(rows:Row[],purpose:string){
  const a=tables(rows,purpose)
  return a.length?`<div class="actions"><select aria-label="${purpose} table" id="table-choice">${a.map(r=>`<option value="${e(r.id)}">${e(r.title)}</option>`).join('')}</select>${button('draw','Draw from table')}</div>`:''
}

export function editExtras(r:Row,rows:Row[]){
  const d=dossier(r),k=r.kind
  if(k==='Campaign'&&!rows.some(x=>x.id===r.id))rows=[]
  const inputs=keys(r).map(s=>{
    const key=name(s),v=d[key]??'',attrs=`data-dossier="${e(key)}"`,choices=s.split(':')[1]
    return `<label class="${s.startsWith('*')?'wide':''}">${e(key)}${choices?`<select ${attrs}>${options(['',...choices.split(',')],v)}</select>`:s.startsWith('*')?`<textarea ${attrs}>${e(v)}</textarea>`:`<input ${attrs} value="${e(v)}">`}</label>`
  }).join('')
  const names=k==='NPCs'?['Witness','Merchant','Contact']:k==='Prep'?Object.keys(templates).slice(0,7):k==='Notes'?['Journal','Research']:[]
  return `<div class="stack" id="dossier">
    ${names.length?`<div class="actions"><select id="template" aria-label="Template">${options(names)}</select>${button('insert-template','Append template')}</div>`:''}
    ${k==='NPCs'?draws(rows,'Names'):k==='Prep'?draws(rows,'Encounters'):''}
    ${k==='Tables'?'<p>Put one choice per line in Description. Draws use a numbered seed and cycle through the entries. Choose Names or Encounters to draw in NPCs or Prep.</p>':''}
    ${k==='Notes'?'<label>Import Markdown or text<input type="file" id="note-file" accept=".md,.txt,.markdown"></label><div class="actions">'+button('heading','Heading')+button('checklist','Checklist')+button('table','Table')+button('preview-note','Preview')+'</div><div class="writing" id="note-preview"></div><small id="draft-state"></small>':''}
    ${k==='Sessions'?`<div class="panel stack"><label>Quick event<input id="log-line" placeholder="Decision, interaction, item or quest change"></label><div class="actions">${button('log-event','Record event')}${button('make-recap','Build recap')}${button('previous','Insert previous recap')}</div><small id="log-status" role="status">Events stay in entry order. Save before closing.</small></div>`:''}
    ${k==='Prep'?combat(r,rows):''}
    <div class="form-grid">${inputs}</div>
    <div class="actions"><label><input id="spotlight" type="checkbox" ${r.fields.spotlight?'checked':''}>Pin on dashboard</label><label><input id="starred" type="checkbox" ${r.fields.starred?'checked':''}>Favourite</label></div>
    <details><summary>Relationships · ${links(r).length}</summary><div class="stack">
    <select aria-label="Relationship" id="relation-role">${options(roleNames)}</select>
    <input id="find-relation" type="search" aria-label="Filter related records" placeholder="Find by name or type">
    <select aria-label="Target record" id="relation-target">${rows.filter(x=>x.id!==r.id).map(x=>`<option value="${e(x.id)}">${e(x.kind)} · ${e(x.title)}</option>`).join('')}</select>
    ${button('link-record','Link record')}${k==='Notes'?button('insert-link','Insert link in text'):''}<div id="relations"></div></div></details>
    <details><summary>Reference links · SRD 5.2.1</summary>
    <div class="stack"><input type="search" id="find-reference" placeholder="Search monsters, spells, equipment or rules" aria-label="Find SRD entry">
    <div id="chosen-refs"></div><div class="actions" id="match-refs"></div></div></details>
    </div>`
}
type Values=Record<string,unknown>
const readers=new WeakMap<HTMLElement,(v:Values)=>void>()
export function bindExtras(r:Row,rows:Row[]){
  const d=q('dossier'),relations=links(r),body=q('body')
  if(!d)return
  const chosen=citations(r),query=q('find-reference'),results=q('match-refs')
  function displayRefs(){
    const box=q('chosen-refs')
    box.innerHTML=chosen.map(x=>`<div class="row">${e(x.title)} <button type="button">Remove</button></div>`).join('')
    box.querySelectorAll('button').forEach((b,i)=>b.onclick=()=>{chosen.splice(i,1);displayRefs()})
  }
  displayRefs()
  query.oninput=async()=>{
    const value=query.value
    results.textContent=''
    if(value.trim().length<2)return
    try{
      const {lookup}=await import('../library/editor.ts')
      const hits=await lookup(value)
      if(!query.isConnected||value!==query.value)return
      results.innerHTML=hits.slice(0,12).map(x=>`<button type="button">+ ${e(x.title)}</button>`).join('')||'No matches.'
      results.querySelectorAll('button').forEach((b,i)=>b.onclick=()=>{
        const {id,title}=hits[i]
        if(!chosen.some(x=>x.id===id))chosen.push({id,title})
        displayRefs()
      })
    }catch{results.textContent='Reference index unavailable.'}
  }
  const field=(s:string)=>d.querySelector<HTMLInputElement>('[data-dossier="'+s+'"]')!
  const append=(line:string)=>{body.value+=(body.value?'\n':'')+line;body.dispatchEvent(new Event('input'))}
  const targets=d.querySelector<HTMLSelectElement>('#relation-target')!
  const candidates=Array.from(targets.options)
  q('find-relation').oninput=()=>{
    const query=q('find-relation').value.toLowerCase()
    targets.replaceChildren(...candidates.filter(o=>o.text.toLowerCase().includes(query)))
  }
  if(q('insert-link'))q('insert-link').onclick=()=>{
    const t=rows.find(x=>x.id===targets.value)
    if(!t)return
    q('link-record').click()
    body.setRangeText('[['+t.title+']]',body.selectionStart!,body.selectionEnd!,'end')
    body.dispatchEvent(new Event('input'))
    body.focus()
  }
  function refresh(){
    targets.closest('details')!.querySelector('summary')!.textContent='Relationships · '+relations.length
    q('relations').innerHTML=relations.map(x=>`<div class="row">${e(x.role)} · ${e(rows.find(t=>t.id===x.id)?.title??'Missing record')}<button type="button">Remove</button></div>`).join('')
    q('relations').querySelectorAll('button').forEach((b,i)=>b.onclick=()=>{relations.splice(i,1);refresh()})
  }
  refresh()
  q('link-record').onclick=()=>{
    const role=q('relation-role').value,id=q('relation-target').value
    if(id&&!relations.some(x=>x.id===id&&x.role===role))relations.push({role,id})
    refresh()
  }
  if(q('insert-template'))q('insert-template').onclick=()=>append(templates[q('template').value].split('|').map(s=>'## '+s+'\n').join('\n'))
  if(q('draw')){
    let i=0
    q('draw').onclick=()=>{
      const t=rows.find(x=>x.id===q('table-choice').value)!
      const choices=t.body.split('\n').map(s=>s.trim()).filter(Boolean)
      if(!choices.length)return
      const seed=Math.abs(Math.trunc(Number(dossier(t)['Next entry'])))||1
      const v=choices[(seed-1+i++)%choices.length]
      if(r.kind==='NPCs')q('title').value=v
      else append(v)
    }
  }
  if(r.kind==='Sessions'){
    const events=field('Events'),status=q('log-status')
    q('log-event').onclick=()=>{
      const line=q('log-line').value.trim()
      if(!line)return
      events.value+=(events.value?'\n':'')+line
      q('log-line').value=''
      status.textContent='Recorded · '+line
    }
    q('make-recap').onclick=()=>{
      const text=recap(events.value)
      if(text&&(!body.value||confirm('Replace the recap with the recorded events?')))body.value=text
      status.textContent=text?'Recap updated above.':'Record an event first.'
    }
    q('previous').onclick=()=>{
      const prior=rows.filter(x=>x.kind==='Sessions'&&x.id!==r.id&&x.body).sort((a,b)=>b.updatedAt.localeCompare(a.updatedAt))[0]
      if(prior)field('Previous recap').value=prior.body
      status.textContent=prior?'Copied from '+prior.title:'No earlier recap found.'
    }
  }
  if(r.kind==='Notes')bindNote(r,rows,append)
  const saveCombat=r.kind==='Prep'?bindCombat(r,rows):undefined
  readers.set(d,values=>{
    validateLinks(r,relations,rows)
    if(chosen.length||r.fields.citations)values.citations=chosen
    if(relations.length||r.fields.relations)values.relations=relations
    for(const key of ['starred','spotlight']){
      if(q(key).checked)values[key]=true
      else delete values[key]
    }
    const details={...dossier(r)}
    for(const s of keys(r))details[name(s)]=field(name(s)).value
    if(r.kind==='Sessions'&&q('log-line').value.trim())throw Error('Record the pending event before saving.')
    if(r.kind==='Quests'){
      if(details.Status==='Completed'&&dossier(r).Status!=='Completed')values.done=true
      if(details.Status!=='Completed'&&dossier(r).Status==='Completed')values.done=false
      if(values.done)details.Status='Completed'
      else if(details.Status==='Completed')details.Status='Active'
    }
    if(keys(r).length)values.dossier=details
    saveCombat?.(values)
  })
}
export function readExtras(r:Row,values:Values,rows:Row[]){
  readers.get(q('dossier'))?.(values)
}

function bindNote(r:Row,rows:Row[],append:(s:string)=>void){
  const body=q('body'),state=q('draft-state')
  q('note-file').onchange=async()=>{
    const file=q('note-file').files?.[0]
    if(!file)return
    if(file.size>2*1024*1024){state.textContent='Choose text under 2 MiB.';return}
    const text=await file.text()
    if(!state.isConnected)return
    append(text)
    if(!q('title').value)q('title').value=file.name
  }
  q('heading').onclick=()=>append('## Heading')
  q('checklist').onclick=()=>append('- [ ] Task')
  q('table').onclick=()=>append('| Name | Value |\n| --- | --- |\n| A | B |')
  q('preview-note').onclick=()=>q('note-preview').innerHTML=markdown(body.value)
  const campaign=rows.find(x=>x.kind==='Campaign')
  if(!campaign)return
  const key='note-draft:'+JSON.stringify([campaign.id,rows.includes(r)?r.id:'new',r.revision])
  try{
    const draft=sessionStorage.getItem(key)
    if(draft&&draft!==body.value){
      state.innerHTML=button('recover-draft','Recover unsaved note text')
      q('recover-draft').onclick=()=>{body.value=draft;state.textContent='Recovered draft'}
    }
    body.oninput=()=>{
      try{sessionStorage.setItem(key,body.value);state.textContent='Text draft saved for this browser session.'}
      catch{state.textContent='Draft storage unavailable. Save before closing.'}
    }
    body.closest('form')?.addEventListener('submit',()=>{
      const dialog=body.closest('dialog')
      dialog?.addEventListener('close',()=>{if(!dialog.open&&sessionStorage.getItem(key)===body.value)sessionStorage.removeItem(key)},{once:true})
    },{once:true})
  }catch{state.textContent='Save manually. Draft storage unavailable.'}
}

export function showExtras(r:Row,rows:Row[]){
  const direct=links(r).map(x=>{
    const t=rows.find(a=>a.id===x.id)
    return t?open(t,x.role+' · '+t.title):'<span class="badge">'+e(x.role)+' · missing record</span>'
  })
  const needle='[['+r.title+']]'
  for(const x of citations(r))direct.push(`<button type="button" data-action="reference" data-id="${tabOf(x.id.split('/')[0])}|${e(x.id)}">SRD · ${e(x.title)}</button>`)
  const refs=rows.filter(t=>t.id!==r.id&&(links(t).some(l=>l.id===r.id)||t.body.includes(needle)||t.notes.some(n=>n.text.includes(needle))||Object.values(dossier(t)).some(v=>typeof v==='string'&&v.includes(needle))))
  const details=keys(r).map(s=>{
    const key=name(s),v=dossier(r)[key]
    return v?`<div><strong>${e(key)}</strong><div class="writing">${markdown(String(v))}</div></div>`:''
  }).join('')
  return (details?`<section class="panel form-grid">${details}</section>`:'')+
    (r.kind==='Prep'?combatSummary(r,rows):'')+
    (direct.length?'<h3>Relationships</h3><div class="actions">'+direct.join('')+'</div>':'')+
    (refs.length?'<h3>Backlinks</h3><div class="actions">'+refs.map(x=>open(x)).join('')+'</div>':'')
}

const fresh=(a:Row,b:Row)=>b.updatedAt.localeCompare(a.updatedAt)
function summary(r:Row){
  const d=dossier(r)
  return [r.kind,d.Date,d.Stage,d.Status,d.Type,d.Collection,d.Disposition,d.Progress,...r.tags].filter(Boolean).join(' · ')
}
function cards(rows:Row[]){
  return rows.map(r=>`<div class="row"><button class="quiet" type="button" data-action="open" data-id="${e(r.id)}"><strong>${r.fields.starred?'★ ':''}${e(r.title)}</strong><small>${e(summary(r))}</small></button><button type="button" data-action="edit" data-id="${e(r.id)}">Edit</button>${r.kind==='Prep'||r.kind==='NPCs'?'<button type="button" data-copy="'+e(r.id)+'">Duplicate</button>':''}</div>`).join('')
}
function dashboard(rows:Row[]){
  const sorted=[...rows].sort(fresh)
  function block(title:string,filter:(r:Row)=>unknown){
    const hits=sorted.filter(filter)
    return hits.length?`<section class="panel"><h3>${e(title)}</h3>${cards(hits.slice(0,4))}</section>`:''
  }
  const party=levels(rows)
  return `<div class="shelf">
    ${party.length?`<section class="panel"><h3>Party levels</h3><p>${party.length} characters · ${party.join(' / ')}</p></section>`:''}
    ${block('Pinned',r=>r.fields.spotlight)}
    ${block('Upcoming',r=>r.kind==='Sessions'&&['Planning','In play'].includes(dossier(r).Stage))}
    ${block('Key figures',r=>r.kind==='NPCs'&&['Important','Central'].includes(dossier(r).Importance))}
    ${block('Unresolved',r=>['Threads','Events'].includes(r.kind)&&!['Resolved','Historical'].includes(dossier(r).Status))}
    ${block('Faction activity',r=>r.kind==='Factions')}
    ${block('Recent notes',r=>r.kind==='Notes')}
  </div>`
}
export function mount(ctx:Context){
  const {root,tab,records}=ctx
  root.onclick=async ev=>{
    const b=(ev.target as Element).closest<HTMLButtonElement>('[data-copy]')
    if(!b)return
    const source=records.find(r=>r.id===b.dataset.copy)
    if(!source)return
    const fields=structuredClone(source.fields)
    delete fields.fight
    delete fields.spotlight
    delete fields.done
    if(source.kind==='Prep')fields.dossier={...dossier(source),Outcome:''}
    const copy=entry(source.kind,source.title+' (copy)',source.body,fields)
    copy.tags=[...source.tags]
    copy.imageId=source.imageId
    b.disabled=true
    try{await ctx.save([copy]);ctx.open(copy.id)}
    catch(err){ctx.notify(String(err));b.disabled=false}
  }
  if(tab==='Campaign'){root.innerHTML=dashboard(records);return}
  const kinds=sections[tab]
  if(!kinds)return
  const entries=records.filter(r=>kinds.includes(r.kind)).sort(fresh)
  const search=buildIndex(entries)
  const timeline=['World','Story','Sessions'].includes(tab)
  const collections=[...new Set(entries.map(r=>dossier(r).Collection).filter(Boolean))]
  root.innerHTML=`<section class="panel stack">
    <div class="actions">${kinds.map(k=>`<button type="button" data-action="new" data-id="${k}">+ ${k}</button>`).join('')}${tab==='Notes'?'<button type="button" data-action="import">Import journal</button>':''}</div>
    <div class="form-grid"><input id="chapter-query" type="search" aria-label="Filter entries" placeholder="Search titles, text, tags and details">
    <select id="chapter-type" aria-label="Entry type">${options(['All entries',...kinds])}</select>
    ${collections.length?`<select id="collection-filter" aria-label="Collection"><option value="">All collections</option>${options(collections)}</select>`:''}
    <select id="chapter-order" aria-label="View">${options(['Recent','Favourites','Pinned',...(timeline?['Timeline']:[])])}</select></div>
    <div id="chapter-rows"></div></section>`
  let limit=40
  const draw=()=>{
    const type=q('chapter-type').value,order=q('chapter-order').value
    let matches=search(q('chapter-query').value,entries.length).filter(x=>type==='All entries'||x.kind===type)
    const collection=q('collection-filter')?.value
    if(collection)matches=matches.filter(x=>dossier(x).Collection===collection)
    if(order==='Timeline'){
      const date=(r:Row)=>String(dossier(r).Date||r.updatedAt)
      matches.sort((a,b)=>date(a).localeCompare(date(b),undefined,{numeric:true}))
    }
    if(order==='Favourites')matches=matches.filter(x=>x.fields.starred)
    if(order==='Pinned')matches=matches.filter(x=>x.fields.spotlight)
    q('chapter-rows').innerHTML=(cards(matches.slice(0,limit))||'<p class="empty">No entries here. Add a record above or change the filters.</p>')+(matches.length>limit?button('more-entries','Show more'):'')
    if(q('more-entries'))q('more-entries').onclick=()=>{limit+=40;draw()}
  }
  for(const id of ['chapter-query','chapter-type','chapter-order','collection-filter'])if(q(id))q(id).oninput=()=>{limit=40;draw()}
  draw()
}
