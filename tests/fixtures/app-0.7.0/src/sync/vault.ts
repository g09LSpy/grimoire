import type { Asset, MigratedRecord } from '../core/migrate.ts'
import { changes, rewind, type Frame } from './history.ts'

export type { Asset }
export type Note = {text:string, at:string, pinned:boolean, imageId?:string}
export type VaultRecord = Omit<MigratedRecord,'notes'> & {campaignId?:string, notes:Note[], history?:unknown[]}
export type Vault = {records:VaultRecord[], assets:Asset[], version:number}
type Snapshot = {records:Frame<VaultRecord>, assets:Frame<Asset>}
type Label = {id:string, label:string, at:number}
type Head = {version:number, records:string[], assets:string[], history:Label[]}
const stores = ['meta','records','assets','snapshots','raw']
const keep = 20
const knownBlobs = new WeakMap<Blob,{id:string,version:number}>()

function request<T>(req:IDBRequest<T>): Promise<T> {
  return new Promise((resolve,reject)=>{
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => reject(req.error)
  })
}

// Keep every operation in a single transaction. Never report success at request time.
async function transaction<T>(names:string[], mode:IDBTransactionMode, work:(tx:IDBTransaction)=>Promise<T>) {
  const open = indexedDB.open('grimoire-dm',1)
  open.onupgradeneeded = () => { for (const name of stores) open.result.createObjectStore(name) }
  const db = await request(open)
  try {
    const tx = db.transaction(names,mode,{durability:'strict'})
    const done = new Promise<void>((resolve,reject)=>{
      tx.oncomplete = () => resolve()
      tx.onabort = () => reject(tx.error ?? Error('Vault transaction cancelled'))
    })
    try {
      const result = await work(tx)
      await done
      return result
    } catch (err) {
      try { tx.abort() } catch { /* Already aborted by IndexedDB. */ }
      await done.catch(()=>{})
      throw err
    }
  } finally { db.close() }
}

async function head(tx:IDBTransaction): Promise<Head> {
  return await request(tx.objectStore('meta').get('head')) ??
    {version:0,records:[],assets:[],history:[]}
}

async function active(tx:IDBTransaction, h:Head):Promise<Vault> {
  const [records,assets] = await Promise.all(['records','assets'].map(k=>request(tx.objectStore(k).getAll())))
  return {
    records:rewind(records,{order:h.records,replaced:[]}),
    assets:rewind(assets,{order:h.assets,replaced:[]}),
    version:h.version
  }
}

function remember(v:Vault, version:number) {
  for (const {id,blob} of v.assets) knownBlobs.set(blob,{id,version})
}

export async function readVault():Promise<Vault> {
  const value = await transaction(['meta','records','assets'],'readonly',async tx=>active(tx,await head(tx)))
  remember(value,value.version)
  return value
}

function label(id:string,description:string):Label {
  const at = Date.now()
  return {id,at,label:description + ' · ' + new Date(at).toLocaleString()}
}

function commit(tx:IDBTransaction,h:Head,old:Vault,next:Vault) {
  const ids = new Set(next.assets.map(a=>a.id))
  for (const asset of next.assets) if (!(asset.blob instanceof Blob)) throw Error('Invalid attachment')
  for (const row of next.records) {
    if (row.role!=='dm' || row.ownerId!=='dm') throw Error('Unsupported owner')
    for (const ref of [row,...row.notes]) {
      if (ref.imageId && !ids.has(ref.imageId)) throw Error('Missing attachment for ' + row.title)
    }
  }
  const records = changes(old.records,next.records,(a,b)=>JSON.stringify(a)===JSON.stringify(b))
  const assets = changes(old.assets,next.assets,(a,b)=>{
    const known = knownBlobs.get(b.blob)
    return a.blob===b.blob || (known?.id===b.id && known.version===h.version)
  })
  const entry = label('snapshot:'+h.version, 'Before change '+(h.version+1)+' · '+old.records.length+' entries')
  const history = [entry,...h.history]
  const snapshots = tx.objectStore('snapshots')
  snapshots.add({records:records.frame,assets:assets.frame},entry.id)
  while (history.length > keep) snapshots.delete(history.pop()!.id)
  for (const [name,edit] of [['records',records],['assets',assets]] as const) {
    const store = tx.objectStore(name)
    for (const id of edit.remove) store.delete(id)
    for (const row of edit.put) store.put(row,row.id)
  }
  const version = h.version+1
  tx.objectStore('meta').put({
    version, history, records:next.records.map(r=>r.id), assets:next.assets.map(a=>a.id)
  }, 'head')
  return version
}

function checkVersion(expected:number,actual:number) {
  if (expected !== actual) throw Error('Vault changed in another tab. Reload before editing again.')
}

export async function writeVault(input:Vault):Promise<number> {
  // Capture before the first await. Blobs are immutable, their wrappers are not.
  const next = {version:input.version,records:structuredClone(input.records),assets:input.assets.map(a=>({...a}))}
  const version = await transaction(stores,'readwrite',async tx=>{
    const h = await head(tx)
    checkVersion(next.version,h.version)
    return commit(tx,h,await active(tx,h),next)
  })
  remember(next,version)
  return version
}

export async function restore(id:string,expectedVersion?:number):Promise<void> {
  await transaction(stores,'readwrite',async tx=>{
    const h = await head(tx)
    if (expectedVersion!==undefined) checkVersion(expectedVersion,h.version)
    const index = h.history.findIndex(item=>item.id===id)
    if (index<0) throw Error('Snapshot not found')
    const old = await active(tx,h)
    let {records,assets} = old
    for (const item of h.history.slice(0,index+1)) {
      const frame:Snapshot = await request(tx.objectStore('snapshots').get(item.id))
      if (!frame) throw Error('Snapshot is incomplete')
      records = rewind(records,frame.records)
      assets = rewind(assets,frame.assets)
    }
    // Saving a restore creates a new undo frame even at the retention limit.
    commit(tx,h,old,{version:h.version,records,assets})
  })
}

// Never rotate original migrations out with everyday edits.
export async function backupRaw(raw:string):Promise<void> {
  const entry = label('raw:'+crypto.randomUUID(),'Original import')
  await transaction(['meta','raw'],'readwrite',async tx=>{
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
    return [...h.history,...raw].sort((a,b)=>b.at-a.at).map(({id,label})=>({id,label}))
  })
}

