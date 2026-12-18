import type { VaultRecord } from './vault.ts'

/** Transport-independent three-way merge. Never infer deletion from a missing row. */
export type Edit = { base:VaultRecord|null, incoming:VaultRecord }
export type Conflict = Edit & {local:VaultRecord|undefined, keys:string[]}
type Fields = Record<string,unknown>
const same = (a:unknown,b:unknown) => JSON.stringify(a)===JSON.stringify(b)

function reconcile(base:Fields,local:Fields,incoming:Fields,keys:string[],prefix=''):Fields {
  const result = new Map(Object.entries(local))
  for (const key of new Set([...Object.keys(base),...Object.keys(incoming)])) {
    if (!prefix && ['revision','updatedAt'].includes(key)) continue
    const read = (row:Fields)=>Object.hasOwn(row,key) ? row[key] : undefined
    const a=read(base), b=read(local), c=read(incoming)
    if (same(a,c) || same(b,c)) continue
    if (!prefix && key==='fields') {
      result.set(key,reconcile(a as Fields,b as Fields,c as Fields,keys,'fields.'))
    } else if (!same(a,b)) keys.push(prefix+key)
    else if (c===undefined) result.delete(key)
    else result.set(key,c)
  }
  return Object.fromEntries(result)
}

function validate(row:VaultRecord) {
  if (!row.id || row.role!=='dm' || row.ownerId!=='dm' || !Number.isSafeInteger(row.revision)
    || row.revision<1 || !Number.isFinite(Date.parse(row.updatedAt))) throw Error('Invalid record metadata')
}

export function mergeEdits(records:VaultRecord[],edits:Edit[],now=new Date().toISOString()) {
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
    if (!local || !base) {
      conflicts.push({local,base,incoming,keys:['id']})
      continue
    }
    const keys:string[] = []
    const merged = reconcile(base,local,incoming,keys) as VaultRecord
    if (keys.length) conflicts.push({local,base,incoming,keys})
    else if (!same(merged,local)) {
      merged.revision = Math.max(local.revision,incoming.revision)+1
      merged.updatedAt = now
      byId.set(merged.id,merged)
    }
  }
  return {records:[...byId.values()],conflicts}
}
