import type { VaultRecord } from './vault.ts'

/** Transport-independent three-way merge. Never infer deletion from a missing row: name what was removed. */
export type Edit = { base:VaultRecord|null, incoming:VaultRecord }
export type Conflict = { base:VaultRecord|null, incoming:VaultRecord|undefined, local:VaultRecord|undefined, keys:string[] }
/** Decides what to take where both sides changed the same thing. */
type Choose = (key:string)=>'local'|'incoming'
type Fields = Record<string,unknown>
const isPlain = (v:unknown):v is Fields => !!v && typeof v==='object' && !Array.isArray(v)
/** Whether two values are stored alike. A whole map with its history is far too large to write out as text for this. */
export function same(a:unknown,b:unknown):boolean {
  if (a===b) return true
  if (!a || !b || typeof a!=='object' || typeof b!=='object') return false
  if (Array.isArray(a)) return Array.isArray(b) && a.length===b.length && a.every((v,i)=>same(v ?? null,b[i] ?? null))
  if (Array.isArray(b)) return false
  // A key without a value is not stored.
  for (const key in a) if (!same((a as Fields)[key],(b as Fields)[key])) return false
  for (const key in b) if ((b as Fields)[key]!==undefined && (a as Fields)[key]===undefined) return false
  return true
}

// Lists that only collect things. What either side added stays, and what either side took out goes.
const lists = ['notes','tags','review','history']
function join(key:string,base:unknown,local:unknown,incoming:unknown) {
  const [a,b,c] = [base,local,incoming].map(list=>Array.isArray(list) ? list : [])
  const texts = (list:unknown[]) => new Set(list.map(x=>JSON.stringify(x)))
  const [inA,inB,inC] = [a,b,c].map(texts)
  const added = c.filter(x=>!inA.has(JSON.stringify(x)) && !inB.has(JSON.stringify(x)))
  const list = [...b.filter(x=>!inA.has(JSON.stringify(x)) || inC.has(JSON.stringify(x))),...added]
  const newest = (name:string) => list.sort((x,y)=>String(y?.[name] ?? '').localeCompare(String(x?.[name] ?? '')))
  if (key==='notes') return newest('at')
  return key==='history' ? newest('updatedAt').slice(0,12) : list
}

function reconcile(base:Fields,local:Fields,incoming:Fields,keys:string[],choose?:Choose,prefix=''):Fields {
  const result = new Map(Object.entries(local))
  for (const key of new Set([...Object.keys(base),...Object.keys(incoming)])) {
    if (!prefix && ['revision','updatedAt'].includes(key)) continue
    const read = (row:Fields)=>Object.hasOwn(row,key) ? row[key] : undefined
    const a=read(base), b=read(local), c=read(incoming)
    if (same(a,c) || same(b,c)) continue
    if (!prefix && lists.includes(key)) result.set(key,join(key,a,b,c))
    else if (isPlain(b) && isPlain(c) && (isPlain(a) || !prefix && key==='fields')) {
      result.set(key,reconcile(isPlain(a) ? a : {},b,c,keys,choose,prefix+key+'.'))
    } else {
      const clash = !same(a,b)
      if (clash) keys.push(prefix+key)
      if (clash && choose?.(prefix+key)!=='incoming') continue
      if (c===undefined) result.delete(key)
      else result.set(key,c)
    }
  }
  return Object.fromEntries(result)
}

function validate(row:VaultRecord) {
  if (!row.id || row.role!=='dm' || row.ownerId!=='dm' || !Number.isSafeInteger(row.revision)
    || row.revision<1 || !Number.isFinite(Date.parse(row.updatedAt))) throw Error('Invalid record metadata')
}

/** The record as a version for the history of `next`. Map scenes that `next` still has are not repeated, as in `revise`. */
function versionFor(next:VaultRecord,{history:_,...row}:VaultRecord) {
  const scenes = row.fields.checkpoints, kept = next.fields.checkpoints
  if (!Array.isArray(scenes) || !Array.isArray(kept) || !scenes.every(s=>kept.some(k=>same(s,k)))) return row
  const {checkpoints:_scenes,...fields} = row.fields
  return {...row,fields}
}
function finish(merged:VaultRecord,local:VaultRecord,incoming:VaultRecord,now:string) {
  const both = [local,incoming].map(row=>versionFor(merged,row)), texts = both.map(row=>JSON.stringify(row))
  // These two are always kept, however old: one of them may hold the only copy of what lost.
  const older = (merged.history ?? []).filter(row=>!texts.includes(JSON.stringify(row))).slice(0,12-both.length)
  return {
    ...merged,revision:Math.max(local.revision,incoming.revision)+1,updatedAt:now,
    history:join('history',[],older,both)
  } as VaultRecord
}

/** `removed` holds the entries that the other side deleted, as they were when both sides were last the same. */
export function mergeEdits(records:VaultRecord[],edits:Edit[],now=new Date().toISOString(),removed:VaultRecord[]=[]) {
  const byId = new Map(records.map(row=>[row.id,row]))
  if (byId.size !== records.length) throw Error('Duplicate local ID')
  const conflicts:Conflict[] = []
  for (const {base,incoming} of edits) {
    validate(incoming)
    if (base) {
      validate(base)
      if (base.id!==incoming.id || incoming.revision<=base.revision) throw Error('Invalid edit base')
    }
    const local = byId.get(incoming.id)
    if (same(local,incoming)) continue
    if ((!local && !base) || (local && same(local,base))) {
      byId.set(incoming.id,incoming)
      continue
    }
    if (!local) {
      conflicts.push({local,base,incoming,keys:['id']})
      continue
    }
    const keys:string[] = []
    const merged = reconcile(base ?? {},local,incoming,keys) as VaultRecord
    if (keys.length) conflicts.push({local,base,incoming,keys:base ? keys : ['id']})
    else if (!same(merged,local)) byId.set(merged.id,finish(merged,local,incoming,now))
  }
  for (const base of removed) {
    const local = byId.get(base.id)
    if (!local) continue
    if (same(local,base)) byId.delete(base.id)
    else conflicts.push({local,base,incoming:undefined,keys:['id']})
  }
  return {records:[...byId.values()],conflicts}
}

/** What differs between two versions of which neither can simply win: the places the DM has to choose for. */
export function clashes({base,local,incoming}:Conflict):string[] {
  const keys:string[] = []
  if (local && incoming) reconcile(base ?? {},local,incoming,keys)
  return keys
}

/** One entry from two versions, with the choices of the DM. The version that lost is in its history. */
export function resolve({base,local,incoming}:Conflict,choose:Choose,now=new Date().toISOString()):VaultRecord {
  if (!local || !incoming) throw Error('There is only one version')
  const merged = reconcile(base ?? {},local,incoming,[],choose) as VaultRecord
  return finish(merged,local,incoming,now)
}
