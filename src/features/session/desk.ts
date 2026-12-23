// What was typed or ticked on the page of an evening, saved one after the other and without drawing the app again.
// Text waits a moment, so that a sentence is one save. What cannot be saved waits here until it can.
import type {VaultRecord as Row} from '../../sync/vault.ts'
import {bridge} from '../characters/tracker-bridge.ts'
import {patiently} from './note.ts'

export type Change={id:string,change:(row:Row)=>Row}
export type Desk={
  rows:()=>Row[],
  /** Text of a field that is not in the vault yet. */ typed:(name:string)=>string|undefined,
  type:(name:string,text:string)=>void,
  /** Saves what was typed first, then these. */ save:(changes:Change[],added?:Row[])=>Promise<Row[]>,
  flush:()=>Promise<void>,
  /** The earlier words that still wait for a decision. */ lose:(list:Lost[])=>void,
  /** Reads the entries again, after somebody else saved. */ reload:()=>Promise<unknown>,
  close:()=>Promise<void>
}
const pause=700
const reason=(err:unknown)=>err instanceof Error?err.message:String(err)

/** Words that no save took. They wait on this device until the DM decides. `raws` tells which line of a list they were for. */
export type Lost={name:string,text:string,raws?:string[]}
const shelf=(id:string)=>'grimoire-words/'+bridge.vault()+'|'+id
export function lostWords(id:string):Lost[]{
  try{
    const list=JSON.parse(localStorage.getItem(shelf(id))||'[]')
    return Array.isArray(list)?list.filter(x=>typeof x?.name==='string'&&typeof x.text==='string'):[]
  }catch{return []}
}
function keepWords(id:string,list:Lost[]){
  try{
    if(list.length)localStorage.setItem(shelf(id),JSON.stringify(list))
    else localStorage.removeItem(shelf(id))
    return true
  }catch{return false}
}

/** `write` puts one typed field into the entry. `told` hears how saving goes. */
export function openDesk(id:string,rows:Row[],write:(row:Row,name:string,text:string)=>Row,told:(state:'waiting'|'saved'|'failed',text?:string)=>void,
  rawsOf:(name:string)=>string[]|undefined):Desk{
  let waiting=new Map<string,string>(),taking=new Map<string,string>(),kept=false
  let chain:Promise<unknown>=Promise.resolve(),timer:ReturnType<typeof setTimeout>|undefined,closed=false,refused=false

  // Earlier words that still wait for a decision stay beside these.
  let before=lostWords(id)
  const keep=()=>{kept=keepWords(id,[...before,...[...new Map([...taking,...waiting])].map(([name,text])=>({name,text,raws:rawsOf(name)}))])}
  const store=async(changes:Change[],added:Row[]=[])=>rows=await patiently(()=>bridge.saveRows(changes,added),closed?3:40)
  const inTurn=<T>(work:()=>Promise<T>)=>{
    const next=chain.then(work,work)
    chain=next.catch(()=>{})
    return next
  }
  const fill=(row:Row,fields:Map<string,string>)=>[...fields].reduce((r,[name,text])=>write(r,name,text),row)
  /** Everything that waits, together with these changes in one save. */
  const put=(changes:Change[],added?:Row[])=>inTurn(async()=>{
    clearTimeout(timer)
    const taken=taking=waiting
    waiting=new Map()
    const mine=changes.filter(c=>c.id===id),others=changes.filter(c=>c.id!==id)
    const own=taken.size||mine.length?[{id,change:(r:Row)=>mine.reduce((x,c)=>c.change(x),fill(r,taken))}]:[]
    try{
      const next=await store([...own,...others],added)
      taking=new Map()
      if(kept){keepWords(id,before);kept=false}
      if(!waiting.size)told('saved')
      refused=false
      return next
    }catch(err){
      // What was typed since then is newer.
      waiting=new Map([...taken,...waiting])
      taking=new Map()
      if(waiting.size){keep();told('failed',reason(err))}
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
    if(!waiting.size&&!taking.size)return
    keep()
    flush().catch(()=>{})
    if(kept)return
    ev.preventDefault()
    ev.returnValue=true
  }
  document.addEventListener('visibilitychange',hidden)
  window.addEventListener('pagehide',hidden)
  window.addEventListener('beforeunload',unload)

  const settle=async()=>{
    try{await flush();return true}catch(err){
      bridge.notify('Your last words are not saved yet. '+reason(err)+(refused?' They are kept on this device, and this session offers them when you come back.':' Try once more to leave anyway.'))
      if(refused)return true
      refused=true
      return false
    }
  }
  let closing:Promise<void>|undefined
  // Whoever asks later waits for the same end.
  const close=()=>closing??=end()
  async function end(){
    closed=true
    await flush().catch(()=>{})
    clearTimeout(timer)
    if(waiting.size)keep()
    document.removeEventListener('visibilitychange',hidden)
    window.removeEventListener('pagehide',hidden)
    window.removeEventListener('beforeunload',unload)
    if(bridge.settle===settle)bridge.settle=async()=>true
    if(bridge.leave===close)bridge.leave=async()=>{}
  }
  bridge.settle=settle
  bridge.leave=close
  return {
    rows:()=>rows,typed:name=>waiting.get(name)??taking.get(name),
    type(name,text){waiting.set(name,text);told('waiting');later()},
    save:put,flush,lose(list){before=list;keep()},
    reload:()=>inTurn(()=>store([])),
    close
  }
}
