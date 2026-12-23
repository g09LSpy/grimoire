// The changes of one open fight: shown at once, noted on this device at once, and saved together a little later.
// It works like the session of a character sheet (see ../characters/tracker-session.ts). A fight and the hit points of
// its characters are always saved together, and of a character only what a fight can change.
import type {VaultRecord as Row} from '../../sync/vault.ts'
import {registerHomebrew} from '../characters/homebrew.ts'
import {bridge} from '../characters/tracker-bridge.ts'
import {idleSeconds} from '../characters/tracker-session.ts'
import type {Trackers} from '../characters/trackers.ts'
import {castOf,recordFight,sheetOf,trackersOf,vitalOf,withVital,type Vital} from './cast.ts'
import {idOf,type Cast,type State} from './model.ts'

export type FightHost={row:()=>Row,cast:()=>Cast,/** The entries as they are after a save. */ saved:(rows:Row[])=>void}
export type FightSession={
  id:string,state:()=>State,
  change:(next:State)=>void,undo:()=>boolean,redo:()=>boolean,canUndo:()=>boolean,canRedo:()=>boolean,
  pending:()=>boolean,flush:()=>Promise<void>,
  /** Never save from here again. A change that could not be saved stays in its note, and `recoverFights` finds it. */
  end:()=>void
}
/** `vitals`: only of the characters this fight changed. `ids`: everyone `before` speaks of. */
export type Note={key:string,vault:string,id:string,owner:string,at:number,before:string,ids:string[],
  foes:State['foes'],fight:State['fight'],vitals:Record<string,Vital>}

const prefix='grimoire-fight/'
const mostSteps=100
// This window. Its lock tells other windows that its notes are still in use.
const me=crypto.randomUUID()
const lockOf=(owner:string)=>prefix+owner
const locks=():LockManager|undefined=>globalThis.navigator?.locks
let announced=false
function announce(){
  if(announced)return
  announced=true
  locks()?.request(lockOf(me),()=>new Promise(()=>{})).catch(()=>{announced=false})
}
/** Without locks a note counts as in use for a minute after its last change. */
async function inUse(note:Note){
  if(note.owner===me)return note.key===openKey
  const manager=locks()
  if(!manager)return Date.now()-note.at<60000
  return !!(await manager.query()).held?.some(lock=>lock.name===lockOf(note.owner))
}

// ---- Comparing
const isPlain=(v:unknown):v is Record<string,unknown>=>!!v&&typeof v==='object'&&!Array.isArray(v)
// A vault may hand back the same values in another order.
const canon=(value:unknown)=>JSON.stringify(value,(_key,v)=>
  isPlain(v)?Object.fromEntries(Object.keys(v).sort().map(k=>[k,v[k]])):v)
const vital=(t?:Vital)=>canon(t?vitalOf(t):null)
// The time and number of a save always differ, so they do not count.
function fightText(row:Row){
  const fight=isPlain(row.fields.fight)?{...row.fields.fight,burst:undefined}:null
  return canon([row.fields.foes,fight])
}
/** What the vault says about a fight and its characters. If that changed elsewhere, a note or a step back may not fit. */
const printOf=(row:Row,ids:string[],trackers:(id:string)=>Vital|undefined)=>
  canon([fightText(row),[...ids].sort().map(id=>[id,vital(trackers(id))])])

// ---- Notes
// Notes the device had no room for. They last as long as the window does.
const unwritten=new Map<string,Note>()
const isNumber=(v:unknown)=>typeof v==='number'&&Number.isFinite(v)
const isVital=(v:unknown)=>isPlain(v)&&(v.hp===null||isNumber(v.hp))&&typeof v.conditions==='string'&&
  [v.temp,v.successes,v.failures,v.exhaustion].every(isNumber)
function readNote(key:string):Note|undefined{
  try{
    const n=unwritten.get(key)??JSON.parse(localStorage.getItem(key)||'null')
    const whole=isPlain(n)&&[n.id,n.vault,n.owner,n.before].every(x=>typeof x==='string')&&isNumber(n.at)&&Array.isArray(n.ids)&&
      Array.isArray(n.foes)&&n.foes.every(isPlain)&&isPlain(n.fight)&&Array.isArray(n.fight.units)&&
      n.fight.units.every(u=>isPlain(u)&&typeof u.key==='string')&&isPlain(n.vitals)&&Object.values(n.vitals).every(isVital)
    if(whole)return {...n as Note,key}
  }catch{/* An unreadable note is no note. */}
}
function notes():Note[]{
  const stored=Array.from({length:localStorage.length},(_,i)=>localStorage.key(i)!).filter(k=>k.startsWith(prefix))
  return [...new Set([...stored,...unwritten.keys()])].map(readNote).filter(n=>n!==undefined)
    .filter(n=>n.vault===bridge.vault()).sort((a,b)=>b.at-a.at)
}
function forget(key:string){
  unwritten.delete(key)
  localStorage.removeItem(key)
}

// ---- Undo that outlives the page: per vault and fight, as long as the app runs
type Steps={past:State[],future:State[],/** The vault as it must be for these steps to fit. */ mark:string,ids:string[],
  /** Each character as they joined. A step back to before that gives them these values again. */ joined:Record<string,Vital>}
const kept=new Map<string,Steps>()

const reason=(err:unknown)=>err instanceof Error?err.message:String(err)
let open:FightSession|undefined,openKey=''

/** Opens the session of a fight and ends the one before. `state` comes fresh from `openState`. */
export function fightSession(host:FightHost,state:State):FightSession{
  open?.end()
  const {id}=host.row(),vault=bridge.vault()
  // Every session has a note of its own. One left by a failed save must wait for the DM, not be written over.
  const key=prefix+[vault,id,me,crypto.randomUUID()].map(encodeURIComponent).join('/')
  const place=JSON.stringify([vault,id])
  // `base` is what the vault holds, `wanted` what it should hold. Characters stay in both when a step back takes them
  // out of the fight, because the damage they took has to be undone on their sheet as well.
  const base:Record<string,Vital|undefined>={},wanted:Record<string,Trackers>={}
  let stored=host.row(),latest:State|undefined
  let timer:ReturnType<typeof setTimeout>|undefined,saving:Promise<void>|undefined
  let ended=false,failures=0,marked=''

  function follow(next:State){
    for(const [hero,t] of Object.entries(next.heroes)){
      if(!(hero in base))base[hero]=sheetOf(host.cast(),hero)
      wanted[hero]=t
      steps.joined[hero]??=vitalOf(base[hero]??t)
    }
  }
  for(const [hero,t] of Object.entries(state.heroes))base[hero]=wanted[hero]=t
  const before=()=>printOf(stored,Object.keys(base),hero=>base[hero])
  const changed=()=>Object.keys(wanted).filter(hero=>vital(wanted[hero])!==vital(base[hero]))

  const last=kept.get(place),fits=last&&printOf(stored,last.ids,hero=>state.heroes[hero]??sheetOf(host.cast(),hero))===last.mark
  const steps:Steps=last&&fits?last:{past:[],future:[],mark:'',ids:[],joined:{}}
  kept.set(place,steps)
  if(fits)for(const hero of steps.ids)if(!(hero in base)){
    const t=sheetOf(host.cast(),hero)
    if(t)base[hero]=wanted[hero]=t
  }
  follow(state)

  function note(){
    const left:Note={key,vault,id,owner:me,at:Date.now(),before:before(),ids:Object.keys(base),foes:state.foes,fight:state.fight,
      vitals:Object.fromEntries(changed().map(hero=>[hero,vitalOf(wanted[hero])]))}
    try{
      localStorage.setItem(key,JSON.stringify(left))
      unwritten.delete(key)
      return true
    }catch{
      unwritten.set(key,left)
      return false
    }
  }
  async function write(){
    while(latest&&!ended){
      const next=latest,cast=host.cast(),values={...wanted},touched=changed()
      if(bridge.vault()!==vault)throw Error('Another vault is open.')
      const now=await bridge.saveRows([]),row=now.find(r=>r.id===id)
      if(!row)throw Error('Entry no longer available.')
      if(fightText(row)!==fightText(stored))throw Error('This fight was changed elsewhere. Open it again to choose which one to keep.')
      // Someone deleted since then has no sheet any more. The fight goes on without it.
      const heroes=touched.filter(hero=>now.some(r=>r.id===hero))
      const rows=await bridge.saveRows([{id,change:r=>recordFight(r,next,cast)},
        ...heroes.map(hero=>({id:hero,change:(r:Row)=>withVital(r,values[hero])??r}))])
      stored=rows.find(r=>r.id===id)??stored
      Object.assign(base,values)
      if(latest===next){latest=undefined;forget(key)}
      // Changes made during the save are still waiting and need another round.
      else note()
      try{host.saved(rows)}catch(err){bridge.notify(reason(err))}
    }
  }
  async function flush(){
    clearTimeout(timer)
    do await(saving??=write().then(()=>{failures=0}).finally(()=>{saving=undefined}))
    while(latest&&!ended)
  }
  const problem=(err:unknown)=>(unwritten.has(key)?'The last changes of this fight are not saved yet, and this device has no room to keep them. Leave this window open. ':
    'The last changes of this fight are kept on this device, but are not in the vault yet. ')+reason(err)
  function failed(err:unknown){
    if(ended)return
    bridge.notify(problem(err))
    later()
  }
  function later(){
    clearTimeout(timer)
    if(!ended)timer=setTimeout(()=>flush().catch(failed),idleSeconds*1000)
  }
  function store(next:State){
    state=latest=next
    follow(next)
    // Without room for the note the vault itself is the only safe place.
    if(note())later()
    else if(!ended)void flush().catch(failed)
  }
  /** An earlier or later state, with everything on the sheets that a fight does not touch as it is now. */
  function fitted(old:State):State{
    const heroes:Record<string,Trackers>={}
    const ids=new Set([...Object.keys(old.heroes),...old.fight.units.filter(u=>u.is==='hero').map(u=>idOf(u.key))])
    for(const hero of ids){
      const now=state.heroes[hero]??wanted[hero]??old.heroes[hero]
      if(now)heroes[hero]=old.heroes[hero]?{...now,...vitalOf(old.heroes[hero])}:now
    }
    return {...old,heroes}
  }
  function step(from:State[],to:State[]){
    const next=from.pop()
    if(!next)return false
    to.push(state)
    for(const hero of Object.keys(state.heroes))if(!next.heroes[hero])wanted[hero]={...wanted[hero],...steps.joined[hero]}
    store(fitted(next))
    return true
  }
  function whenHidden(ev:Event){
    // The page may never come back. If this fails, the note on this device remains.
    if((document.hidden||ev.type==='pagehide')&&latest)flush().catch(later)
  }
  const session:FightSession={
    id,
    state:()=>state,
    change(next){
      if(next===state)return
      steps.past.push(state)
      if(steps.past.length>mostSteps)steps.past.shift()
      steps.future.length=0
      store(next)
    },
    undo:()=>step(steps.past,steps.future),
    redo:()=>step(steps.future,steps.past),
    canUndo:()=>steps.past.length>0,
    canRedo:()=>steps.future.length>0,
    pending:()=>!!latest,
    flush,
    end(){
      if(ended)return
      ended=true
      clearTimeout(timer)
      globalThis.document?.removeEventListener('visibilitychange',whenHidden)
      globalThis.window?.removeEventListener('pagehide',whenHidden)
      // A change that waits in its note may still reach the vault, and then these steps fit again.
      const row=latest?recordFight(stored,latest,host.cast()):stored
      steps.ids=Object.keys(wanted)
      steps.mark=printOf(row,steps.ids,hero=>wanted[hero])
      if(open===session){open=undefined;openKey=''}
    }
  }
  open=session
  openKey=key
  announce()
  globalThis.document?.addEventListener('visibilitychange',whenHidden)
  globalThis.window?.addEventListener('pagehide',whenHidden)
  bridge.settle=async()=>{
    if(ended||!latest)return true
    try{await flush();return true}catch(err){
      later()
      if(++failures>1)return true
      bridge.notify(problem(err)+' Try again to leave anyway.')
      return false
    }
  }
  bridge.leave=async()=>{
    if(ended)return
    try{if(latest)await flush()}catch(err){bridge.notify(problem(err))}
    session.end()
  }
  return session
}

// ---- After a crash
const stateOf=(note:Note):State=>({foes:note.foes,fight:note.fight,heroes:{}})
const vitalsIn=(rows:Row[],cast:Cast)=>(id:string)=>{
  const row=rows.find(r=>r.id===id)
  return row&&trackersOf(row,cast)
}
function nothingNew(note:Note,row:Row,rows:Row[],cast:Cast){
  const now=vitalsIn(rows,cast)
  return fightText(recordFight(row,stateOf(note),cast))===fightText(row)&&
    Object.entries(note.vitals).every(([id,v])=>!now(id)||vital(now(id))===vital(v))
}

export type Recovered={/** The entries after saving, when something was saved. */ rows?:Row[],
  /** Changes that no longer fit, because the fight or a character was changed elsewhere since, or that could not be saved
   * now either. The DM decides. */ outdated:Note[]}

/** Looks for changes that a crash, a closed window or a failed save left behind, and saves those that still fit.
 * Notes of other vaults, other campaigns, deleted fights and windows that are still open are left alone. */
export async function recoverFights(rows:Row[]):Promise<Recovered>{
  const out:Recovered={outdated:[]},left=notes().filter(note=>rows.some(r=>r.id===note.id))
  if(!left.length)return out
  // Hit points of homebrew classes need their hit dice.
  await registerHomebrew(rows)
  for(const note of left){
    const all=out.rows??rows,row=all.find(r=>r.id===note.id)
    if(!row||await inUse(note))continue
    const cast=castOf(all)
    if(nothingNew(note,row,all,cast))dropNote(note)
    else if(printOf(row,note.ids,vitalsIn(all,cast))!==note.before)out.outdated.push(note)
    else try{out.rows=await useNote(note)}
    // The note stays, and the other fights still get their turn.
    catch(err){
      bridge.notify('The last changes of “'+row.title+'” are kept on this device, but are not in the vault yet. '+reason(err))
      out.outdated.push(note)
    }
  }
  return out
}
/** Saves a note over what the vault has now. The versions before it stay in the history. */
export async function useNote(note:Note):Promise<Row[]>{
  const now=await bridge.saveRows([])
  await registerHomebrew(now)
  const cast=castOf(now),heroes=Object.keys(note.vitals).filter(id=>now.some(r=>r.id===id))
  const rows=await bridge.saveRows([{id:note.id,change:r=>recordFight(r,stateOf(note),cast)},
    ...heroes.map(id=>({id,change:(r:Row)=>withVital(r,note.vitals[id])??r}))])
  dropNote(note)
  return rows
}
export const dropNote=(note:Note)=>forget(note.key)
