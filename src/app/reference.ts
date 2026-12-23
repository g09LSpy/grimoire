// The offline SRD library and the licence page.
import {escape as e} from '../core/journal.ts'
import {licences,plates,works,type Credit} from '../ui/art.ts'
import {sectionHead} from '../ui/components.ts'
import {chapter} from './chapter.ts'
import {modal} from './dialog.ts'
import {$,btn,input,panel,prose,val} from './markup.ts'
import {state} from './state.ts'

type Category={id:string, title:string, count:number}
// Entries of the category currently listed, so `rule` buttons can refer to them by position.
let rules:{title:string,body:string}[]=[]

const link=(url:string,label:string)=>`<a href="${e(url)}" target="_blank" rel="noreferrer">${e(label)}</a>`

// One line for each original work, with what was made of it. CC BY-SA asks for the name, the licence and the changes.
function work(c:Credit,index:number){
  const made=plates.filter(p=>p.parts.includes(index))
  const from=c.path?`${e(c.from)}, ${e(c.path.split('/').at(-1))}`:e(c.from)
  return `<li><span class="made">${made.slice(0,2).map(p=>`<img src="${e(p.file)}" alt="" loading="lazy" width="${p.width}" height="${p.height}">`).join('')}</span>
    <div><cite>${link(c.source,c.title)}</cite><p>${e(c.artist)}, ${e(c.date)}</p>
    <small>${from}. ${link(licences[c.licence],c.licence)}. ${e([...new Set(made.map(p=>p.changes))].join('; '))}.</small></div></li>`
}

function pictures(){
  const group=(title:string,note:string,test:(c:Credit)=>boolean)=>{
    const rows=works.map((c,i)=>test(c)?work(c,i):'').filter(Boolean)
    return `<section>${sectionHead(title,rows.length+' works')}<p class="muted">${note}</p><ul class="works">${rows.join('')}</ul></section>`
  }
  const shared=(c:Credit)=>c.licence.startsWith('CC BY-SA')
  return group('Painters who share their work','Our versions of these pictures stay under the same licence. You may use and change them on the same terms, with credit.',shared)+
    group('Museum works','In the public domain. The museums gave their photographs to everyone.',c=>!shared(c))
}

function legal(attribution:string){
  const transcription=link('https://github.com/your5e/5e-srd-markdown','Markdown transcription')
  const fonts=['IM-Fell','Libre-Caslon','EB-Garamond','Grenze-Gotisch','Noto-Symbols']
    .map(f=>link(`/fonts/${f}-OFL.txt`,f.replaceAll('-',' '))).join(', ')
  return `<div class="columns"><div>`+panel('System Reference Document 5.2.1',`<p>${e(attribution)}</p>
    <p>Adapted from the CC BY 4.0 ${transcription}. Entries are grouped and reformatted for offline lookup.</p>`,'legal')+
    `</div><div>`+panel('Type, icons and shell',`<p>Fonts under the SIL Open Font License: ${fonts}.</p>
    <p>Creature type symbols by Lorc, Delapouite and Faithtoken of ${link('https://game-icons.net','game-icons.net')}, under
    ${link('https://creativecommons.org/licenses/by/3.0/','CC BY 3.0')}, recoloured. The app shell is Tauri, under MIT or Apache 2.0.</p>
    <p><a href="/LICENSES.md">Licenses</a> · <a href="/ASSETS.md">Asset credits</a></p>`,'star')+`</div></div>${pictures()}`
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
