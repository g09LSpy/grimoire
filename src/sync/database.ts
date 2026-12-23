import type { Asset, VaultRecord } from './vault.ts'
import type { Frame } from './history.ts'
import { FORMAT, NewerFormatError, checkFormat } from './format.ts'

export type Snapshot = {records:Frame<VaultRecord>, assets:Frame<Asset>}
export type Label = {id:string, label:string, at:number}
/** `minor` marks a snapshot made by a small change. `until` is the last small change that joined it. */
export type Point = Label & {minor?:true, until?:number}
export type Head = {version:number, records:string[], assets:string[], history:Point[]}
export const stores = ['meta','records','assets','snapshots','raw']

export function request<T>(req:IDBRequest<T>): Promise<T> {
  return new Promise((resolve,reject)=>{
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => reject(req.error)
  })
}

async function connect() {
  const open = indexedDB.open('grimoire-dm',1)
  open.onupgradeneeded = () => { for (const name of stores) open.result.createObjectStore(name) }
  try { return await request(open) }
  catch (err) {
    if ((err as Error)?.name!=='VersionError') throw err
    throw new NewerFormatError('This vault was saved by a newer Grimoire. Update Grimoire to open it. Nothing was changed.')
  }
}

// Keep every operation in a single transaction. Never report success at request time.
export async function transaction<T>(names:string[], mode:IDBTransactionMode, work:(tx:IDBTransaction)=>Promise<T>) {
  const db = await connect()
  try {
    const tx = db.transaction(names,mode,{durability:'strict'})
    const done = new Promise<void>((resolve,reject)=>{
      tx.oncomplete = () => resolve()
      tx.onabort = () => reject(tx.error ?? Error('Vault transaction cancelled'))
    })
    done.catch(()=>{}) // Handled below, but an abort can arrive while `work` is still waiting.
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

/** Every transaction asks for the format first, so an unknown one is refused before any write. */
export async function readFormat(tx:IDBTransaction, newest=FORMAT):Promise<number> {
  const stored = await request(tx.objectStore('meta').get('format'))
  return stored===undefined ? 1 : checkFormat(stored?.version ?? null,'vault',newest)
}

export function stampFormat(tx:IDBTransaction, version:number, from?:number) {
  tx.objectStore('meta').put({version,at:Date.now(),...(from ? {from} : {})},'format')
}

export async function head(tx:IDBTransaction): Promise<Head> {
  return await request(tx.objectStore('meta').get('head')) ??
    {version:0,records:[],assets:[],history:[]}
}

export function label(id:string,description:string):Label {
  const at = Date.now()
  return {id,at,label:description + ' · ' + new Date(at).toLocaleString()}
}
