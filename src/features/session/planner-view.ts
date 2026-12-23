// The frame around preparing and recapping one session, and what stands there before the first one.
import {escape as e} from '../../core/journal.ts'
import type {VaultRecord as Row} from '../../sync/vault.ts'
import {emptyFor} from '../../ui/art.ts'
import {emptyState,icon} from '../../ui/components.ts'
import {eve,lostView,textOf,type Scene} from './parts.ts'
import {prepareView} from './prepare-view.ts'
import {recapView} from './recap-view.ts'
import {inPlay,stageOf} from './plan.ts'

export type View='prepare'|'recap'
const rank=(r:Row)=>inPlay(r)?0:stageOf(r)==='Planning'?1:2
const inOrder=(rows:Row[])=>rows.filter(r=>r.kind==='Sessions').sort((a,b)=>rank(a)-rank(b)||
  (rank(a)===2?-1:1)*a.title.localeCompare(b.title,undefined,{numeric:true}))

export const noSession=(where:'Campaign'|'Sessions')=>where==='Campaign'?
  `<section class="callout"><div class="grow"><h2>The next session</h2><p>Plan a strong start, a few scenes and some secrets. While you play, they stand here with the party and a line for notes.</p></div>${eve('new',icon('sessions')+'Prepare the next session','','primary')}</section>`:
  emptyState({title:'No session yet',text:'Prepare the first one. It takes as long as you like, and nothing has to be filled in.',plate:emptyFor('Sessions'),actionsHtml:eve('new','Prepare the first session','','primary')})

export function plannerView(s:Scene,view:View){
  const stage=stageOf(s.row),all=inOrder(s.rows)
  const main=stage==='In play'?`<button type="button" class="primary" data-action="go" data-id="Campaign">${icon('campaign')}To the table</button>`:
    stage==='Planning'||!stage&&view==='prepare'?eve('begin',icon('flame')+'Begin the session','','primary'):eve('next',icon('sessions')+'Prepare the next session','','primary')
  const tab=(id:View,label:string)=>`<button type="button" data-eve="view" data-key="${id}"${view===id?' aria-current="true"':''}>${label}</button>`
  return `<div class="eve-bar" tabindex="-1"><label class="which"><span class="sr">Session</span><select data-pick="session">${all.map(r=>`<option value="${e(r.id)}"${r.id===s.row.id?' selected':''}>${e(r.title)}${stageOf(r)?' · '+e(stageOf(r)):''}</option>`).join('')}</select></label>
    <nav class="tabs" aria-label="Parts of a session">${tab('prepare','Prepare')}${tab('recap','Recap')}</nav>
    <div class="actions">${main}<button type="button" class="quiet" data-action="open" data-id="${e(s.row.id)}">Whole entry</button></div></div>
    <div class="titles"><label class="grow">Title<input data-field="*title" maxlength="300" value="${e(textOf(s,'*title'))}"></label><label>Date<input data-field="Date" type="${/^(\d{4}-\d\d-\d\d)?$/.test(textOf(s,'Date'))?'date':'text'}" value="${e(textOf(s,'Date'))}"></label></div>
    ${lostView(s)}${view==='recap'?recapView(s):prepareView(s)}`
}
