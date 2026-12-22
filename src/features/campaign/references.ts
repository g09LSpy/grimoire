// Links from a campaign record to library entries.
import {escape as e} from '../../core/journal.ts'
import type {VaultRecord as Row} from '../../sync/vault.ts'
import {knownReference,referenceTab,searchReferences} from './lists.ts'
import {q} from './ui.ts'

export type Citation={title:string,id:string}
export function citations(r:Row):Citation[]{
  const refs=r.fields.citations
  return Array.isArray(refs)?refs.filter(x=>typeof x?.id==='string'&&typeof x.title==='string'&&knownReference(x.id)):[]
}

export const referenceSection=()=>`<details><summary>Reference links · SRD 5.2.1</summary>
    <div class="stack"><input type="search" id="find-reference" placeholder="Search monsters, spells, equipment or rules" `+
  `aria-label="Find SRD entry">
    <div id="chosen-refs"></div><div class="actions" id="match-refs"></div></div></details>`

export const referenceButton=(x:Citation)=>
  `<button type="button" data-action="reference" data-id="${referenceTab(x.id)}|${e(x.id)}">SRD · ${e(x.title)}</button>`

// Edits the chosen list in place. The caller stores it on save.
export function bindReferences(chosen:Citation[]){
  const query=q('find-reference'),results=q('match-refs')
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
      const hits=await searchReferences(value)
      if(!query.isConnected||value!==query.value)return
      results.innerHTML=hits.slice(0,12).map(x=>`<button type="button">+ ${e(x.title)}</button>`).join('')||'No matches.'
      results.querySelectorAll('button').forEach((b,i)=>b.onclick=()=>{
        const {id,title}=hits[i]
        if(!chosen.some(x=>x.id===id))chosen.push({id,title})
        displayRefs()
      })
    }catch{results.textContent='Reference index unavailable.'}
  }
}
