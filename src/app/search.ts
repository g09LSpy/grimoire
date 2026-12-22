// The Ctrl K palette: chapters, journal entries and SRD references.
import {escape as e} from '../core/journal.ts'
import {modal} from './dialog.ts'
import {$,btn,input,list,val} from './markup.ts'
import {state} from './state.ts'
import {tabs} from './tabs.ts'

function references(q:string,target:HTMLElement){
  if(q.trim().length<2)return
  import('../features/library/editor.ts').then(m=>m.lookup(q)).then(rows=>{
    if(!target.isConnected)return
    target.innerHTML=rows.slice(0,30).map(r=>btn('reference',e(r.tab+' · '+r.title),r.tab+'|'+r.id,'row')).join('')
  }).catch(()=>{target.textContent='Reference index unavailable.'})
}

export function palette(initial=''){
  modal('Find anything',input('query','Search titles, text, tags and private notes',initial,'autofocus')+'<div id="results"></div>')
  const update=()=>{
    const q=val('query')
    const chapters=Object.keys(tabs).filter(k=>k.toLowerCase().includes(q.toLowerCase())).map(k=>btn('go',k,k)).join('')
    $('#results').innerHTML=`<div class="actions">${chapters}</div>`+list(state.search(q),'No matching entries.')+'<div id="references"></div>'
    references(q,$('#references'))
  }
  $('#query').oninput=update
  update()
}
