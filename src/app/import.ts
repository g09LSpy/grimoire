// The import wizard: choose a source, then review the entries before they are added.
import {entry,escape as e,splitNotes} from '../core/journal.ts'
import {backupRaw,type VaultRecord as Row,type Asset} from '../sync/vault.ts'
import {commit,switchCampaign} from './changes.ts'
import {modal,notify} from './dialog.ts'
import {$,area,input,options,val} from './markup.ts'
import {assignCampaigns,importRows,releaseMaps,type Choice} from './remap.ts'
import {state,campaign} from './state.ts'
import {recordKinds} from './tabs.ts'
import {alreadyImported} from '../core/migrate.ts'

type Draft={records:Row[], assets:Asset[], legacy?:boolean}
type Source={file?:File, old?:boolean}

async function readSource({file,old}:Source):Promise<Draft>{
  if(file&&/\.grimoirepack$/i.test(file.name)){
    const {importPack}=await import('../packs/pack.ts')
    return importPack(file)
  }
  const raw=old?localStorage.getItem('grimoire01')!
    :file?new TextDecoder('utf-8',{fatal:true,ignoreBOM:true}).decode(await file.arrayBuffer())
    :val('paste')
  if(old||file?.name.toLowerCase().endsWith('.json')||/^\s*(?:\{\s*"|\[\s*\[\s*")/.test(raw)){
    const {migrate}=await import('../core/migrate.ts')
    return {...await migrate(raw,backupRaw),legacy:true}
  }
  if(!raw.trim())throw Error('Empty source.')
  await backupRaw(raw)
  return {records:splitNotes(raw),assets:[]}
}

async function prepare(){
  const file=$<HTMLInputElement>('#source').files?.[0]
  const old=$<HTMLInputElement>('#old')?.checked
  const name=val('name').trim()
  if([file,old,val('paste').trim()].filter(Boolean).length!==1)throw Error('Choose exactly one source.')
  // A pack has its own limit, and is read piece by piece.
  if(file&&!/\.grimoirepack$/i.test(file.name)&&file.size>128*1024*1024)throw Error('File exceeds 128 MiB.')
  const {records,assets,legacy}=await readSource({file,old})
  if(!records.length)throw Error('No entries found.')
  if(name&&!campaign()&&!records.some(r=>r.kind==='Campaign'))records.unshift(entry('Campaign',name))
  review({records,assets,legacy})
}

export function wizard(old=false){
  const file='<label>Journal, pack or notes<input id="source" type="file" accept=".json,.md,.txt,.grimoirepack"></label>'
  const placeholder='placeholder="Session 1: Arrival&#10;NPC: The ferryman&#10;Location: River gate"'
  const device=localStorage.getItem('grimoire01')
    ?`<label><input type="checkbox" id="old" ${old?'checked':''}>Use the original journal on this device</label>`:''
  modal('Bring in your campaign',
    input('name','Campaign name, if new',campaign()?.title)+
    file+
    area('paste','Or paste Markdown or plain text','',placeholder)+
    '<p>Start sections with Session, NPC, Location or Quest followed by a colon. You can rename and reclassify them before saving.</p>'+
    device,
    prepare,'Review entries')
}

function reviewRow(r:Row,i:number,known=''){
  return `<div class="review">
    <input type="checkbox" aria-label="Include entry ${i+1}" id="use${i}" ${known?'':'checked'}>
    <input aria-label="Title ${i+1}" id="name${i}" value="${e(r.title)}">
    <select aria-label="Type ${i+1}" id="kind${i}">${options([...new Set([r.kind,...recordKinds])],r.kind)}</select></div>
    ${known?`<span class="badge">${known}</span>`:''}${r.body?'<small>'+e(r.body.slice(0,135))+'</small>':''}`
}

const chosen=(i:number):Choice=>{
  const include=$<HTMLInputElement>('#use'+i).checked
  return {include,title:val('name'+i),kind:val('kind'+i)}
}

async function addSelected({records:draft,assets:pending}:Draft,existing:Set<string>){
  const conflicts=$('#conflicts')?val('conflicts'):''
  const choices=draft.map((_,i)=>chosen(i))
  const {rows,assets}=importRows({draft,choices,existing,conflicts},pending)
  if(!rows.length)throw Error('No new entries selected. Tick the ones you want to add.')
  state.current='Campaign'
  releaseMaps(rows,state.full.records)
  const imported=assignCampaigns(rows,state.active)
  await commit([...state.vault.records,...rows],[...state.vault.assets,...assets])
  if(imported.length)await switchCampaign(imported[0].id)
  notify('Added '+rows.length+' entries.')
}

export function review(draft:Draft){
  const {records}=draft
  // Workbench entries have no lasting ID, so they are recognised by what they say.
  const known=draft.legacy?alreadyImported(records,state.full.records):records.map(()=>'')
  const count=known.filter(Boolean).length
  const existing=new Set(state.full.records.map(r=>r.id))
  const collisions=records.filter(r=>existing.has(r.id)).length
  const choice='<select id="conflicts"><option value="skip">Keep existing entries</option>'+
    '<option value="copy">Import separate copies</option></select>'
  modal('Review '+records.length+' entries',
    `<p>Uncheck entries to leave them out. Existing records stay intact.</p>
    ${count?`<p id="already">${count} of ${records.length} are already in your grimoire and start unticked. Only new ones are added.</p>`:''}
    ${collisions?`<label>${collisions} matching IDs${choice}</label>`:''}
    <div class="preview">${records.map((r,i)=>reviewRow(r,i,known[i])).join('')}</div>`,
    ()=>addSelected(draft,existing),'Add selected entries')
}
