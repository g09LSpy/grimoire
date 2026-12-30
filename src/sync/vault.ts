import type { Asset, MigratedRecord } from '../core/migrate.ts'
import { changes, rewind } from './history.ts'
import { FORMAT, NewerFormatError } from './format.ts'
import { head, label, readFormat, request, stampFormat, stores, transaction } from './database.ts'
import type { Head, Label, Point, Snapshot } from './database.ts'
import { fingerprint, isUntouched, trackRow } from './rows.ts'
import { converter, listBackups, openBackup, upgradeVault } from './upgrade.ts'

export type { Asset }
export { freezeSaved } from './rows.ts'
export type Note = {text:string, at:string, pinned:boolean, imageId?:string}
export type VaultRecord = Omit<MigratedRecord,'notes'> & {campaignId?:string, notes:Note[], history?:unknown[], mapSource?:MapSource, loreSource?:LoreSource}
/** Where a map from the linked map folder came from. `read` is the hash of what the file held, `wrote` of what was saved. */
export type MapSource = {file:string, id:string, top:boolean, read:string, wrote:string}
/** Which file of the linked lore folder an entry follows: its type and name there, and the hash of the text last seen. */
export type LoreSource = {key:string, read:string}
export type Vault = {records:VaultRecord[], assets:Asset[], version:number}
const keep = 20
/** Small changes within this time of the first one share its snapshot. */
export const minorMinutes = 10
export type SaveOptions = {minor?:boolean}
const knownBlobs = new WeakMap<Blob,{id:string,version:number}>()
// What a caller's records array looked like when it was last on disk. `writeVault` trusts this, never the caller.
type Saved = {version:number, entry:string, records:VaultRecord[], assets:Asset[]}
const savedVaults = new WeakMap<VaultRecord[],Saved>()

async function active(tx:IDBTransaction, h:Head):Promise<Vault> {
  const [records,assets] = await Promise.all(['records','assets'].map(k=>request(tx.objectStore(k).getAll())))
  return {
    records:rewind(records,{order:h.records,replaced:[]}),
    assets:rewind(assets,{order:h.assets,replaced:[]}),
    version:h.version
  }
}

/** Tells two histories with the same revision number apart, for example after browser data was cleared. */
function entryOf({history:[last]}:Head) {
  return last ? [last.id,last.at,last.until].join(' ') : ''
}

function remember(key:VaultRecord[], saved:Saved) {
  for (const {id,blob} of saved.assets) knownBlobs.set(blob,{id,version:saved.version})
  savedVaults.set(key,saved)
}

export async function readVault():Promise<Vault> {
  const read = () => transaction(['meta','records','assets'],'readonly',async tx=>{
    const format = await readFormat(tx), h = await head(tx)
    return {format,entry:entryOf(h),vault:await active(tx,h)}
  })
  let {format,entry,vault} = await read()
  if (format<FORMAT && vault.version) {
    try {
      await upgradeVault()
      const upgraded = await read()
      vault = upgraded.vault
      entry = upgraded.entry
    } catch (err) {
      // Say, no room for the backup. An older format that needs no conversion stays fully usable.
      if (err instanceof NewerFormatError || converter(format)) throw err
      console.warn('Vault upgrade postponed. The vault is unchanged.',err)
    }
  }
  for (const row of vault.records) trackRow(row)
  remember(vault.records,{version:vault.version,entry,records:vault.records.slice(),assets:vault.assets.map(a=>({...a}))})
  return vault
}

type Edits = {records:ReturnType<typeof changes<VaultRecord>>, assets:ReturnType<typeof changes<Asset>>}
const sameOrder = (a:string[],b:string[]) => a.length===b.length && a.every((id,i)=>id===b[i])

/** Small means: entries that were there already got new contents, and nothing else happened. */
function isSmall({records,assets}:Edits,next:Vault) {
  return !assets.put.length && sameOrder(records.frame.order,next.records.map(r=>r.id)) &&
    sameOrder(assets.frame.order,next.assets.map(a=>a.id))
}

/** Lets a small change join the newest snapshot, if every change since that snapshot was small too.
 * The frame keeps the oldest value of each entry, so it still rewinds to just before the first change. */
async function joinSnapshot(tx:IDBTransaction,h:Head,replaced:VaultRecord[]):Promise<Point|undefined> {
  const last = h.history[0], now = Date.now()
  if (!last?.minor || now<last.at || now-last.at>=minorMinutes*60000) return
  const store = tx.objectStore('snapshots')
  const frame:Snapshot|undefined = await request(store.get(last.id))
  if (!frame) return
  const kept = new Set(frame.records.replaced.map(r=>r.id))
  const added = replaced.filter(r=>!kept.has(r.id))
  if (added.length) store.put({...frame,records:{...frame.records,replaced:[...frame.records.replaced,...added]}},last.id)
  const text = last.label.replace(/^Before changes? (\d+)( to \d+)?/,'Before changes $1 to '+(h.version+1))
  return {...last,label:text,until:now}
}

async function commit(tx:IDBTransaction,h:Head,old:Vault,next:Vault,minor=false) {
  const ids = new Set(next.assets.map(a=>a.id))
  for (const asset of next.assets) if (!(asset.blob instanceof Blob)) throw Error('Invalid attachment')
  for (const row of next.records) {
    if (row.role!=='dm' || row.ownerId!=='dm') throw Error('Unsupported owner')
    for (const ref of [row,...row.notes]) {
      if (ref.imageId && !ids.has(ref.imageId)) throw Error('Missing attachment for ' + row.title)
    }
  }
  const records = changes(old.records,next.records,(a,b)=>a===b || JSON.stringify(a)===JSON.stringify(b))
  const assets = changes(old.assets,next.assets,(a,b)=>{
    const known = knownBlobs.get(b.blob)
    return a.blob===b.blob || (known?.id===b.id && known.version===h.version)
  })
  const small = minor && isSmall({records,assets},next)
  const joined = small ? await joinSnapshot(tx,h,records.frame.replaced) : undefined
  const snapshots = tx.objectStore('snapshots')
  const history = h.history.slice()
  if (joined) history[0] = joined
  else {
    const entry = label('snapshot:'+h.version, 'Before change '+(h.version+1)+' · '+old.records.length+' entries')
    history.unshift(small ? {...entry,minor:true} : entry)
    snapshots.add({records:records.frame,assets:assets.frame},entry.id)
  }
  while (history.length > keep) snapshots.delete(history.pop()!.id)
  for (const [name,edit] of [['records',records],['assets',assets]] as const) {
    const store = tx.objectStore(name)
    for (const id of edit.remove) store.delete(id)
    for (const row of edit.put) store.put(row,row.id)
  }
  const version = h.version+1
  if (!h.version) stampFormat(tx,FORMAT)
  const saved:Head = {version, history, records:next.records.map(r=>r.id), assets:next.assets.map(a=>a.id)}
  tx.objectStore('meta').put(saved,'head')
  return {version,entry:entryOf(saved)}
}

const conflict = 'Vault changed in another tab. Reload before editing again.'
function checkVersion(expected:number,actual:number) {
  if (expected !== actual) throw Error(conflict)
}

/** The vault before this change, reading only the rows that may differ. Undo frames always hold what
 * was on disk, not what the caller remembers. */
async function rowsBefore<T extends {id:string}>(tx:IDBTransaction,name:string,order:string[],known:T[],touched:Set<string>) {
  const ids = order.filter(id=>touched.has(id))
  const found:(T|undefined)[] = await Promise.all(ids.map(id=>request(tx.objectStore(name).get(id))))
  const stored = new Map(ids.map((id,i)=>[id,found[i]]))
  const byId = new Map(known.map(row=>[row.id,row]))
  return order.map(id=>{
    const row = touched.has(id) ? stored.get(id) : byId.get(id)
    if (!row) throw Error('Incomplete vault or snapshot. No changes written.')
    return row
  })
}

function differing<T extends {id:string}>(before:T[],after:T[],same:(a:T,b:T)=>boolean) {
  const rest = new Map(before.map(row=>[row.id,row]))
  const touched = new Set<string>()
  for (const row of after) {
    const old = rest.get(row.id)
    if (!old || !same(old,row)) touched.add(row.id)
    rest.delete(row.id)
  }
  for (const id of rest.keys()) touched.add(id)
  return touched
}

/** Saves the vault and returns its new revision.
 * With `previous`, the vault that was last read or saved, only rows that are other objects than before
 * are cloned, compared and written. So replace a row to change it (see `revise`). Changing a saved row
 * in place is noticed for its own keys, its fields and the length of its lists, but not any deeper:
 * leave `previous` out, or use `freezeSaved` in tests to find such code.
 * `minor` is for small, frequent changes such as ticking a task: they share one recovery snapshot. A save
 * that adds, removes or moves an entry, or touches a picture, gets its own snapshot whatever `minor` says. */
export async function writeVault(input:Vault,previous?:Vault,{minor}:SaveOptions={}):Promise<number> {
  // Capture before the first await. Blobs are immutable, their wrappers are not.
  const known = previous && savedVaults.get(previous.records)
  const base = known?.version===input.version ? known : undefined
  const own = input.records.slice()
  const unchanged = new Set(base?.records.filter(isUntouched))
  const next:Vault = {
    version:input.version,
    records:base ? own.map(row=>unchanged.has(row) ? row : structuredClone(row)) : structuredClone(own),
    assets:input.assets.map(a=>({...a}))
  }
  const prints = own.map(row=>unchanged.has(row) ? undefined : fingerprint(row))
  const {version,entry} = await transaction(stores,'readwrite',async tx=>{
    await readFormat(tx)
    const h = await head(tx)
    checkVersion(next.version,h.version)
    if (!base) return commit(tx,h,await active(tx,h),next,minor)
    if (base.entry!==entryOf(h)) throw Error(conflict)
    const [records,assets] = await Promise.all([
      rowsBefore(tx,'records',h.records,base.records,differing(base.records,next.records,(a,b)=>a===b)),
      rowsBefore(tx,'assets',h.assets,base.assets,differing(base.assets,next.assets,(a,b)=>a.blob===b.blob))
    ])
    return commit(tx,h,{version:h.version,records,assets},next,minor)
  })
  own.forEach((row,i)=>{ if (prints[i]) trackRow(row,prints[i]) })
  remember(input.records,{version,entry,records:own,assets:next.assets})
  return version
}

/** Takes a snapshot ID, an upgrade backup ID, or a snapshot kept inside that backup: 'backup:…/snapshot:…'. */
export async function restore(id:string,expectedVersion?:number):Promise<void> {
  await transaction(stores,'readwrite',async tx=>{
    await readFormat(tx)
    const h = await head(tx)
    if (expectedVersion!==undefined) checkVersion(expectedVersion,h.version)
    const old = await active(tx,h)
    const [backupId,point] = id.startsWith('backup:') ? id.split('/') : [undefined,id]
    const backup = backupId ? await openBackup(tx,backupId) : undefined
    const history = (backup?.head ?? h).history
    const frameOf = backup?.frame ?? ((key:string)=>request(tx.objectStore('snapshots').get(key)))
    let {records,assets} = backup ?? old
    if (point) {
      const index = history.findIndex(item=>item.id===point)
      if (index<0) throw Error('Snapshot not found')
      for (const item of history.slice(0,index+1)) {
        const frame:Snapshot = await frameOf(item.id)
        if (!frame) throw Error('Snapshot is incomplete')
        records = rewind(records,frame.records)
        assets = rewind(assets,frame.assets)
      }
    }
    const convert = backup && converter(backup.format)
    if (convert) records = records.map(convert)
    // Saving a restore creates a new undo frame even at the retention limit.
    await commit(tx,h,old,{version:h.version,records,assets})
  })
}

// Never rotate original migrations out with everyday edits.
export async function backupRaw(raw:string):Promise<void> {
  const entry = label('raw:'+crypto.randomUUID(),'Original import')
  await transaction(['meta','raw'],'readwrite',async tx=>{
    await readFormat(tx)
    const meta = tx.objectStore('meta')
    const list:Label[] = await request(meta.get('originals')) ?? []
    tx.objectStore('raw').add(raw,entry.id)
    meta.put([entry,...list],'originals')
  })
}

export function getRaw(id:string):Promise<string|undefined> {
  return transaction(['raw'],'readonly',tx=>request(tx.objectStore('raw').get(id)))
}

export function backups():Promise<{id:string,label:string}[]> {
  return transaction(['meta'],'readonly',async tx=>{
    const h = await head(tx)
    const raw:Label[] = await request(tx.objectStore('meta').get('originals')) ?? []
    return [...h.history,...await listBackups(tx),...raw].sort((a,b)=>b.at-a.at).map(({id,label})=>({id,label}))
  })
}
