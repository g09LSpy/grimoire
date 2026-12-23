// Puts an edit on top of the entry as it is now. An editor may have opened before something else was saved.
import type {VaultRecord as Row} from '../sync/vault.ts'
import {revise} from './journal.ts'

type Plain=Record<string,unknown>
const isPlain=(v:unknown):v is Plain=>!!v&&typeof v==='object'&&!Array.isArray(v)
const same=(a:unknown,b:unknown):boolean=>{
  if(a===b)return true
  if(!isPlain(a)||!isPlain(b))return JSON.stringify(a)===JSON.stringify(b)
  return [...new Set([...Object.keys(a),...Object.keys(b)])].every(k=>same(a[k],b[k]))
}
const version=(r:Row)=>r.revision+' '+r.updatedAt

/** Every value that only one side changed is taken from that side. Undefined when both changed the same one. */
function merged(base:Plain,mine:Plain,now:Plain):Plain|undefined{
  const out:Plain={}
  for(const k of new Set([...Object.keys(now),...Object.keys(mine)])){
    let value=same(mine[k],base[k])?now[k]:mine[k]
    if(!same(mine[k],base[k])&&!same(now[k],base[k])&&!same(mine[k],now[k])){
      const parts=[base[k],mine[k],now[k]]
      value=parts.every(isPlain)?merged(...parts as [Plain,Plain,Plain]):undefined
      if(value===undefined)return
    }
    if(value!==undefined)Object.defineProperty(out,k,{value,enumerable:true,writable:true,configurable:true})
  }
  return out
}

const content=({history:_history,revision:_revision,updatedAt:_at,...rest}:Row)=>rest

/** `mine` was made from `base`, and `now` is what the vault holds. Throws rather than losing either side. */
export function settle(mine:Row,base:Row|undefined,now:Row):Row{
  if(mine===now||base&&version(base)===version(now))return mine
  const both=base&&merged(content(base),content(mine),content(now))
  if(!both)throw Error('“'+now.title+'” was changed while you had it open. Copy what you wrote, then open the entry again.')
  const gone=Object.keys(content(now)).filter(k=>!(k in both)).map(k=>[k,undefined])
  return revise(now,{...Object.fromEntries(gone),...both})
}

/** `rows` with the changed ones in place and new ones at the end. Only pass what was changed: every other entry stays
 * as it is now, whatever an editor still remembers of it. `opened` holds the entries the changes were made from. */
export function withChanges(rows:Row[],changed:Row[],opened:Row[]=[]):Row[]{
  const updates=new Map(changed.map(r=>[r.id,r])),known=new Map(opened.map(r=>[r.id,r]))
  const next=rows.map(now=>{
    const mine=updates.get(now.id)
    updates.delete(now.id)
    return mine?settle(mine,known.get(now.id)??mine.history?.[0] as Row|undefined,now):now
  })
  return [...next,...updates.values()]
}
