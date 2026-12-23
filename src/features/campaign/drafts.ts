// Note writing tools, and a session-only draft so closing the dialog does not lose text.
import {markdown} from '../../core/journal.ts'
import type {VaultRecord as Row} from '../../sync/vault.ts'
import {button,q} from './ui.ts'

export const noteTools=()=>
  '<label>Import Markdown or text<input type="file" id="note-file" accept=".md,.txt,.markdown"></label><div class="actions">'+
  button('heading','Heading')+button('checklist','Checklist')+button('table','Table')+button('preview-note','Preview')+
  '</div><div class="writing" id="note-preview"></div><small id="draft-state"></small>'

// A draft belongs to one campaign, record and revision, so it never overwrites newer text.
export const draftKey=(campaign:Row,r:Row,rows:Row[])=>
  'note-draft:'+JSON.stringify([campaign.id,rows.includes(r)?r.id:'new',r.revision])

function bindImport(body:HTMLInputElement,append:(s:string)=>void){
  const state=q('draft-state')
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
}

// Forget the draft only after the dialog really closed on a saved form.
function forgetOnSave(body:HTMLInputElement,key:string){
  body.closest('form')?.addEventListener('submit',()=>{
    const dialog=body.closest('dialog')
    dialog?.addEventListener('close',()=>{
      if(!dialog.open&&sessionStorage.getItem(key)===body.value)sessionStorage.removeItem(key)
    },{once:true})
  },{once:true})
}

export function bindNote(r:Row,rows:Row[],append:(s:string)=>void){
  const body=q('body'),state=q('draft-state')
  bindImport(body,append)
  const campaign=rows.find(x=>x.kind==='Campaign')
  if(!campaign)return
  const key=draftKey(campaign,r,rows)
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
    forgetOnSave(body,key)
  }catch{state.textContent='Save manually. Draft storage unavailable.'}
}
