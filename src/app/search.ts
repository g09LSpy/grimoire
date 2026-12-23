// The Ctrl K palette: chapters, journal entries, and library entries from the SRD and the campaign's homebrew.
import {tabOfRecord} from '../features/library/catalog.ts'
import {isPicture} from '../features/library/pictures.ts'
import {escape as e} from '../core/journal.ts'
import type {VaultRecord as Row} from '../sync/vault.ts'
import {modal} from './dialog.ts'
import {$,btn,input,list,val} from './markup.ts'
import {state} from './state.ts'
import {tabs} from './tabs.ts'

const libraryRow=(tab:string,id:string,title:string,custom:boolean)=>
  btn('reference',e(tab+' · '+title+(custom?' · Homebrew':'')),tab+'|'+id,'row')

// `hits` are homebrew entries found by their private notes or tags, which the library itself does not search.
function references(q:string,target:HTMLElement,hits:Row[]){
  const own=(skip:Set<string>)=>hits.filter(r=>!skip.has(r.id)).map(r=>libraryRow(tabOfRecord(r)!,r.id,r.title,true)).join('')
  if(q.trim().length<2){target.innerHTML=own(new Set());return}
  import('../features/library/editor.ts').then(m=>m.lookup(q,state.vault.records)).then(rows=>{
    if(!target.isConnected)return
    const shown=rows.slice(0,30)
    target.innerHTML=shown.map(r=>libraryRow(r.tab,r.id,r.title,r.custom)).join('')+own(new Set(shown.map(r=>r.id)))
  }).catch(()=>{target.textContent='Reference index unavailable.'})
}

export function palette(initial=''){
  modal('Find anything',input('query','Search titles, text, tags and private notes',initial,'autofocus')+'<div id="results"></div>')
  const update=()=>{
    const q=val('query'),found=state.search(q).filter(r=>!isPicture(r))
    const chapters=Object.keys(tabs).filter(k=>k.toLowerCase().includes(q.toLowerCase())).map(k=>btn('go',k,k)).join('')
    $('#results').innerHTML=`<div class="actions">${chapters}</div>`+
      list(found.filter(r=>!tabOfRecord(r)),'No matching journal entries.')+'<div id="references"></div>'
    references(q,$('#references'),found.filter(r=>tabOfRecord(r)))
  }
  $('#query').oninput=update
  update()
}
