import type { VaultRecord } from './vault.ts'

/** A cheap memory of what a saved row looked like, to notice code that changes one in place. */
type Fields = Record<string,unknown>
type Print = {row:Fields, fields:Fields, lengths:number[]}
const prints = new WeakMap<VaultRecord,Print>()
let freezing = false

const lengths = (row:VaultRecord) => [row.notes,row.tags,row.review,row.history].map(list=>Array.isArray(list) ? list.length : -1)

function equal(a:Fields,b:Fields) {
  let count = 0
  for (const key in a) {
    if (a[key]!==b[key]) return false
    count++
  }
  for (const _ in b) count--
  return !count
}

export function fingerprint(row:VaultRecord):Print {
  return {row:{...row},fields:{...row.fields},lengths:lengths(row)}
}

export function isUntouched(row:VaultRecord) {
  const print = prints.get(row)
  if (!print) return false
  const now = lengths(row)
  return equal(print.row,row) && equal(print.fields,row.fields) && print.lengths.every((n,i)=>n===now[i])
}

export function trackRow(row:VaultRecord, print=fingerprint(row)) {
  prints.set(row,print)
  if (freezing) freeze(row)
}

function freeze(value:unknown) {
  if (!value || typeof value!=='object' || Object.isFrozen(value)) return
  Object.freeze(value)
  for (const part of Object.values(value)) freeze(part)
}

/** For tests: rows become read-only once they are read or saved, so code that edits them in place throws. */
export function freezeSaved(on:boolean) { freezing = on }
