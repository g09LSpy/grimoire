import type { Asset, VaultRecord } from './vault.ts'
import { head, label, readFormat, request, stampFormat, transaction } from './database.ts'
import type { Head, Label, Snapshot } from './database.ts'

/** Raises a vault to format `to`. A step without `record` only changes the number.
 * `record` must be pure, keep the ID, and also convert the entries in the record's own history:
 * it runs over the current records, over every undo frame and over a backup that is restored later.
 * 0.7.0 and older ignore the number. A step that they would misread also needs a higher database
 * version in database.ts, which they do refuse. */
export type Step = {to:number, record?:(row:VaultRecord)=>VaultRecord}
export const steps:Step[] = [{to:2}]

export type Backup = Label & {format:number}

export function converter(from:number, list=steps) {
  const work = list.filter(step=>step.to>from && step.record)
  if (!work.length) return undefined
  return (row:VaultRecord) => {
    const next = work.reduce((value,step)=>step.record!(value),row)
    if (next.id!==row.id) throw Error('An upgrade step changed a record ID')
    return next
  }
}

export async function listBackups(tx:IDBTransaction):Promise<Backup[]> {
  return await request(tx.objectStore('meta').get('backups')) ?? []
}

/** Copy the whole vault row by row, undo history included. The keys sit beside the snapshots, but no
 * version rotates them out, because rotation only deletes IDs listed in `head`. */
async function backUp(tx:IDBTransaction, h:Head, format:number) {
  const entry = label('backup:'+format+':'+crypto.randomUUID(),'Before upgrade from format '+format+' · '+h.records.length+' entries')
  const target = tx.objectStore('snapshots')
  target.add(h,entry.id+'/head')
  for (const name of ['records','assets'] as const) {
    const rows:(VaultRecord|Asset)[] = await request(tx.objectStore(name).getAll())
    for (const row of rows) target.add(row,entry.id+'/'+name+'/'+row.id)
  }
  // One frame at a time: together they can be much larger than the vault.
  for (const {id} of h.history) {
    const frame = await request(target.get(id))
    if (frame) target.add(frame,entry.id+'/'+id)
  }
  const list = await listBackups(tx)
  tx.objectStore('meta').put([{...entry,format},...list],'backups')
}

async function convertAll(tx:IDBTransaction, h:Head, convert:(row:VaultRecord)=>VaultRecord) {
  const records = tx.objectStore('records'), snapshots = tx.objectStore('snapshots')
  const rows:VaultRecord[] = await request(records.getAll())
  for (const row of rows) records.put(convert(row),row.id)
  for (const {id} of h.history) {
    const frame:Snapshot|undefined = await request(snapshots.get(id))
    if (!frame) continue
    snapshots.put({...frame,records:{...frame.records,replaced:frame.records.replaced.map(convert)}},id)
  }
  // Open tabs still hold the old records. A new revision makes their next save a conflict.
  tx.objectStore('meta').put({...h,version:h.version+1},'head')
}

/** Back up and upgrade in one transaction: it either all happens or the vault stays as it was. */
export function upgradeVault(list=steps):Promise<boolean> {
  const newest = list[list.length-1].to
  // 'raw' is left out on purpose, so no step can touch the original imports.
  return transaction(['meta','records','assets','snapshots'],'readwrite',async tx=>{
    const from = await readFormat(tx,newest)
    const h = await head(tx)
    if (from===newest || !h.version) return false
    await backUp(tx,h,from)
    const convert = converter(from,list)
    if (convert) await convertAll(tx,h,convert)
    stampFormat(tx,newest,from)
    return true
  })
}

/** The state inside a backup, as it was, with a way to read its undo frames. */
export async function openBackup(tx:IDBTransaction, id:string) {
  const found = (await listBackups(tx)).find(item=>item.id===id)
  const store = tx.objectStore('snapshots')
  const read = (key:string) => request(store.get(id+'/'+key))
  const h:Head|undefined = found && await read('head')
  if (!found || !h) throw Error('Snapshot not found')
  const rows = (name:'records'|'assets') => Promise.all(h[name].map(key=>read(name+'/'+key)))
  const [records,assets] = await Promise.all([rows('records'),rows('assets')])
  if ([...records,...assets].includes(undefined)) throw Error('Snapshot is incomplete')
  return {head:h,records:records as VaultRecord[],assets:assets as Asset[],format:found.format,frame:read}
}
