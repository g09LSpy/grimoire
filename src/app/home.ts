// The campaign dashboard.
import {escape as e,display} from '../core/journal.ts'
import type {VaultRecord as Row} from '../sync/vault.ts'
import {classPortrait,emptyFor} from '../ui/art.ts'
import {pictureOf,sceneOf} from '../features/campaign/ui.ts'
import {isPicture} from '../features/library/pictures.ts'
import {emptyState,plateFigure,sectionHead,type PageHeader} from '../ui/components.ts'
import {add,btn,icon,panel} from './markup.ts'
import {state,all,campaign} from './state.ts'
import {plain} from '../features/session/parts.ts'
import {eventsOf,lastSession as lastPlayed,planned,tonight} from '../features/session/plan.ts'

const text=(v:unknown,alt:string)=>e(v||alt)

function switcher(){
  const campaigns=state.full.records.filter(r=>r.kind==='Campaign')
  const choices=campaigns.map((r,i)=>`<option value="${e(r.id)}" ${state.active===r.id?'selected':''}>${i+1} · ${e(r.title)}</option>`)
  const several=campaigns.length>1?`<select id="campaign-switch" aria-label="Active campaign">${choices.join('')}</select>`:''
  return several+btn('start','New campaign')
}

/** The picture and title that open the dashboard. */
export function campaignHeader():Partial<PageHeader>{
  const c=campaign(), f=c?.fields||{}
  const now=[f.Session,f.Location,f.Date].filter(Boolean).join(' · ')
  const main=btn(c?'edit':'start',c?'Campaign details':'Start a campaign',c?.id,'primary')
  return {
    title:String(c?.title||'Open your grimoire'),
    eyebrow:c?now||'Current campaign':'The campaign journal',
    lede:c?String(f.Arc||'Set the current arc'):'Bring your journal, session notes and maps to the table. Your work stays on this device.',
    actionsHtml:main+btn('import',c?'Import notes':'Import notes or journal')+(c?switcher():''),
    asideHtml:c?lastSession():undefined,
    embers:true
  }
}

// The recap stands on the painting, where the evening starts.
function lastSession(){
  const last=lastPlayed(state.vault.records)
  const recap=last&&(last.body||display(last.fields['Actual decisions']||eventsOf(last).map(x=>x.text).join(' ')||'No recap yet.'))
  return last?`<h2>Last time</h2><h3>${e(last.title)}</h3><p>${e(lines(recap,300))}</p>`+
      `<div class="actions">${btn('open','Read session',last.id)}${add('Sessions','New session')}</div>`
    :'<h2>Last time</h2><p>Record the last decision your party made.</p>'+
      `<div class="actions">${add('Sessions','Write a recap')}</div>`
}

// Titles with the state of things under them. More than five are in Story.
function openQuests(){
  const rows=all('Quests').filter(r=>!r.fields.done)
  const line=(r:Row)=>{
    const about=[r.fields.Status,r.fields.Progress,...r.tags].filter(v=>typeof v==='string'&&v).join(' · ')
    return btn('open',`<strong>${e(r.title||'Untitled')}</strong>${about?`<small>${e(about)}</small>`:''}`,r.id,'row thread')
  }
  const more=rows.length>5?btn('go','View all','Story'):''
  return panel('Open quests',(rows.slice(0,5).map(line).join('')||'<p class="empty">Keep track of unfinished business.</p>')+
    `<div class="actions">${add('Quests','Add quest')}${more}</div>`,'story')
}

function task(r:Row){
  const check=`<input aria-label="Done · ${e(r.title)}" type="checkbox" data-task="${e(r.id)}" ${r.fields.done?'checked':''}>`
  return `<div class="row">${check}${btn('open',e(r.title),r.id,'quiet')}</div>`
}

function nextSession(evening?:Row){
  const taken=new Set(evening?planned(evening,state.vault.records,'fights'):[])
  const tasks=all('Prep').filter(r=>!taken.has(r)).sort((a,b)=>Number(!!a.fields.done)-Number(!!b.fields.done))
  const body=tasks.slice(0,7).map(task).join('')||'<p class="empty">Plan a scene, clue or encounter.</p>'
  const actions=`<div class="actions">${add('Prep','Add task')}${tasks.length>7?btn('go','All tasks','Prep'):''}</div>`
  return panel(evening?'Other preparation':'Next session',body,'prep').replace('</section>',actions+'</section>')
}

const lines=(text:unknown,most=130)=>plain(display(text||''),most)

// Coming scenes with a picture that suits their words. Without a match the card has none.
// Those of the next session stand above, on its own part of the page.
function scenes(evening?:Row){
  const taken=new Set(evening?planned(evening,state.vault.records,'scenes'):[])
  const rows=all('Scenes').filter(r=>!r.fields.done&&!taken.has(r)).slice(0,3)
  if(!rows.length)return ''
  const card=(r:Row)=>{
    const place=lines(r.fields.Location||r.fields.Place,60)
    const art=sceneOf(r,[r.title,place,...r.tags].join(' '))
    return `<li class="scene">${plateFigure(art,'framed',false)}<h3>${btn('open',e(r.title||'Untitled'),r.id,'quiet')}</h3>`+
      `${place?`<p class="place">${e(place)}</p>`:''}<p>${e(lines(r.body))}</p></li>`
  }
  return `<section>${sectionHead(evening?'Other open scenes':'Next scenes')}<ol class="scenes">${rows.map(card).join('')}</ol></section>`
}

function hero(r:Row){
  const build=r.fields.hero as {levels?:string[],species?:string,portrait?:string}|undefined
  const calling=build?.levels?.[0]||String(r.fields.Class||'')
  const about=[build?.species||r.fields.Species,calling,build?.levels?.length?'level '+build.levels.length:''].filter(Boolean).join(' · ')
  const art=classPortrait(calling)
  const own=pictureOf(r)
  const face=own||art?`<img src="${e(own??art!.file)}" alt="" loading="lazy">`:e((r.title||'?').slice(0,1))
  return `<li><div class="portrait" aria-hidden="true">${face}</div><div><h3>${btn('open',e(r.title||'Untitled'),r.id,'quiet')}</h3>`+
    `<p class="kind">${e(about||'Character')}</p></div></li>`
}

function party(){
  const rows=all('Characters')
  const more=rows.length>6?btn('go','View all','Characters'):''
  const body=rows.length?`<ul class="party">${rows.slice(0,6).map(hero).join('')}</ul>`:'<p class="empty">Keep the party’s sheets close at hand.</p>'
  return `<section>${sectionHead('Party','',more+btn('new',icon('plus')+'Add character','Characters','quiet'))}${body}</section>`
}

export function home(){
  const c=campaign(),f=c?.fields||{}
  if(!c&&state.vault.records.every(isPicture))return emptyState({
    title:'No campaign yet', text:'Start one above, or bring in the notes you already have. Everything can be undone from the vault.',
    plate:emptyFor('Campaign')
  })
  const here=String(f.Location||''),where=sceneOf(all('Places').find(r=>r.title.trim().toLowerCase()===here.trim().toLowerCase()),here)
  const whereabouts=`${plateFigure(where,'framed',false)}<p>${text(f.Location,'The party has yet to set out.')}</p>`+
    `<div class="actions">${btn('go','Open maps','Maps')}</div>`
  const location=panel('Party location',whereabouts,'maps')
  const captures=btn('reference',icon('dice')+'Meet somebody','NPCs|meet')+add('NPCs','NPC')+add('Places','Place')+add('Notes','Note')
  const capture=panel('Quick capture',`<div class="actions">${captures}</div>`,'notes')
  const evening=tonight(state.vault.records)
  return `<div id="tonight"></div>${evening?'<h2 class="sr">The rest of the campaign</h2>':''}<div class="spread home"><div>
    ${scenes(evening)}
    ${evening?'':party()}
    ${location}
    </div><aside>
    ${evening?'':openQuests()}
    ${nextSession(evening)}
    ${capture}
    </aside></div>`
}
