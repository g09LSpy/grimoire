// Draws the current chapter: build the page, paint the frame, mount the editor.
import {bridge} from '../features/characters/tracker-bridge.ts'
import {inPlay,stageOf,tonight} from '../features/session/plan.ts'
import {chapter} from './chapter.ts'
import {campaignHeader,home} from './home.ts'
import {hasFeatureRoot,mountEditor} from './mounts.ts'
import {besidePinned,bindPinnedWidth} from './pinned.ts'
import {legalPage} from './reference.ts'
import {followChapter,openAddress} from './route.ts'
import {bindShell,paintFrame} from './shell.ts'
import {state,all,byId,campaign,fresh} from './state.ts'
import {vaultPage} from './vault-page.ts'

let latest=0, started=false

async function pageBody(current:string){
  if(hasFeatureRoot(current))return (current==='Campaign'?home():'')+'<div id="feature"></div>'
  if(current==='Vault')return vaultPage()
  if(current==='Legal')return legalPage()
  if(current==='Characters')return '<div id="company"></div>'
  if(current==='Combat')return '<div id="combat"></div>'
  return '<div id="atlas"></div>'+chapter()
}

function nowPlaying(){
  const c=campaign(), f=c?.fields||{},evening=tonight(state.vault.records)
  return {
    session:(evening&&inPlay(evening)?evening.title:'')||f.Session||fresh(all('Sessions').filter(r=>!['Planning','Finished'].includes(stageOf(r))))[0]?.title,
    location:f.Location,
    date:f.Date,
    action:c?'edit':'start',
    campaignId:c?.id
  }
}

export async function render(){
  if(!started){started=true;openAddress();bindShell()}
  // The page is about to be replaced, and with it an open character sheet.
  await bridge.leave()
  const stamp=++latest
  const stale=()=>stamp!==latest
  // Decided before any await, so it matches the body even if the chapter changes meanwhile.
  const feature=hasFeatureRoot(state.current)
  const body=await pageBody(state.current)
  if(stale())return
  const page=besidePinned(body,byId(state.side))
  const header=state.current==='Campaign'?campaignHeader():undefined
  paintFrame({current:state.current,page,header,now:nowPlaying()})
  followChapter()
  await mountEditor(stale,feature)
  bindPinnedWidth()
}
