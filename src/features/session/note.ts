// Notes from anywhere in the app, and what was typed and not sent.
import type {VaultRecord as Row} from '../../sync/vault.ts'
import {bridge} from '../characters/tracker-bridge.ts'
import {begin,jot,nextSession,noteTarget} from './plan.ts'

const busyText='Another change is being saved.'
/** Another save of the app takes a moment. A click may not get lost over that. */
export async function patiently<T>(work:()=>Promise<T>,most=40):Promise<T>{
  for(let tries=0;;tries++)try{return await work()}catch(err){
    if((err as Error)?.message!==busyText||tries>=most)throw err
    await new Promise(done=>setTimeout(done,75))
  }
}
/** Saves a line to the evening that is played or planned, or begins one. It looks at the entries as they are now. */
export async function noteDown(text:string):Promise<{session:Row,rows:Row[],fresh:boolean}>{
  const now=await patiently(()=>bridge.saveRows([])),target=noteTarget(now)
  if(!target&&!now.some(r=>r.kind==='Campaign'))throw Error('Start a campaign first. A note belongs to one.')
  const made=target?undefined:jot(begin(nextSession(now)),text),id=(target??made)!.id
  const rows=await patiently(()=>bridge.saveRows(target?[{id,change:r=>jot(r,text)}]:[],made?[made]:[]))
  return {session:rows.find(r=>r.id===id)!,rows,fresh:!target}
}

// Typed and not sent. It outlives a visit to another page and a reload, and ends with the window.
const shelf=(key:string)=>'grimoire-draft/'+bridge.vault()+'/'+key
export const draftOf=(key:string)=>{try{return sessionStorage.getItem(shelf(key))??''}catch{return ''}}
export function keepDraft(key:string,text:string){
  try{if(text)sessionStorage.setItem(shelf(key),text);else sessionStorage.removeItem(shelf(key))}catch{/* No room. The field itself still has it. */}
}
