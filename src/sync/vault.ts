import type { Asset, MigratedRecord } from '../core/migrate.ts'
import { changes, rewind } from './history.ts'
import { FORMAT, NewerFormatError } from './format.ts'
import { head, label, readFormat, request, stampFormat, stores, transaction } from './database.ts'
import type { Head, Label, Snapshot } from './database.ts'
import { converter, listBackups, openBackup, upgradeVault } from './upgrade.ts'

export type { Asset }
export type Note = {text:string, at:string, pinned:boolean, imageId?:string}
export type VaultRecord = Omit<MigratedRecord,'notes'> & {campaignId?:string, notes:Note[], history?:unknown[]}
export type Vault = {records:VaultRecord[], assets:Asset[], version:number}
const keep = 20
const knownBlobs = new WeakMap<Blob,{id:string,version:number}>()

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
  const read = () => transaction(['meta','records','assets'],'readonly',async tx=>{
    const format = await readFormat(tx)
    return {format,vault:await active(tx,await head(tx))}
  })
  let {format,vault} = await read()
  if (format<FORMAT && vault.version) {
    try {
      await upgradeVault()
      vault = (await read()).vault
    } catch (err) {
      // Say, no room for the backup. An older format that needs no conversion stays fully usable.
      if (err instanceof NewerFormatError || converter(format)) throw err
      console.warn('Vault upgrade postponed. The vault is unchanged.',err)
    }
  }
  remember(vault,vault.version)
  return vault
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
  if (!h.version) stampFormat(tx,FORMAT)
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
    await readFormat(tx)
    const h = await head(tx)
    checkVersion(next.version,h.version)
    return commit(tx,h,await active(tx,h),next)
  })
  remember(next,version)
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
    commit(tx,h,old,{version:h.version,records,assets})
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
