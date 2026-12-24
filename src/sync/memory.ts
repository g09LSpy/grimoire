/** What this device remembers of its syncs, and the backups that it makes before each one. Kept apart from the vault, so that
 * the vault stays as every released version knows it, and everyday snapshots never push these backups out. */
import type {Asset,Vault,VaultRecord as Row} from './vault.ts'
import {request} from './database.ts'
import {nothing,type Memory} from './exchange.ts'

const keep = 5
type Backup = {id:string, place:string, at:number, label:string, assets:string[]}

async function open() {
  const wish = indexedDB.open('grimoire-sync',1)
  // memory: one per vault. backups: their list. rows: the entries of each backup. pictures: each once, for all backups.
  wish.onupgradeneeded = () => { for (const name of ['memory','backups','rows','pictures']) wish.result.createObjectStore(name) }
  return request(wish)
}
async function run<T>(names:string[],mode:IDBTransactionMode,work:(tx:IDBTransaction)=>Promise<T>) {
  const db = await open()
  try {
    const tx = db.transaction(names,mode,{durability:'strict'})
    const done = new Promise<void>((yes,no)=>{ tx.oncomplete = () => yes(); tx.onabort = () => no(tx.error ?? Error('Cancelled')) })
    done.catch(()=>{})
    try {
      const result = await work(tx)
      await done
      return result
    } catch (err) {
      try { tx.abort() } catch { /* Already aborted. */ }
      throw err
    }
  } finally { db.close() }
}

export const readMemory = (place:string) =>
  run(['memory'],'readonly',async tx=>await request<Memory|undefined>(tx.objectStore('memory').get(place)) ?? nothing())
export const writeMemory = (place:string,memory:Memory) => run(['memory'],'readwrite',async tx=>{ tx.objectStore('memory').put(memory,place) })

/** The vault moved to another place, so what is known of its syncs moves along. */
export const copyMemory = async (from:string,to:string) => writeMemory(to,await readMemory(from))

const listAll = (tx:IDBTransaction) => request<Backup[]>(tx.objectStore('backups').getAll())

/** A full copy of the vault. The last five of each vault are kept. */
export const backUp = (place:string,vault:Vault,at=Date.now()) => run(['backups','rows','pictures'],'readwrite',async tx=>{
  const [backups,rows,pictures] = ['backups','rows','pictures'].map(name=>tx.objectStore(name))
  const entry:Backup = {id:'sync:'+crypto.randomUUID(),place,at,assets:vault.assets.map(a=>a.id),
    label:'Before sync · '+vault.records.length+' entries · '+new Date(at).toLocaleString()}
  const known = new Set(await request(pictures.getAllKeys()))
  // The content of a picture never changes under the same ID.
  for (const asset of vault.assets) if (!known.has(asset.id)) pictures.put(asset,asset.id)
  backups.put(entry,entry.id)
  rows.put(vault.records,entry.id)
  const all = [entry,...await listAll(tx)].filter((b,i,list)=>list.findIndex(x=>x.id===b.id)===i).sort((a,b)=>b.at-a.at)
  const old = all.filter(b=>b.place===place).slice(keep).map(b=>b.id), rest = all.filter(b=>!old.includes(b.id))
  for (const id of old) { backups.delete(id); rows.delete(id) }
  const used = new Set(rest.flatMap(b=>b.assets))
  for (const id of known) if (!used.has(String(id))) pictures.delete(id)
})

export const listSyncBackups = (place:string) => run(['backups'],'readonly',async tx=>
  (await listAll(tx)).filter(b=>b.place===place).sort((a,b)=>b.at-a.at).map(({id,label})=>({id,label})))

export const openSyncBackup = (id:string) => run(['backups','rows','pictures'],'readonly',async tx=>{
  const entry = await request<Backup|undefined>(tx.objectStore('backups').get(id))
  const records = await request<Row[]|undefined>(tx.objectStore('rows').get(id))
  if (!entry || !records) throw Error('Backup not found')
  const assets = await Promise.all(entry.assets.map(key=>request<Asset|undefined>(tx.objectStore('pictures').get(key))))
  if (assets.includes(undefined)) throw Error('Backup is incomplete')
  return {records,assets:assets as Asset[]}
})
