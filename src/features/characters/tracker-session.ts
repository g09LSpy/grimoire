// Tracker changes of one open sheet: shown at once, noted on this device at once, and saved together a little later.
// Every save of the vault also makes a recovery snapshot, and only twenty are kept. One save per tap would push them out.
import type {VaultRecord as Row} from '../../sync/vault.ts'
import {bridge} from './tracker-bridge.ts'
import {recordTrackers,type Limits,type Trackers} from './trackers.ts'

const noteKey='grimoire-trackers'
export const idleSeconds=20

type Note={id:string,before:string,trackers:Trackers,limits:Limits}
// What the entry said before. If that changed elsewhere, a note left behind by a crash is out of date.
const stateOf=(r:Row)=>JSON.stringify([r.fields.trackers,(r.fields.hero as any)?.current,(r.fields.hero as any)?.temporary,
  (r.fields.hero as any)?.conditions])

function readNote():Note|undefined{
  try{
    const note=JSON.parse(localStorage.getItem(noteKey)||'null')
    if(typeof note?.id==='string'&&typeof note.trackers==='object'&&Array.isArray(note.trackers.slots))return note
  }catch{/* An unreadable note is no note. */}
}

export type TrackerSession={
  change:(next:Trackers)=>void
  undo:()=>Trackers|undefined
  canUndo:()=>boolean
  pending:()=>boolean
  flush:()=>Promise<void>
  /** Stop trying here. The note on this device stays, and the next visit to Characters saves it. */
  leave:()=>void
}

type Host={trackers:()=>Trackers,limits:()=>Limits,row:()=>Row,saved:(rows:Row[])=>void,failed:(err:unknown)=>void}

export function trackerSession(host:Host):TrackerSession{
  const past:Trackers[]=[]
  let timer:ReturnType<typeof setTimeout>|undefined,saving:Promise<void>|undefined,latest:Trackers|undefined

  async function write(){
    while(latest){
      const next=latest,max=host.limits(),id=host.row().id
      host.saved(await bridge.saveQuietly(id,row=>recordTrackers(row,next,max)))
      // Taps made during the save are still waiting and need another round.
      if(latest===next){latest=undefined;localStorage.removeItem(noteKey)}
      else note(latest!)
    }
  }
  function flush(){
    clearTimeout(timer)
    return saving??=write().finally(()=>{saving=undefined})
  }
  function later(){
    clearTimeout(timer)
    timer=setTimeout(()=>flush().catch(err=>{host.failed(err);later()}),idleSeconds*1000)
  }
  function note(trackers:Trackers){
    const left:Note={id:host.row().id,before:stateOf(host.row()),trackers,limits:host.limits()}
    localStorage.setItem(noteKey,JSON.stringify(left))
  }
  function store(next:Trackers){
    latest=next
    try{note(next);later()}
    // Without room for the note the vault itself is the only safe place.
    catch{void flush().catch(host.failed)}
  }
  return {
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
    leave:()=>clearTimeout(timer)
  }
}

/** Saves what a crash or a closed window left behind. Returns the new entries, or undefined when there is nothing. */
export async function recoverTrackers(rows:Row[]):Promise<Row[]|undefined>{
  const note=readNote()
  if(!note)return
  const row=rows.find(r=>r.id===note.id)
  // Another campaign may be open. The note waits for its own one.
  if(!row)return
  const current=stateOf(row)===note.before&&!!row.fields.hero
  const saved=current?await bridge.saveQuietly(note.id,r=>recordTrackers(r,note.trackers,note.limits)):undefined
  localStorage.removeItem(noteKey)
  return saved
}
