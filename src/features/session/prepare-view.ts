// Getting an evening ready, in the order most DMs think it through. Nothing here has to be filled in.
import {escape as e} from '../../core/journal.ts'
import {icon} from '../../ui/components.ts'
import {citations,referenceButton} from '../campaign/references.ts'
import {adder,area,encounter,eve,face,link,nobody,part,partyOf,plain,textOf,type Scene} from './parts.ts'
import {absentOf,field,lastSession,planned,secretsOf,type Group} from './plan.ts'

const wanted=10
const moves=(group:Group,id:string,title:string,at:number,of:number)=>`<span class="moves">${at?eve('up','↑',group+'|'+id,'quiet','Move '+title+' up'):''}${at<of-1?eve('down','↓',group+'|'+id,'quiet','Move '+title+' down'):''}${eve('unplan',icon('close'),group+'|'+id,'quiet','Take '+title+' out of this session')}</span>`

function linked(s:Scene,group:Group,faces=false){
  const rows=planned(s.row,s.rows,group)
  return rows.length?`<ol class="planned">${rows.map((r,i)=>`<li>${faces?face(r):''}<div>${link(r)}${r.body?`<p>${e(plain(r.body))}</p>`:''}</div>${moves(group,r.id,r.title,i,rows.length)}</li>`).join('')}</ol>`:''
}
function secrets(s:Scene){
  const list=secretsOf(s.row),names=s.tokens('Secrets and clues')
  return `${list.length?`<ol class="secrets">${list.map((x,i)=>`<li><label class="grow"><span class="sr">Secret ${i+1}</span><textarea rows="1" data-field="secret|${names[i]}">${e(s.typed('secret|'+names[i])??x.text)}</textarea></label>${x.told?'<span class="badge">Told</span>':''}${eve('no-secret',icon('close'),names[i],'quiet','Remove secret '+(i+1))}</li>`).join('')}</ol>`:nobody('Ten short facts the players could learn tonight, wherever they go and whoever they ask.')}
    <form class="add" data-form="secret"><label class="grow"><span class="sr">New secret or clue</span><textarea name="text" rows="1" placeholder="The bell was cast from a dead man’s sword"></textarea></label><button>${icon('plus')}Add</button></form>`
}
/** What is ready and what is still open. The page fills it again while the DM types. */
export function readiness(s:Scene){
  const n=(g:Group)=>planned(s.row,s.rows,g).length,secret=secretsOf(s.row).length
  const lines:[string,string,boolean,string][]=[
    ['start','Strong start',!!textOf(s,'Strong start').trim(),''],['scenes','Scenes',n('scenes')>0,String(n('scenes')||'')],
    ['secrets','Secrets and clues',secret>=wanted,secret+' of '+wanted],['places','Places',n('places')>0,String(n('places')||'')],
    ['people','People',n('people')>0,String(n('people')||'')],['fights','Encounters',n('fights')>0,String(n('fights')||'')],
    ['rewards','Rewards',n('rewards')>0||!!textOf(s,'Rewards').trim()||citations(s.row).length>0,'']]
  return lines.map(([id,name,ok,count])=>`<li${ok?' data-ready':''}>${eve('jump',`<span class="mark" aria-hidden="true">${ok?'✓':''}</span>${name}<span class="sr">${ok?', ready':', open'}</span><small>${e(count)}</small>`,id,'quiet')}</li>`).join('')
}
function lastTime(s:Scene){
  const last=lastSession(s.rows,s.row),previous=field(s.row,'Previous recap')
  if(!last&&!previous)return ''
  const next=last&&field(last,'Next steps')
  return `<section class="part"><div class="section-head"><h2>Last time</h2></div>${last?`<h3>${link(last)}</h3>`:''}<p class="recap">${e(plain(last?.body||previous||'No recap was written.',600))}</p>${next?`<h4>Next steps</h4><p>${e(plain(next,400))}</p>`:''}
    ${last&&!last.body?`<div class="actions">${eve('open-recap','Write that recap',last.id)}</div>`:''}</section>`
}

export function prepareView(s:Scene){
  const fights=planned(s.row,s.rows,'fights'),party=partyOf(s),away=new Set(absentOf(s.row)),cites=citations(s.row).filter(c=>/^(equipment|magic-items)\//.test(c.id))
  return `<div class="spread"><div class="parts">
    ${part('start','Strong start','What happens in the first minute?',area(s,'Strong start','Strong start','The bridge is on fire, and someone is laughing.',3,true),eve('roll-start',icon('dice')+'Roll one'))}
    ${part('scenes','Scenes','What might happen? Most evenings need three to five.',linked(s,'scenes')+adder(s,'scenes','Add a scene','The toll at the drowned gate'))}
    ${part('secrets','Secrets and clues',secretsOf(s.row).length+' of about '+wanted,secrets(s))}
    ${part('places','Places','Somewhere worth remembering',linked(s,'places',true)+adder(s,'places','Add a place','The salt chapel'))}
    ${part('people','People','Who will they talk to?',linked(s,'people',true)+adder(s,'people','Add a person','Oda, who keeps the ferry',eve('roll-name',icon('dice')+'Name','','','Roll a name')))}
    ${part('fights','Encounters',party.length?'':'Add characters to see how hard they are',(fights.length?`<ol class="clashes">${fights.map((r,i)=>encounter(s,r,moves('fights',r.id,r.title,i,fights.length))).join('')}</ol>`:'')+adder(s,'fights','Add an encounter','Ambush at the ford'))}
    ${part('rewards','Rewards','Treasure, favours, knowledge',linked(s,'rewards')+(cites.length?`<div class="chips-row">${cites.map(c=>`<span class="cite">${referenceButton(c)}${eve('uncite',icon('close'),c.id,'quiet','Remove '+c.title)}</span>`).join('')}</div>`:'')+adder(s,'rewards','Add an item','An item of yours or the rule book')+area(s,'Rewards','And also','80 gp, and a favour from the ferryman',2))}
    ${part('threads','Threads to pull','Quests, threads and clues that could come back tonight',linked(s,'threads')+adder(s,'threads','Add a thread','Who paid the grave digger?'))}
    </div><aside>
    <section class="part"><div class="section-head"><h2>Ready?</h2></div><ul class="ready">${readiness(s)}</ul></section>
    ${party.length?`<section class="part"><div class="section-head"><h2>Who comes?</h2></div><div class="coming">${party.map(r=>`<label class="tick"><input type="checkbox" data-tick="here" data-key="${e(r.id)}"${away.has(r.id)?'':' checked'}><span>${e(r.title)}</span></label>`).join('')}</div></section>`:''}
    ${lastTime(s)}
    <details data-fold="more"${['Preparation checklist','Important rules','In-game time'].some(k=>field(s.row,k))?' open':''}><summary>More for this session</summary><div class="stack">${area(s,'Preparation checklist','Preparation checklist','Print the map. Buy crisps.')}${area(s,'Important rules','Rules to look up','Underwater combat',2)}${area(s,'In-game time','In-game time','Dusk, the third of Rainmoon',1)}</div></details>
    </aside></div>`
}
