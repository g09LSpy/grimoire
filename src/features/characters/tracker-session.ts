// Tracker changes of one open sheet: shown at once, noted on this device at once, and saved together a little later.
// The note is a safety net for a crash or a closed window. It belongs to one vault, one character and one window.
import type {VaultRecord as Row} from '../../sync/vault.ts'
import {bridge} from './tracker-bridge.ts'
import {recordTrackers,type Limits,type Trackers} from './trackers.ts'

const prefix='grimoire-trackers/'
export const idleSeconds=20
// This window. Its lock tells other windows that its notes are still in use.
const me=crypto.randomUUID()
const lockOf=(owner:string)=>'grimoire-sheet/'+owner
const locks=():LockManager|undefined=>globalThis.navigator?.locks
let announced=false
function announce(){
  if(announced)return
  announced=true
  locks()?.request(lockOf(me),()=>new Promise(()=>{})).catch(()=>{announced=false})
}
/** Without locks a note counts as in use for a minute after its last change. */
async function inUse(note:Note){
  if(note.owner===me)return open?.id===note.id
  const manager=locks()
  if(!manager)return Date.now()-note.at<60000
  return !!(await manager.query()).held?.some(lock=>lock.name===lockOf(note.owner))
}

export type Note={key:string,vault:string,id:string,owner:string,at:number,before:string,trackers:Trackers,limits:Limits}
// What the entry said before. If that changed elsewhere, a note left behind by a crash is out of date.
const stateOf=(r:Row)=>JSON.stringify([r.fields.trackers,(r.fields.hero as any)?.current,(r.fields.hero as any)?.temporary,
  (r.fields.hero as any)?.conditions])
const keyOf=(id:string)=>prefix+[bridge.vault(),id,me].map(encodeURIComponent).join('/')

function readNote(key:string):Note|undefined{
  try{
    const note=JSON.parse(localStorage.getItem(key)||'null')
    if(typeof note?.id==='string'&&typeof note.trackers==='object'&&Array.isArray(note.trackers.slots))return {...note,key}
  }catch{/* An unreadable note is no note. */}
}
function notes():Note[]{
  const keys=Array.from({length:localStorage.length},(_,i)=>localStorage.key(i)!).filter(k=>k.startsWith(prefix))
  return keys.map(readNote).filter(n=>n!==undefined).filter(n=>n.vault===bridge.vault()).sort((a,b)=>b.at-a.at)
}

export type TrackerSession={
  id:string
  change:(next:Trackers)=>void
  undo:()=>Trackers|undefined
  canUndo:()=>boolean
  pending:()=>boolean
  flush:()=>Promise<void>
  /** Never save from here again. A change that could not be saved stays in its note, and Characters offers it later. */
  end:()=>void
}

type Host={trackers:()=>Trackers,limits:()=>Limits,row:()=>Row,saved:(rows:Row[])=>void}

const reason=(err:unknown)=>err instanceof Error?err.message:String(err)
const kept='The last hit points and slots are kept on this device, but are not in the vault yet. '
let open:TrackerSession|undefined

/** Opens the session of a sheet and ends the one before. */
export function trackerSession(host:Host):TrackerSession{
  const past:Trackers[]=[],id=host.row().id
  let timer:ReturnType<typeof setTimeout>|undefined,saving:Promise<void>|undefined,latest:Trackers|undefined
  let ended=false,failures=0

  async function write(){
    while(latest&&!ended){
      const next=latest,max=host.limits()
      const rows=await bridge.saveQuietly(id,row=>recordTrackers(row,next,max)),done=latest===next
      if(done){latest=undefined;localStorage.removeItem(keyOf(id))}
      host.saved(rows)
      // Taps made during the save are still waiting and need another round.
      if(!done)note(latest!)
    }
  }
  function flush(){
    clearTimeout(timer)
    return saving??=write().then(()=>{failures=0}).finally(()=>{saving=undefined})
  }
  function failed(err:unknown){
    if(ended)return
    bridge.notify(kept+reason(err))
    later()
  }
  function later(){
    clearTimeout(timer)
    if(!ended)timer=setTimeout(()=>flush().catch(failed),idleSeconds*1000)
  }
  function note(trackers:Trackers){
    const left={vault:bridge.vault(),id,owner:me,at:Date.now(),before:stateOf(host.row()),trackers,limits:host.limits()}
    localStorage.setItem(keyOf(id),JSON.stringify(left))
  }
  function store(next:Trackers){
    latest=next
    try{note(next);later()}
    // Without room for the note the vault itself is the only safe place.
    catch{void flush().catch(failed)}
  }
  const session:TrackerSession={
    id,
    change(next){
      past.push(host.trackers())
      if(past.length>50)past.shift()
      store(next)
    },
    undo(){
      const last=past.pop()
      if(last)store(last)
      return last
    },
    canUndo:()=>past.length>0,
    pending:()=>!!latest,
    flush,
    end(){
      ended=true
      clearTimeout(timer)
      if(open===session)open=undefined
    }
  }
  open?.end()
  open=session
  announce()
  bridge.settle=async()=>{
    if(ended||!session.pending())return true
    try{await flush();return true}catch(err){
      later()
      if(++failures>1)return true
      bridge.notify(kept+reason(err)+' Try again to leave anyway.')
      return false
    }
  }
  bridge.leave=async()=>{
    if(ended)return
    try{if(session.pending())await flush()}catch(err){bridge.notify(kept+reason(err))}
    session.end()
  }
  return session
}

const applied=(note:Note)=>(row:Row)=>recordTrackers(row,note.trackers,note.limits)
// Only what the note would change. The time and number of the save always differ.
function valuesOf(r:Row){
  const {burst:_burst,...trackers}=r.fields.trackers as Record<string,unknown>
  const {current,temporary,conditions}=r.fields.hero as Record<string,unknown>
  return JSON.stringify([trackers,current,temporary,conditions])
}
const nothingNew=(note:Note,row:Row)=>!!row.fields.trackers&&valuesOf(applied(note)(row))===valuesOf(row)

export type Recovered={/** The entries after saving, when something was saved. */ rows?:Row[],
  /** Changes that no longer fit, because the character was changed elsewhere since. The DM decides. */ outdated:Note[]}

/** Looks for changes that a crash, a closed window or a failed save left behind, and saves those that still fit.
 * Notes of other vaults, other campaigns and windows that are still open are left alone. */
export async function recoverTrackers(rows:Row[]):Promise<Recovered>{
  const out:Recovered={outdated:[]}
  for(const note of notes()){
    const row=(out.rows??rows).find(r=>r.id===note.id)
    if(!row?.fields.hero||await inUse(note))continue
    if(nothingNew(note,row))localStorage.removeItem(note.key)
    else if(stateOf(row)!==note.before)out.outdated.push(note)
    else out.rows=await useNote(note)
  }
  return out
}
/** Saves a note over what the character has now. The version before it stays in the history. */
export async function useNote(note:Note):Promise<Row[]>{
  const rows=await bridge.saveQuietly(note.id,applied(note))
  dropNote(note)
  return rows
}
export const dropNote=(note:Note)=>localStorage.removeItem(note.key)
