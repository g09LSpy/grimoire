import {merge,project} from './core/scope.ts'
import type {Context} from './core/context.ts'
import * as tools from './features/campaign/editor.ts'
import * as storage from './sync/storage.ts'
import {backupRaw,getRaw,type Vault,type VaultRecord as Row,type Asset} from './sync/vault.ts'
import {entry,revise,buildIndex,escape as e,display,markdown,splitNotes} from './core/journal.ts'

const tabs:Record<string,string[]> = {
  Campaign:['campaign','Campaign','Arcs','Quests','Scenes','Guide'],
  Maps:['maps','Atlas','Places','Pins'],Characters:['characters','Characters'],Sessions:['sessions','Sessions'],
  Story:['story','Story','Chapters','Adventures','Clues','Threads','Scenes','Quests','Arcs'],Notes:['notes','Notes','Guide'],World:['world','Places','Factions','Events','Lore'],
  NPCs:['npcs','NPCs'],Gear:['gear','Gear','Recipes'],Monsters:['monsters','Monsters'],Prep:['prep','Prep','Tables'],
  Rules:['rules','Homebrew'],Vault:['vault'],Legal:['legal']
}
const kinds=[...new Set(Object.values(tabs).flatMap(t=>t.slice(1)))]
const $=<T extends HTMLElement=HTMLElement>(s:string)=>document.querySelector<T>(s)!
const dialog=$<HTMLDialogElement>('#modal')
const val=(s:string)=>$<HTMLInputElement>('#'+s).value
const icon=(id:string)=>`<svg class="icon" aria-hidden="true"><use href="/src/assets/icons.svg#${id}"/></svg>`
const btn=(action:string,label:string,id='',cls='')=>`<button type="button" class="${cls}" data-action="${action}" data-id="${e(id)}">${label}</button>`
const input=(id:string,label:string,value:unknown='',extra='')=>`<label>${label}<input id="${id}" value="${e(value)}" ${extra}></label>`
const area=(id:string,label:string,value:unknown='',extra='')=>`<label>${label}<textarea id="${id}" ${extra}>${e(value)}</textarea></label>`
const options=(values:string[],selected='')=>values.map(v=>`<option ${v===selected?'selected':''}>${e(v)}</option>`).join('')
const panel=(title:string,body:string,key='')=>`<section class="panel"><h3>${key?icon(key):''}${e(title)}</h3>${body}</section>`
const prose=(text:string)=>`<div class="writing">${markdown(text)}</div>`
let full:Vault, active='',focus='',featureDirty=false
function selectVault(value:Vault,id:string){
  full=value
  vault=project(full,id)
  active=campaign()?.id||''
  search=buildIndex(vault.records)
  localStorage.setItem('campaign-id',active)
}
async function switchCampaign(id:string){
  atlasId='';side='';current='Campaign';selectVault(full,id)
  await render()
}
async function persist(rows:Row[],assets:Asset[]){
  const next=merge(full,active,rows,assets)
  next.version=await storage.write(next)
  selectVault(next,active)
}
let vault:Vault, search:ReturnType<typeof buildIndex>, current='Campaign', busy=false, timer=0, draw=0
let draft:Row[]=[], pending:Asset[]=[], urls:string[]=[], rules:{title:string,body:string}[]=[]
let side=localStorage.getItem('side')||'', page=0
const measureBar=new ResizeObserver(([box])=>{
  document.body.style.setProperty('--bar-height',box.target.getBoundingClientRect().height+'px')
})
const all=(kind:string)=>vault.records.filter(r=>r.kind===kind)
const campaign=()=>all('Campaign')[0]
const byId=(id:string)=>vault.records.find(r=>r.id===id)
const fresh=(rows:Row[])=>[...rows].sort((a,b)=>b.updatedAt.localeCompare(a.updatedAt))
const row=(r:Row)=>btn('open',`<div><strong>${e(r.title||'Untitled')}</strong><small>${e([r.kind,...r.tags].join(' · '))}</small></div>${r.review.length?'<span class="badge">Review</span>':''}`,r.id,'row')
const list=(rows:Row[],empty='No entries yet.')=>rows.map(row).join('')||`<p class="empty">${e(empty)}</p>`
const add=(kind:string,label='Add entry')=>btn('new',icon('plus')+e(label),kind)
function notify(msg:string){
  clearTimeout(timer)
  $('#notice').textContent=msg
  timer=window.setTimeout(()=>$('#notice').textContent='',4700)
}
function error(err:unknown){
  const msg=err instanceof Error?err.message:String(err)
  if(dialog.open) $('#error').textContent=msg
  else notify(msg)
}
function modal(title:string,html:string,save?:()=>void|Promise<void>,label='Save'){
  if(dialog.open)dialog.close()
  dialog.innerHTML=`<div class="split"><h2 id="modal-title">${e(title)}</h2>${btn('close','Close','','quiet')}</div>
    <form class="stack">${html}<div id="error" class="error" role="alert"></div>${save?`<button class="primary" type="submit">${e(label)}</button>`:''}</form>`
  dialog.querySelector('form')!.onsubmit=async ev=>{
    ev.preventDefault()
    if(!save||busy)return
    busy=true
    try{await save()}catch(err){error(err)}finally{busy=false}
  }
  dialog.showModal()
  dialog.scrollTop=0
}
dialog.addEventListener('close',()=>{if(!dialog.open){urls.forEach(u=>URL.revokeObjectURL(u));urls=[]}})
function photo(id?:string){
  const asset=vault.assets.find(a=>a.id===id)
  if(!asset)return ''
  const url=URL.createObjectURL(asset.blob);urls.push(url)
  return `<img class="photo" src="${url}" alt="Journal attachment">`
}
function download(blob:Blob,name:string){
  const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=name;a.click()
  setTimeout(()=>URL.revokeObjectURL(a.href),30000)
}
async function commit(records:Row[],assets:Asset[]=vault.assets){
  await persist(records,assets)
  featureDirty=false;dialog.close();await render()
}
async function put(r:Row,assets=vault.assets){
  await commit(byId(r.id)?vault.records.map(v=>v.id===r.id?r:v):[...vault.records,r],assets)
}
function home(){
  const c=campaign(),f=c?.fields||{}, last=fresh(all('Sessions'))[0]
  const text=(v:unknown,alt:string)=>e(v||alt)
  const open=all('Quests').filter(r=>!r.fields.done)
  const tasks=all('Prep').slice().sort((a,b)=>Number(!!a.fields.done)-Number(!!b.fields.done))
  const block=(name:string,kind:string,rows:Row[],empty:string,label:string,symbol:string)=>panel(name,list(rows.slice(0,5),empty)+`<div class="actions">${add(kind,label)}${rows.length>5?btn('go','View all',kind==='Quests'?'Story':kind):''}</div>`,symbol)
  return `${c?`<div class="actions"><select id="campaign-switch" aria-label="Active campaign">${full.records.filter(r=>r.kind==='Campaign').map((r,i)=>`<option value="${e(r.id)}" ${active===r.id?'selected':''}>${i+1} · ${e(r.title)}</option>`).join('')}</select>${btn('start','New campaign')}</div>`:''}<section class="hero"><span class="eyebrow">${c?'Current campaign':'The campaign journal'}</span>
    <h2>${text(c?.title,'Open your grimoire')}</h2>
    <p>${c?text(f.Arc,'Set the current arc')+' · '+text(f.Location,'Choose a location'):'Bring your journal, session notes and maps to the table. Your work stays on this device.'}</p>
    <div class="actions">${btn(c?'edit':'start',c?'Campaign details':'Start a campaign',c?.id,'primary')}${btn('import','Import notes or journal')}</div></section>
    <div class="columns"><div>
    ${panel('Last session',last?`<h4>${e(last.title)}</h4>${prose(last.body.slice(0,550)||display(last.fields['Actual decisions']||'No recap yet.'))}<div class="actions">${btn('open','Read session',last.id)}${add('Sessions','New session')}</div>`:'<p class="empty">Record the last decision your party made.</p>'+add('Sessions','Write a recap'),'sessions')}
    ${block('Open quests','Quests',open,'Keep track of unfinished business.','Add quest','story')}
    ${panel('Party location',`<p>${text(f.Location,'The party has yet to set out.')}</p>${btn('go','Open maps','Maps')}`,'maps')}
    </div><div>
    ${panel('Next session',tasks.slice(0,7).map(r=>`<div class="row"><input aria-label="Done · ${e(r.title)}" type="checkbox" data-task="${e(r.id)}" ${r.fields.done?'checked':''}>${btn('open',e(r.title),r.id,'quiet')}</div>`).join('')||'<p class="empty">Plan a scene, clue or encounter.</p>','prep').replace('</section>',`<div class="actions">${add('Prep','Add task')}${tasks.length>7?btn('go','All tasks','Prep'):''}</div></section>`)}
    ${block('Party','Characters',all('Characters'),'Keep the party’s sheets close at hand.','Add character','characters')}
    ${panel('Quick capture',`<div class="actions space">${add('NPCs','NPC')}${add('Places','Place')}${add('Notes','Note')}</div>`,'notes')}
    </div></div>`
}
function chapter(){
  const [,kind,...other]=tabs[current]
  const rows=fresh(vault.records.filter(r=>[kind,...other].includes(r.kind)))
  return panel(current+' · '+rows.length,`<div class="actions space">${[kind,...other].map(k=>add(k,k==='Atlas'?'Map':k)).join('')}${['Maps','Gear','Prep','Characters','Story'].includes(current)?btn('classic','Original workbench'):''}</div>
    ${list(rows.slice(page*40,page*40+40),'Add the first entry or import your notes from the vault.')}
    <div class="actions">${page?btn('back','Previous'):''}${rows.length>(page+1)*40?btn('next','Next 40'):''}</div>`,tabs[current][0])
}
async function library(){
  const index=await fetch('/rules/index.json').then(r=>r.json())
  if(current==='Legal')return panel('System Reference Document 5.2.1',`<p>${e(index.attribution)}</p><p>Adapted from the CC BY 4.0 <a href="https://github.com/your5e/5e-srd-markdown">Markdown transcription</a>. Entries are grouped and reformatted for offline lookup.</p><p>Original interface art. Cinzel and Alegreya are licensed under the SIL Open Font License.</p><a href="/LICENSES.md">Licenses</a> · <a href="/ASSETS.md">Asset credits</a>`,'legal')
  return panel('Reference library',`<p>2024 rules · SRD ${e(index.version)}</p><div class="actions">${index.categories.map((x:{id:string,title:string,count:number})=>btn('rules',e(x.title)+' · '+x.count,x.id)).join('')}</div><div id="rule-list" class="space"></div>`,'rules')+chapter()
}
async function safety(){
  const history=await storage.history()
  return storage.panel(btn,e,full)+panel('Local vault',`<p>${vault.records.length} entries · ${vault.assets.length} attachments · Revision ${vault.version}</p><p>Save a pack before clearing app data or changing devices. Recovery snapshots cover all campaigns.</p><div class="actions">${btn('import','Bring in a campaign','','primary')}${btn('full','Export full pack')+btn('export','Export campaign')}${btn('selection','Choose entries')}</div>`,'vault')+
    (nativeUpdates?panel('Grimoire updates','<div id="updates">'+updateControls()+'</div>','vault'):'')+
    panel('Original workbench',`<p>Open the existing cartography, character sheets and print tools. They keep a separate journal. Export its JSON and import it here to transfer changes.</p>${btn('classic','Open workbench')}`,'maps')+
    panel('Recovery',history.map(h=>`<div class="row"><div>${e(h.label)}</div>${h.id.startsWith('raw:')?btn('raw','Download',h.id):btn('restore','Restore',h.id)}</div>`).join('')||'<p>Snapshots are made before each change.</p>')
}
let atlasId='', atlasDirty=false, heroDirty=false
window.addEventListener('beforeunload',event=>{
  if(atlasDirty||heroDirty||featureDirty){event.preventDefault();event.returnValue=true}
})
async function render(){
  const stamp=++draw
  const feature=!['Vault','Legal','Characters','Maps'].includes(current)
  const body=feature?(current==='Campaign'?home():'')+'<div id="feature"></div>':current==='Vault'?await safety():current==='Legal'?await library():current==='Characters'?'<div id="company"></div>':'<div id="atlas"></div>'+chapter()
  if(stamp!==draw)return
  const pin=byId(side), f=campaign()?.fields||{}
  $('#shell').innerHTML=`<aside class="rail"><div class="brand"><img src="/seal192.png" alt="">Grimoire</div>
    <nav aria-label="Chapters">${Object.entries(tabs).map(([name,[symbol]])=>btn('go',icon(symbol)+'<span>'+name+'</span>',name,name===current?'active':'')).join('')}</nav>
    <footer>Private DM journal<br><small>Local vault · ${vault.version}</small></footer></aside>
    <main><header class="top"><h1>${current==='Campaign'?'Campaign dashboard':current}</h1>
    <div class="actions">${btn('search',icon('search')+'Search <small class="hotkey">Ctrl K</small>')}${btn('theme',icon('theme')+'<span class="hotkey">'+(document.body.dataset.theme==='dark'?'Parchment':'Candlelight')+'</span>')}${btn('new',icon('plus')+'Note','Notes','primary')}</div></header>
    <div id="page">${pin?`<div class="columns pinned"><div>${body}</div><div class="stack">${panel(pin.title,prose(pin.body)+pin.notes.map(n=>prose(n.text)).join('')+'<input id="width" aria-label="Panel width" type="range" min="25" max="60" value="'+Number(localStorage.getItem('width')||36)+'">'+btn('open','Open',pin.id)+btn('pin','Unpin'))}</div></div>`:body}</div>
    <div class="now"><strong>Now playing</strong><span>${e(f.Session||fresh(all('Sessions'))[0]?.title||'No active session')}</span><span class="muted">${e(f.Location||'')} · ${e(f.Date||'Date unset')}</span>${btn(campaign()?'edit':'start','Set scene',campaign()?.id,'quiet')}</div></main>`
  $('.rail .active').setAttribute('aria-current','page')
  $('.rail .active').scrollIntoView({block:'nearest',inline:'nearest'})
  measureBar.disconnect()
  measureBar.observe($('.now'))
  $('[data-action="theme"]').setAttribute('aria-label','Switch theme')
  if(feature){
    const mod=['Gear','Monsters','Rules'].includes(current)?await import('./features/library/editor.ts'):tools
    if(stamp!==draw)return
    const ctx:Context={root:$('#feature'),tab:current,focus,records:vault.records,assets:vault.assets,
      notify,dirty:v=>{featureDirty=v},open:id=>{const r=byId(id);if(r)show(r);else notify('Entry unavailable')},
      go:tab=>{act('go',tab).catch(error)},
      save:async (changed,added=[])=>{
        if(busy||ctx.records!==vault.records)throw Error('Reload the entry before saving.')
        busy=true
        try{
          const updates=new Map(changed.map(r=>[r.id,r]))
          await commit([...vault.records.map(r=>updates.get(r.id)||r),...changed.filter(r=>!byId(r.id))],[...vault.assets,...added])
        }finally{busy=false}
      }}
    focus=''
    await mod.mount(ctx)
  }
  if(current==='Characters'){
    const {mount}=await import('./features/characters/editor.ts')
    if(stamp!==draw)return
    mount($('#company'),vault.records,{
      show,notify,download,dirty:value=>{heroDirty=value},
      save:async row=>{
        if(busy)throw Error('Save already in progress.')
        busy=true
        try{await put(row);heroDirty=false;notify('Character saved')}
        finally{busy=false}
      }
    })
  }
  if(current==='Maps'){
    const {mount}=await import('./features/maps/editor.ts')
    if(stamp!==draw)return
    mount($('#atlas'),vault.records,atlasId,{
      dirty:value=>{atlasDirty=value},notify,show,
      navigate:id=>{atlasId=id;render().catch(error)},
      save:async (rows,id)=>{
        if(busy)throw Error('Save already in progress.')
        busy=true
        try{
          await persist(rows,vault.assets);atlasId=id;atlasDirty=false
          await render();notify('Atlas saved')
        }finally{busy=false}
      }
    })
  }
  const width=$<HTMLInputElement>('#width')
  if(width){const resize=()=>{document.body.style.setProperty('--side',width.value+'%');localStorage.setItem('width',width.value)};width.oninput=resize;resize()}
}
const schema:Record<string,string[]>={
  Campaign:['Arc','Session','Location','Date'],Characters:['Player','Class and levels','Species','Background','Ability increases','Origin feat','Weapon mastery','AC','Current HP','Max HP'],
  NPCs:['Species','Occupation','Motive'],Monster:['Initiative','AC','HP'],Monsters:['Initiative','AC','HP','CR'],Gear:['Owner','Quantity','Weight','Value'],Prep:['Quantity','Priority','Paint status'],Places:['Region'],Pins:['Map','Coordinates'],Atlas:['Scale','Parent'],Homebrew:['Type','Source']
}
function edit(kind:string,existing?:Row){
  if(['Gear','Monsters','Homebrew','Recipes'].includes(kind)){
    focus=existing?.id||'new:'+kind
    current=kind==='Homebrew'?'Rules':kind==='Monsters'?'Monsters':'Gear'
    dialog.close();render().catch(error);return
  }
  const r=existing||entry(kind,'')
  const fields=[...new Set([...(schema[kind]||[]),...Object.keys(r.fields)])].filter(k=>!(r.fields.hero&&['Player','Class and levels','Species','Background','AC','Current HP','Max HP','Weapon mastery'].includes(k))&&k!=='partyMap'&&k!=='done'&&k!=='Race'&&(typeof r.fields[k]==='string'||r.fields[k]===undefined||typeof r.fields[k]==='number'))
  modal(existing?'Edit '+kind:kind==='Campaign'?'Start a campaign':'Add to '+kind,
    input('title','Name',r.title,'required autofocus maxlength="600"')+
    (r.review.length?`<p>Check against the 2024 rules · ${e(r.review.join(', '))}</p><label><input id="reviewed" type="checkbox">I reviewed these choices</label>`:'')+
    fields.map((k,i)=>/[\n\r]|.{91}/.test(display(r.fields[k]??''))?area('field'+i,e(k)):input('field'+i,e(k),r.fields[k])).join('')+
    (['Prep','Quests'].includes(kind)?`<label><input type="checkbox" id="done" ${r.fields.done?'checked':''}>Resolved</label>`:'')+
    area('body',kind==='Sessions'?'Recap':'Description · Markdown and [[links]]',r.body)+input('tags','Tags, separated by commas',r.tags.join(', '))+(['NPCs','Characters','Places','Notes'].includes(kind)?'<label>Portrait or image<input type="file" id="portrait" accept="image/png,image/jpeg,image/webp"></label>':'')+tools.editExtras(r,vault.records),
    async ()=>{
      const title=val('title').trim()
      if(!title)throw Error('Give the entry a name.')
      const values={...r.fields}
      fields.forEach((k,i)=>{
        const value=val('field'+i)
        if(value!==display(r.fields[k]??'').replace(/\r\n?/g,'\n'))Object.defineProperty(values,k,{value,enumerable:true,writable:true,configurable:true})
      })
      if($('#done'))values.done=$<HTMLInputElement>('#done').checked
      tools.readExtras(r,values,vault.records)
      const file=$<HTMLInputElement>('#portrait')?.files?.[0]
      if(file&&(!['image/png','image/jpeg','image/webp'].includes(file.type)||!file.size||file.size>12582912))throw Error('Choose a PNG, JPEG or WebP up to 12 MiB.')
      const imageId=file?crypto.randomUUID():r.imageId
      const changes={imageId,title:val('title')===r.title.replace(/[\r\n]/g,'')?r.title:title,fields:values,body:val('body')===r.body.replace(/\r\n?/g,'\n')?r.body:val('body'),tags:val('tags')===r.tags.join(', ')?r.tags:val('tags').split(',').map(t=>t.trim()).filter(Boolean),review:$<HTMLInputElement>('#reviewed')?.checked?[]:r.review}
      await put(existing?revise(r,changes):{...r,...changes},file?[...vault.assets,{id:imageId!,blob:file}]:vault.assets)
      if(!existing&&kind==='Campaign'&&active!==r.id)await switchCampaign(r.id)
    })
  fields.forEach((k,i)=>{ $<HTMLInputElement>('#field'+i).value=display(r.fields[k]??'') })
  $<HTMLTextAreaElement>('#body').value=r.body
  tools.bindExtras(r,vault.records)
}
function show(r:Row){
  const notes=r.notes.map((note,i)=>({note,i})).sort((a,b)=>+b.note.pinned-+a.note.pinned)
  const details=Object.entries(r.fields).filter(([k,v])=>k!=='partyMap'&&k!=='lines'&&k!=='starred'&&k!=='spotlight'&&typeof v!=='object'&&v!=='').map(([k,v])=>`<div class="row"><strong>${e(k)}</strong><div>${e(v)}</div></div>`).join('')
  modal(r.title,`<div class="actions"><span class="badge">${e(r.kind)}</span>${btn('edit','Edit',r.id)}${btn('pin',side===r.id?'Unpin':'Pin beside page',side===r.id?'':r.id)}${btn('export','Pack',r.id)}${btn('print','Print')}</div>
    ${r.review.length?'<p>2024 review needed · '+e(r.review.join(', '))+'</p>':''}
    ${photo(r.imageId)}${details}${prose(r.body)}${tools.showExtras(r,vault.records)}
    ${r.kind==='Atlas'?btn('atlas','Open map',r.id)+btn('classic','Original tools'):''}
    <section class="private stack"><h3>Private DM notes</h3>
    ${notes.map(({note:n,i})=>`<div class="panel">${prose(n.text)}${photo(n.imageId)}<div class="split"><small>${e(new Date(n.at).toLocaleString())}</small>${btn('toggle',n.pinned?'Unpin':'Pin',r.id+'|'+i)}</div></div>`).join('')}
    ${area('append','Quick append · Markdown and [[links]]')}
    <label>Attach an image<input id="attachment" type="file" accept="image/png,image/jpeg,image/webp"></label>
    <label><input id="pinned" type="checkbox">Keep at the top</label></section>
    <details class="private"><summary>Version history · ${r.history?.length||0}</summary>${(r.history as Row[]||[]).map((prior,i)=>`<div class="row"><div>Revision ${prior.revision} · ${e(prior.title)}${prose(prior.body.slice(0,100))}</div>${btn('revert','Restore',r.id+'|'+i)}</div>`).join('')}</details>
    <div class="actions">${r.kind==='Campaign'?'':btn('remove','Delete entry',r.id,'danger')}</div>`,async()=>{
      const text=val('append').trim(),file=$<HTMLInputElement>('#attachment').files?.[0]
      if(!text&&!file)throw Error('Write a note or choose an image.')
      const assets=vault.assets.slice()
      let imageId:string|undefined
      if(file){
        if(!['image/png','image/jpeg','image/webp'].includes(file.type)||file.size>12*1024*1024)throw Error('Choose a PNG, JPEG or WebP up to 12 MiB.')
        imageId=crypto.randomUUID();assets.push({id:imageId,blob:file})
      }
      const updated=revise(r,{notes:[{text,at:new Date().toISOString(),pinned:$<HTMLInputElement>('#pinned').checked,imageId},...r.notes]})
      await put(updated,assets);show(updated)
    },'Append private note')
}
function palette(initial=''){
  modal('Find anything',input('query','Search titles, text, tags and private notes',initial,'autofocus')+'<div id="results"></div>')
  const update=()=>{
    const q=val('query')
    const chapters=Object.keys(tabs).filter(k=>k.toLowerCase().includes(q.toLowerCase())).map(k=>btn('go',k,k)).join('')
    $('#results').innerHTML=`<div class="actions">${chapters}</div>`+list(search(q),'No matching entries.')+'<div id="references"></div>'
    const target=$('#references')
    if(q.trim().length>=2)import('./features/library/editor.ts').then(m=>m.lookup(q)).then(rows=>{
      if(target.isConnected)target.innerHTML=rows.slice(0,30).map(r=>btn('reference',e(r.tab+' · '+r.title),r.tab+'|'+r.id,'row')).join('')
    }).catch(()=>{target.textContent='Reference index unavailable.'})
  }
  $('#query').oninput=update;update()
}
async function category(id:string){
  const data=await fetch('/rules/'+id+'.json').then(r=>r.json())
  if(!$('#rule-list'))return
  rules=data
  $('#rule-list').innerHTML=input('filter','Search this section')+'<div id="matches" class="sheet"></div>'
  const filter=()=>{
    const q=val('filter').toLowerCase()
    $('#matches').innerHTML=rules.map((r,i)=>r.title.toLowerCase().includes(q)?btn('rule',e(r.title),String(i),'row'):'').join('')||'No matches.'
  }
  $('#filter').oninput=filter;filter();$('#filter').focus()
}
function wizard(){
  modal('Bring in your campaign',
    input('name','Campaign name, if new',campaign()?.title)+
    '<label>Journal, pack or notes<input id="source" type="file" accept=".json,.md,.txt,.grimoirepack"></label>'+
    area('paste','Or paste Markdown or plain text','','placeholder="Session 1: Arrival&#10;NPC: The ferryman&#10;Location: River gate"')+
    '<p>Start sections with Session, NPC, Location or Quest followed by a colon. You can rename and reclassify them before saving.</p>'+
    (localStorage.getItem('grimoire01')?'<label><input type="checkbox" id="old">Use the original journal on this device</label>':''),
    async()=>{
      const file=$<HTMLInputElement>('#source').files?.[0]
      const old=$<HTMLInputElement>('#old')?.checked
      const name=val('name').trim()
      if([file,old,val('paste').trim()].filter(Boolean).length!==1)throw Error('Choose exactly one source.')
      if(file&&file.size>128*1024*1024)throw Error('File exceeds 128 MiB.')
      pending=[];draft=[]
      if(file&&/\.grimoirepack$/i.test(file.name)){
        const {importPack}=await import('./packs/pack.ts')
        const pack=await importPack(file)
        draft=pack.records;pending=pack.assets
      }else{
        const raw=old?localStorage.getItem('grimoire01')!:file?new TextDecoder('utf-8',{fatal:true,ignoreBOM:true}).decode(await file.arrayBuffer()):val('paste')
        if(old||file?.name.toLowerCase().endsWith('.json')||/^\s*(?:\{\s*"|\[\s*\[\s*")/.test(raw)){
          const {migrate}=await import('./core/migrate.ts')
          const result=await migrate(raw,backupRaw)
          draft=result.records;pending=result.assets
        }else{if(!raw.trim())throw Error('Empty source.');await backupRaw(raw);draft=splitNotes(raw)}
      }
      if(!draft.length)throw Error('No entries found.')
      if(name&&!campaign()&&!draft.some(r=>r.kind==='Campaign'))draft.unshift(entry('Campaign',name))
      review()
    },'Review entries')
}
function review(){
  const existing=new Set(full.records.map(r=>r.id))
  const collisions=draft.filter(r=>existing.has(r.id)).length
  modal('Review '+draft.length+' entries',
    `<p>Uncheck entries to leave them out. Existing records stay intact.</p>
    ${collisions?`<label>${collisions} matching IDs<select id="conflicts"><option value="skip">Keep existing entries</option><option value="copy">Import separate copies</option></select></label>`:''}
    <div class="preview">${draft.map((r,i)=>`<div class="review">
    <input type="checkbox" aria-label="Include entry ${i+1}" id="use${i}" checked>
    <input aria-label="Title ${i+1}" id="name${i}" value="${e(r.title)}">
    <select aria-label="Type ${i+1}" id="kind${i}">${options([...new Set([r.kind,...kinds])],r.kind)}</select></div>
    ${r.body?'<small>'+e(r.body.slice(0,135))+'</small>':''}`).join('')}</div>`,async()=>{
      const assets=[...vault.assets]
      const ids=new Map(pending.map(a=>[a.id,crypto.randomUUID()]))
      const used=new Set<string>()
      const copies=new Map(draft.map((r,i)=>[r.id,$<HTMLInputElement>('#use'+i).checked&&existing.has(r.id)&&val('conflicts')!=='skip'?crypto.randomUUID():r.id]))
      const remap=(r:Row,id:string):Row=>{
        const image=(key?:string)=>{if(key){used.add(key);return ids.get(key)}}
        const fields=structuredClone(r.fields)
        if(r.kind==='Campaign'&&typeof fields.partyMap==='string')fields.partyMap=copies.get(fields.partyMap)??fields.partyMap
        const target=(id:unknown)=>typeof id==='string'?copies.get(id)??id:id
        for(const key of ['relations','foes','references','pack']){
          const refs=fields[key]
          if(Array.isArray(refs))for(const ref of refs)if(ref&&typeof ref==='object'&&'id' in ref)ref.id=target(ref.id)
        }
        for(const key of ['item','finished','derivedFrom'])if(key in fields)fields[key]=target(fields[key])
        if(Array.isArray(fields.favourites))fields.favourites=fields.favourites.map(target)
        const chart=fields.chart
        if(r.kind==='Atlas'&&chart&&typeof chart==='object'&&'shapes' in chart&&Array.isArray(chart.shapes)){
          if('parent' in chart&&typeof chart.parent==='string')chart.parent=copies.get(chart.parent)??chart.parent
          for(const s of chart.shapes)if(s&&typeof s==='object'){
            for(const k of ['link','pinId'])if(copies.has(s[k]))s[k]=copies.get(s[k])
          }
        }
        return {...r,campaignId:r.campaignId?copies.get(r.campaignId)||r.campaignId:undefined,fields,id,imageId:image(r.imageId),notes:r.notes.map(n=>({...n,imageId:image(n.imageId)})),history:(r.history as Row[]|undefined)?.map(h=>remap(h,id))}
      }
      const rows:Row[]=[]
      draft.forEach((r,i)=>{
        if(!$<HTMLInputElement>('#use'+i).checked)return
        const duplicate=existing.has(r.id)
        if(duplicate&&val('conflicts')==='skip')return
        const copy=remap(r,copies.get(r.id)!)
        const title=val('name'+i)
        rows.push({...copy,kind:val('kind'+i),title:title===r.title.replace(/[\r\n]/g,'')?r.title:title})
      })
      if(!rows.length)throw Error('No new entries selected.')
      for(const asset of pending)if(used.has(asset.id))assets.push({...asset,id:ids.get(asset.id)!})
      current='Campaign'
      const imported=rows.filter(r=>r.kind==='Campaign')
      for(const row of rows)if(!imported.some(c=>c.id===row.campaignId))row.campaignId=imported[0]?.id||active
      await commit([...vault.records,...rows],assets)
      if(imported.length)await switchCampaign(imported[0].id)
      draft=[];pending=[];notify('Added '+rows.length+' entries.')
    },'Add selected entries')
}
async function pack(records:Row[]){
  if(!records.length)throw Error('Choose at least one entry.')
  const {exportPack}=await import('./packs/pack.ts')
  download(await exportPack({records,assets:full.assets},records===full.records),'Grimoire-'+Date.now()+'.grimoirepack')
}
const bridge=(window as any).__TAURI_INTERNALS__
const nativeUpdates=!!bridge?.invoke && navigator.userAgent.includes('Windows NT')
const autoKey='windows-check-on-launch'
let checking=false, available='', status='Checks include GitHub previews.'
function updateControls(){
  return `<p role="status">${e(status)}</p>
    <div class="actions">${checking?'':(available?btn('install','Update to '+e(available),'','primary'):'')+btn('check','Check for updates')}</div>
    <label class="row"><input type="checkbox" id="auto-check" ${localStorage.getItem(autoKey)==='yes'?'checked':''}> Check on launch</label>`
}
async function checkUpdates(onLaunch=false){
  if(!nativeUpdates||checking)return
  const refresh=()=>{
    const controls=document.getElementById('updates')
    if(controls)controls.innerHTML=updateControls()
  }
  checking=true
  status='Checking GitHub for updates…'
  refresh()
  try{
    available=await bridge.invoke('check_update')||''
    status=available?'Grimoire '+available+' is available.':'Grimoire is up to date.'
    if(onLaunch&&available)notify(status+' Open Vault to install.')
  }catch(err){
    available=''
    status='Could not check for updates. '+String(err)
  }finally{checking=false;refresh()}
}
function confirmUpdate(version:string){
  if(!nativeUpdates||checking||!version)return
  modal('Install Grimoire '+version+'?',`<p>Grimoire will download and verify the Windows installer, then close. Follow the setup prompts. If you use the portable copy, this installs a separate app.</p>
    <p>Save a full pack from Vault first if you need a backup.</p><p id="progress" role="status"></p>`,async()=>{
    const submit=dialog.querySelector<HTMLButtonElement>('button[type=submit]')!
    const prevent=(ev:Event)=>ev.preventDefault()
    dialog.addEventListener('cancel',prevent)
    submit.disabled=true
    $('#error').textContent=''
    $('#progress').textContent='Downloading and verifying the installer…'
    try{
      await bridge.invoke('install_update',{version})
      $('#progress').textContent='Setup started.'
    }catch(err){
      $('#progress').textContent=''
      submit.disabled=false
      throw err
    }finally{dialog.removeEventListener('cancel',prevent)}
  },'Install update')
}
async function act(action:string,id=''){
  const [key,num]=id.split('|'), r=byId(key)!
  if(featureDirty&&action!=='close'){notify('Save or discard changes first.');return}
  if(heroDirty){notify('Save or discard character changes first.');return}
  if(atlasDirty){notify('Save or discard map edits first.');return}
  switch(action){
    case 'reference':focus=id.slice(key.length+1);current=key;dialog.close();break
    case 'full':return pack(full.records)
    case 'integrity':return notify(await storage.verify(full))
    case 'folder':case 'default':case 'explore':case 'backup':
      busy=true
      try{return await storage.action(action,full,notify)}finally{busy=false}
    case 'check':return checkUpdates()
    case 'install':return confirmUpdate(available)
    case 'atlas':atlasId=id;current='Maps';dialog.close();break
    case 'close':dialog.close();return
    case 'theme':document.body.dataset.theme=document.body.dataset.theme==='dark'?'light':'dark'
      localStorage.setItem('look-v2',document.body.dataset.theme);break
    case 'go':current=id;page=0;dialog.close();window.scrollTo(0,0);break
    case 'next':page++;break
    case 'back':page--;break
    case 'search':return palette()
    case 'start':return edit('Campaign')
    case 'new':return edit(id)
    case 'open':return r?show(r):notify('Entry no longer available.')
    case 'edit':return edit(r.kind,r)
    case 'print':return window.print()
    case 'remove':return modal('Delete this entry?',`<p>${e(r.title)} will be removed. You can restore the previous snapshot from the vault.</p>`,()=>commit(vault.records.filter(x=>x.id!==id)),'Delete')
    case 'toggle':{
      const updated=revise(r,{notes:r.notes.map((n,i)=>i===+num?{...n,pinned:!n.pinned}:n)})
      await put(updated);show(updated);return
    }
    case 'pin':side=id;localStorage.setItem('side',id);dialog.close();break
    case 'revert':return put(revise(r,r.history![+num] as Row))
    case 'classic':location.assign('/classic.html');return
    case 'rules':return category(id)
    case 'rule':return modal(rules[+id].title,prose(rules[+id].body)+btn('print','Print'))
    case 'import':return wizard()
    case 'export':return pack(id?[r]:vault.records)
    case 'selection':return modal('Export selection','<div class="preview">'+vault.records.map((v,i)=>`<label class="row"><input type="checkbox" id="pick${i}">${e(v.kind)} · ${e(v.title)}</label>`).join('')+'</div>',async()=>{
      await pack(vault.records.filter((_,i)=>$<HTMLInputElement>('#pick'+i).checked));dialog.close()
    },'Export selected')
    case 'restore':return modal('Restore snapshot?','<p>This returns the entire vault to the selected revision. Your current state is saved as another snapshot.</p>',async()=>{
      await storage.restore(id,vault.version);dialog.close();await boot()
    },'Restore vault')
    case 'raw':{
      const raw=await getRaw(id)
      if(raw===undefined)throw Error('Original unavailable.')
      return download(new Blob([raw],{type:'text/plain'}),'Grimoire-original-'+Date.now()+(/^[\s\uFEFF]*[\[{]/.test(raw)?'.json':'.txt'))
    }
  }
  await render()
}
async function boot(){
  selectVault(await storage.read(),localStorage.getItem('campaign-id')||'')
  document.body.dataset.theme=localStorage.getItem('look-v2')||'light'
  await render()
}
class Journal extends HTMLElement {
  connectedCallback(){
    document.addEventListener('click',ev=>{
      const button=(ev.target as Element).closest<HTMLButtonElement>('button')
      if(!button||busy)return
      const {link,action,id}=button.dataset
      if(link){
        const matches=vault.records.filter(x=>x.title===link)
        if(matches.length===1)show(matches[0]);else palette(link)
      }else if(action)act(action,id).catch(error)
    })
    document.addEventListener('keydown',ev=>{
      if((ev.ctrlKey||ev.metaKey)&&ev.key.toLowerCase()==='k'){
        ev.preventDefault();if(!dialog.open&&!atlasDirty&&!heroDirty&&!featureDirty)palette()
      }
    })
    this.onchange=ev=>{
      const box=ev.target as HTMLInputElement
      if(box.id==='campaign-switch'){
        if(!busy&&!featureDirty)switchCampaign(box.value).catch(error)
        else box.value=active
        return
      }
      if(box.id==='auto-check'){localStorage.setItem(autoKey,box.checked?'yes':'no');return}
      if(!box.dataset.task||busy)return
      const r=byId(box.dataset.task)!
      box.disabled=true
      busy=true
      put(revise(r,{fields:{...r.fields,done:box.checked}})).catch(err=>{box.checked=!box.checked;box.disabled=false;error(err)}).finally(()=>{busy=false})
    }
    boot().then(()=>{
      if(nativeUpdates&&localStorage.getItem(autoKey)==='yes')return checkUpdates(true)
    }).catch(err=>{this.textContent='Cannot open your vault. '+err})
    if(!bridge&&'serviceWorker' in navigator&&['https:','http:'].includes(location.protocol)&&location.hostname!=='tauri.localhost'){
      navigator.serviceWorker.register('/sw.js',{updateViaCache:'none'}).catch(()=>notify('Offline cache unavailable.'))
    }
  }
}
customElements.define('dm-journal',Journal)
