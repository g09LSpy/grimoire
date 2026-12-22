// The offline SRD library and the licence page.
import {escape as e} from '../core/journal.ts'
import {chapter} from './chapter.ts'
import {modal} from './dialog.ts'
import {$,btn,input,panel,prose,val} from './markup.ts'
import {state} from './state.ts'

type Category={id:string, title:string, count:number}
// Entries of the category currently listed, so `rule` buttons can refer to them by position.
let rules:{title:string,body:string}[]=[]

function legal(attribution:string){
  const source='<a href="https://github.com/your5e/5e-srd-markdown">Markdown transcription</a>'
  return panel('System Reference Document 5.2.1',`<p>${e(attribution)}</p>`+
    `<p>Adapted from the CC BY 4.0 ${source}. Entries are grouped and reformatted for offline lookup.</p>`+
    '<p>Pictures, icons and fonts are credited one by one in the asset list. Fonts are under the SIL Open Font License, icons from game-icons.net under CC BY 3.0.</p>'+
    '<a href="/LICENSES.md">Licenses</a> · <a href="/ASSETS.md">Asset credits</a>','legal')
}

export async function library(){
  const index=await fetch('/rules/index.json').then(r=>r.json())
  if(state.current==='Legal')return legal(index.attribution)
  const categories=index.categories.map((x:Category)=>btn('rules',e(x.title)+' · '+x.count,x.id)).join('')
  const body=`<p>2024 rules · SRD ${e(index.version)}</p><div class="actions">${categories}</div><div id="rule-list" class="space"></div>`
  return panel('Reference library',body,'rules')+chapter()
}

export async function category(id:string){
  const data=await fetch('/rules/'+id+'.json').then(r=>r.json())
  if(!$('#rule-list'))return
  rules=data
  $('#rule-list').innerHTML=input('filter','Search this section')+'<div id="matches" class="sheet"></div>'
  const filter=()=>{
    const q=val('filter').toLowerCase()
    const hits=rules.map((r,i)=>r.title.toLowerCase().includes(q)?btn('rule',e(r.title),String(i),'row'):'')
    $('#matches').innerHTML=hits.join('')||'No matches.'
  }
  $('#filter').oninput=filter
  filter()
  $('#filter').focus()
}

export function showRule(index:number){
  modal(rules[index].title,prose(rules[index].body)+btn('print','Print'))
}
