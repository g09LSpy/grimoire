// After the evening: put the log right, say what was played and found out, and make a recap of it.
import {escape as e,markdown} from '../../core/journal.ts'
import {icon} from '../../ui/components.ts'
import {adder,area,eve,link,linked,nobody,part,textOf,tick,type Scene} from './parts.ts'
import {compose,eventsOf,fought,foughtText,planned,secretsOf,stageOf} from './plan.ts'

function log(s:Scene){
  const list=eventsOf(s.row),names=s.tokens('Events')
  return `${list.length?`<ol class="log-edit">${list.map((x,i)=>`<li>${x.at?`<time>${e(x.at)}</time>`:'<span></span>'}<label><span class="sr">Event ${i+1}</span><textarea rows="1" data-field="event|${names[i]}">${e(s.typed('event|'+names[i])??x.text)}</textarea></label>${eve('no-event',icon('close'),names[i],'quiet','Remove event '+(i+1))}</li>`).join('')}</ol>`:nobody('Nothing was noted during this session. Write down what you remember.')}
    <form class="add" data-form="event"><label class="grow"><span class="sr">Add an event</span><textarea name="text" rows="1" placeholder="They let the smuggler go"></textarea></label><button>${icon('plus')}Add</button></form>`
}
export function recapView(s:Scene){
  const scenes=planned(s.row,s.rows,'scenes'),secrets=secretsOf(s.row),fights=fought(s.row,s.rows),written=textOf(s,'*body').trim(),stage=stageOf(s.row),names=s.tokens('Secrets and clues')
  const draft=compose(s.row,s.rows)
  const build=!draft?nobody('Note an event, tick a scene or tell a secret, and it can become a recap.'):
    `<div class="actions">${written?eve('recap-add','Add it below')+eve('recap-new','Replace the recap','','danger'):eve('recap-new','Build the recap','','primary')}</div>
    <details data-fold="draft"><summary>What it would say</summary><div class="writing">${markdown(draft)}</div></details>`
  return `<div class="spread"><div class="parts">
    ${part('log','What happened','In your own order. Times stay out of the recap.',log(s))}
    ${part('recap','The recap','What you will read out next time',build+area(s,'*body','Recap','The company crossed the river at dusk…',9,true))}
    ${part('next','Next steps','What will they do now? Ask them before they go home.',area(s,'Next steps','Next steps','They want to follow the grave digger.',3,true))}
    </div><aside>
    ${part('scenes','Scenes played','',scenes.length?scenes.map(r=>tick('scene',r.id,r.title,!!r.fields.done)).join(''):nobody('No scenes were planned.'))}
    ${part('secrets','Secrets told','The others come along to the next session',secrets.length?secrets.map((x,i)=>tick('told',names[i],x.text,x.told,linked(x.text))).join(''):nobody('None were written down.'))}
    ${fights.length?part('fights','Fights','',`<ul class="lines">${fights.map(f=>`<li>${link(f.row)}<small>${e(foughtText(f).slice(f.row.title.length+2))}</small></li>`).join('')}</ul>`):''}
    ${part('rewards','Rewards','',area(s,'Rewards','Rewards','What they went home with',2,true))}
    ${part('threads','New threads','',planned(s.row,s.rows,'threads').map(r=>`<p>${link(r)}</p>`).join('')+adder(s,'threads','Add a thread','Who lit the beacon?'))}
    <div class="actions finish">${stage==='Finished'?eve('next',icon('sessions')+'Prepare the next session','','primary')+eve('begin','Play on'):eve('finish','Finish the session','','primary')}</div>
    </aside></div>`
}
