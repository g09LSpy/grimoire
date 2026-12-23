// What was typed or ticked on the page of an evening, saved one after the other and without drawing the app again.
// Text waits a moment, so that a sentence is one save. What cannot be saved waits here until it can.
import type {VaultRecord as Row} from '../../sync/vault.ts'
import {bridge} from '../characters/tracker-bridge.ts'

export type Change={id:string,change:(row:Row)=>Row}
export type Desk={
  rows:()=>Row[],
  /** Text of a field that is not in the vault yet. */ typed:(name:string)=>string|undefined,
  type:(name:string,text:string)=>void,
  /** Saves what was typed first, then these. */ save:(changes:Change[],added?:Row[])=>Promise<Row[]>,
  flush:()=>Promise<void>,
  /** Reads the entries again, after somebody else saved. */ reload:()=>Promise<unknown>,
  close:()=>Promise<void>
}
const pause=700,busyText='Another change is being saved.'
const reason=(err:unknown)=>err instanceof Error?err.message:String(err)
// Text that no save took, for as long as the app runs: "vault|session" to its fields.
const left=new Map<string,Map<string,string>>()

/** `write` puts one typed field into the entry. `told` hears how saving goes. */
export function openDesk(id:string,rows:Row[],write:(row:Row,name:string,text:string)=>Row,told:(state:'waiting'|'saved'|'failed',text?:string)=>void):Desk{
  const place=bridge.vault()+'|'+id
  let waiting=left.get(place)??new Map<string,string>()
  let chain:Promise<unknown>=Promise.resolve(),timer:ReturnType<typeof setTimeout>|undefined,closed=false,refused=false
  left.delete(place)

  async function store(changes:Change[],added:Row[]=[]){
    // Another save of the app takes a moment. A click may not get lost over that.
    for(let tries=0;;tries++)try{return rows=await bridge.saveRows(changes,added)}catch(err){
      if(reason(err)!==busyText||tries>=(closed?3:40))throw err
      await new Promise(done=>setTimeout(done,75))
    }
  }
  const inTurn=<T>(work:()=>Promise<T>)=>{
    const next=chain.then(work,work)
    chain=next.catch(()=>{})
    return next
  }
  const fill=(row:Row,fields:Map<string,string>)=>[...fields].reduce((r,[name,text])=>write(r,name,text),row)
  /** Everything that waits, together with these changes in one save. */
  const put=(changes:Change[],added?:Row[])=>inTurn(async()=>{
    clearTimeout(timer)
    const taken=waiting
    waiting=new Map()
    const mine=changes.filter(c=>c.id===id),others=changes.filter(c=>c.id!==id)
    const own=taken.size||mine.length?[{id,change:(r:Row)=>mine.reduce((x,c)=>c.change(x),fill(r,taken))}]:[]
    try{
      const next=await store([...own,...others],added)
      if(!waiting.size)told('saved')
      refused=false
      return next
    }catch(err){
      // What was typed since then is newer.
      waiting=new Map([...taken,...waiting])
      if(waiting.size)told('failed',reason(err))
      throw err
    }
  })
  const flush=async()=>{if(waiting.size)await put([]);else await chain}
  const later=()=>{
    clearTimeout(timer)
    timer=setTimeout(()=>{flush().catch(()=>{if(!closed){clearTimeout(timer);timer=setTimeout(later,4000)}})},pause)
  }
  const hidden=(ev:Event)=>{if(waiting.size&&(document.hidden||ev.type==='pagehide'))flush().catch(()=>{})}
  const unload=(ev:BeforeUnloadEvent)=>{
    if(!waiting.size)return
    flush().catch(()=>{})
    ev.preventDefault()
    ev.returnValue=true
  }
  document.addEventListener('visibilitychange',hidden)
  window.addEventListener('pagehide',hidden)
  window.addEventListener('beforeunload',unload)

  const settle=async()=>{
    try{await flush();return true}catch(err){
      bridge.notify('Your last words are not saved yet. '+reason(err)+(refused?' They are kept here until you come back.':' Try once more to leave anyway.'))
      if(refused)return true
      refused=true
      return false
    }
  }
  const close=async()=>{
    if(closed)return
    closed=true
    await flush().catch(()=>{})
    clearTimeout(timer)
    if(waiting.size)left.set(place,waiting)
    document.removeEventListener('visibilitychange',hidden)
    window.removeEventListener('pagehide',hidden)
    window.removeEventListener('beforeunload',unload)
    if(bridge.settle===settle)bridge.settle=async()=>true
    if(bridge.leave===close)bridge.leave=async()=>{}
  }
  bridge.settle=settle
  bridge.leave=close
  if(waiting.size)later()
  return {
    rows:()=>rows,typed:name=>waiting.get(name),
    type(name,text){waiting.set(name,text);told('waiting');later()},
    save:put,flush,
    reload:()=>inTurn(()=>store([])),
    close
  }
}
