// Reading one record: its details, private notes and version history.
import {escape as e,revise} from '../core/journal.ts'
import * as tools from '../features/campaign/editor.ts'
import type {VaultRecord as Row} from '../sync/vault.ts'
import {put} from './changes.ts'
import {modal,objectUrl} from './dialog.ts'
import {imageTypes,maxImageBytes,viewFields} from './fields.ts'
import {$,area,btn,prose,val} from './markup.ts'
import {state} from './state.ts'

function photo(id?:string){
  const asset=state.vault.assets.find(a=>a.id===id)
  return asset?`<img class="photo" src="${objectUrl(asset.blob)}" alt="Journal attachment">`:''
}

const toolbar=(r:Row)=>`<div class="actions"><span class="badge">${e(r.kind)}</span>${btn('edit','Edit',r.id)}`+
  btn('pin',state.side===r.id?'Unpin':'Pin beside page',state.side===r.id?'':r.id)+
  `${btn('export','Pack',r.id)}${btn('print','Print')}</div>`

// Pinned notes first. The index is the note's place in the record, which `toggle` uses.
function notes(r:Row){
  const sorted=r.notes.map((note,i)=>({note,i})).sort((a,b)=>+b.note.pinned-+a.note.pinned)
  return sorted.map(({note:n,i})=>{
    const stamp=`<small>${e(new Date(n.at).toLocaleString())}</small>`
    const toggle=btn('toggle',n.pinned?'Unpin':'Pin',r.id+'|'+i)
    return `<div class="panel">${prose(n.text)}${photo(n.imageId)}<div class="split">${stamp}${toggle}</div></div>`
  }).join('')
}

function versions(r:Row){
  return (r.history as Row[]||[]).map((prior,i)=>{
    const summary=`<div>Revision ${prior.revision} · ${e(prior.title)}${prose(prior.body.slice(0,100))}</div>`
    return `<div class="row">${summary}${btn('revert','Restore',r.id+'|'+i)}</div>`
  }).join('')
}

function view(r:Row){
  const details=viewFields(r.fields).map(([k,v])=>`<div class="row"><strong>${e(k)}</strong><div>${e(v)}</div></div>`).join('')
  const review=r.review.length?'<p>2024 review needed · '+e(r.review.join(', '))+'</p>':''
  // Photos of the entry are created before those of its notes.
  const content=`${photo(r.imageId)}${details}${prose(r.body)}${tools.showExtras(r,state.vault.records)}`
  return `${toolbar(r)}
    ${review}
    ${content}
    ${r.kind==='Atlas'?btn('atlas','Open map',r.id)+btn('classic','Original tools'):''}
    <section class="private stack"><h3>Private DM notes</h3>
    ${notes(r)}
    ${area('append','Quick append · Markdown and [[links]]')}
    <label>Attach an image<input id="attachment" type="file" accept="image/png,image/jpeg,image/webp"></label>
    <label><input id="pinned" type="checkbox">Keep at the top</label></section>
    <details class="private"><summary>Version history · ${r.history?.length||0}</summary>${versions(r)}</details>
    <div class="actions">${r.kind==='Campaign'?'':btn('remove','Delete entry',r.id,'danger')}</div>`
}

async function appendNote(r:Row){
  const text=val('append').trim(),file=$<HTMLInputElement>('#attachment').files?.[0]
  if(!text&&!file)throw Error('Write a note or choose an image.')
  const assets=state.vault.assets.slice()
  let imageId:string|undefined
  if(file){
    if(!imageTypes.includes(file.type)||file.size>maxImageBytes)throw Error('Choose a PNG, JPEG or WebP up to 12 MiB.')
    imageId=crypto.randomUUID()
    assets.push({id:imageId,blob:file})
  }
  const note={text,at:new Date().toISOString(),pinned:$<HTMLInputElement>('#pinned').checked,imageId}
  const updated=revise(r,{notes:[note,...r.notes]})
  await put(updated,assets)
  show(updated)
}

export function show(r:Row){
  modal(r.title,view(r),()=>appendNote(r),'Append private note')
}
