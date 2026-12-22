// The vault format number: stamped once with a full backup, ignored by 0.7.0, refused when it is newer.
import 'fake-indexeddb/auto'
import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {seed,dump,digest} from './fixtures/codec.mjs'
import {desktop} from './fixtures/desktop.mjs'
import {readVault,writeVault,restore,backups,backupRaw} from '../src/sync/vault.ts'
import {steps,upgradeVault} from '../src/sync/upgrade.ts'
import {FORMAT,NewerFormatError} from '../src/sync/format.ts'
import {exportPack,importPack} from '../src/packs/pack.ts'
import {entry,revise} from '../src/core/journal.ts'
import * as oldVault from './fixtures/app-0.7.0/src/sync/vault.ts'
import * as oldPack from './fixtures/app-0.7.0/src/packs/pack.ts'
import * as oldScope from './fixtures/app-0.7.0/src/core/scope.ts'

const read=name=>gunzipSync(readFileSync(new URL('./fixtures/'+name,import.meta.url)))
const fixture=JSON.parse(read('v0.7.0.json.gz'))
const last=fixture.states.at(-1)
const empty={meta:[],records:[],assets:[],snapshots:[],raw:[]}
const meta=stores=>Object.fromEntries(stores.meta)
const touch=(vault,body)=>({...vault,records:vault.records.map((r,i)=>i?r:revise(r,{body}))})
const upgradeId=async()=>(await backups()).find(b=>b.id.startsWith('backup:')).id

/** Make one kind of write fail from the nth call on. Returns a function that ends it. */
function breakStore(method,after,fail){
  const original=IDBObjectStore.prototype[method]
  let calls=0
  IDBObjectStore.prototype[method]=function(...args){
    if(++calls>after)return fail(this,()=>original.apply(this,args))
    return original.apply(this,args)
  }
  return ()=>{IDBObjectStore.prototype[method]=original}
}
const quota=()=>{throw new DOMException('Out of space','QuotaExceededError')}

test('the newest step and the format number belong together',()=>{
  assert.equal(steps.at(-1).to,FORMAT)
  assert.ok(steps.every((s,i)=>!i||s.to===steps[i-1].to+1))
})

test('opening an old vault only adds the number and a complete backup',async()=>{
  await seed(fixture.stores)
  await readVault()
  const after=await dump(),before=fixture.stores
  for(const store of ['records','assets','raw'])assert.deepEqual(after[store],before[store])
  assert.deepEqual(meta(after).head,meta(before).head)
  assert.deepEqual(meta(after).originals,meta(before).originals)
  assert.equal(meta(after).format.version,2)
  assert.equal(meta(after).format.from,1)
  const id=await upgradeId()
  const added=after.snapshots.filter(([key])=>key.startsWith('backup:'))
  assert.deepEqual(after.snapshots.filter(([key])=>!key.startsWith('backup:')),before.snapshots)
  const copy=prefix=>added.filter(([key])=>key.startsWith(id+prefix)).map(([key,v])=>[key.slice(id.length+prefix.length),v])
  assert.deepEqual(copy('/records/'),before.records)
  assert.deepEqual(copy('/assets/'),before.assets)
  assert.deepEqual(copy('/snapshot:').map(([k,v])=>['snapshot:'+k,v]),before.snapshots)
  assert.deepEqual(copy('/head'),[['',meta(before).head]])
  await readVault()
  assert.deepEqual(await dump(),after)
})

test('the backup outlives ordinary snapshots and restores the vault and its older snapshots',async()=>{
  await seed(fixture.stores)
  let vault=await readVault()
  const id=await upgradeId()
  for(let i=0;i<25;i++){
    await writeVault(touch(vault,'Edit '+i))
    vault=await readVault()
  }
  assert.equal(await upgradeId(),id)
  assert.equal((await backups()).filter(b=>b.id.startsWith('snapshot:')).length,20)
  await restore(id,vault.version)
  const back=await readVault()
  assert.equal(await digest(back),last.digest)
  assert.equal(back.version,vault.version+1)
  await restore('snapshot:'+vault.version,back.version)
  assert.deepEqual((await readVault()).records,vault.records)
  await restore(id+'/snapshot:2')
  assert.equal(await digest(await readVault()),fixture.states[1].digest)
  await assert.rejects(restore('backup:1:none'),/not found/)
  await assert.rejects(restore(id+'/snapshot:99'),/not found/)
})

test('0.7.0 still opens, edits, restores and saves a vault that carries the number',async()=>{
  await seed(fixture.stores)
  await readVault()
  const id=await upgradeId()
  let old=await oldVault.readVault()
  assert.equal(await digest(old),last.digest)
  const campaign=old.records.find(r=>r.title==='The Drowned Bell').id
  for(let i=0;i<22;i++){
    const view=oldScope.project(old,campaign)
    const rows=view.records.map(r=>r.title==='Sample Notes'?revise(r,{body:'From 0.7.0, '+i}):r)
    await oldVault.writeVault(oldScope.merge(old,campaign,rows,view.assets))
    old=await oldVault.readVault()
  }
  const vault=await readVault()
  assert.deepEqual(vault,old)
  assert.equal(meta(await dump()).format.version,2)
  assert.equal((await backups()).filter(b=>b.id.startsWith('backup:')).length,1)
  await writeVault(touch(vault,'Back in the new app'),vault)
  await oldVault.restore('snapshot:'+vault.version,vault.version+1)
  assert.deepEqual((await readVault()).records,old.records)
  await restore(id)
  assert.equal(await digest(await oldVault.readVault()),last.digest)
})

test('a tab of 0.7.0 that was open during the upgrade can still save, and a stale one still conflicts',async()=>{
  await seed(fixture.stores)
  const tab=await oldVault.readVault()
  const vault=await readVault()
  await oldVault.writeVault(touch(tab,'Typed before the upgrade'))
  await assert.rejects(writeVault(touch(vault,'Too late'),vault),/another tab/)
  assert.equal((await readVault()).records[0].body,'Typed before the upgrade')
})

test('a new vault gets the number with its first save, without a backup',async()=>{
  await seed(empty)
  const vault=await readVault()
  assert.deepEqual(await dump(),empty)
  await writeVault({...vault,records:[entry('Notes','First')]})
  assert.equal(meta(await dump()).format.version,2)
  assert.deepEqual((await backups()).map(b=>b.id),['snapshot:0'])
})

test('a newer or unreadable format is refused before any write',async()=>{
  const vault={records:[],assets:[],version:last.version}
  for(const [value,message] of [[{version:3},/newer Grimoire \(format 3.*Nothing was changed/],[{},/Unreadable/],['2',/Unreadable/]]){
    const stores={...fixture.stores,meta:[...fixture.stores.meta,['format',value]].sort((a,b)=>a[0]<b[0]?-1:1)}
    await seed(stores)
    const work=[readVault,()=>writeVault({...vault,version:meta(stores).head.version}),()=>restore('snapshot:3'),
      ()=>backupRaw('text'),()=>upgradeVault()]
    for(const run of work)await assert.rejects(run(),message)
    assert.deepEqual(await dump(),stores)
  }
  await new Promise(resolve=>{indexedDB.deleteDatabase('grimoire-dm').onsuccess=resolve})
  await new Promise(resolve=>{
    const req=indexedDB.open('grimoire-dm',2)
    req.onsuccess=()=>{req.result.close();resolve()}
  })
  await assert.rejects(readVault(),NewerFormatError)
})

test('a failed upgrade leaves the old vault exactly as it was, and usable',async t=>{
  const warn=t.mock.method(console,'warn',()=>{})
  const abortLater=(store,run)=>{const req=run();store.transaction.abort();return req}
  for(const [method,after,fail] of [['add',0,quota],['add',30,quota],['add',60,abortLater],['put',0,quota],['put',1,abortLater]]){
    await seed(fixture.stores)
    const mend=breakStore(method,after,fail)
    let vault
    try{vault=await readVault()}finally{mend()}
    assert.equal(await digest(vault),last.digest)
    assert.deepEqual(await dump(),fixture.stores,method+' '+after)
    // Work goes on in the old format, and the upgrade is tried again at the next start.
    const next=touch(vault,'Still works')
    await writeVault(next,vault)
    assert.equal(meta(await dump()).format,undefined)
    assert.deepEqual((await readVault()).records,next.records)
    assert.equal(meta(await dump()).format.version,2)
    await restore(await upgradeId()+'/snapshot:'+vault.version)
    assert.equal(await digest(await readVault()),last.digest)
  }
  assert.equal(warn.mock.callCount(),5)
})

test('a step that converts records covers undo frames, makes open tabs reload and rolls back as a whole',async()=>{
  const list=[...steps,{to:3,record:r=>({...r,fields:{...r.fields,lifted:true}})}]
  const lifted=r=>({...r,fields:{...r.fields,lifted:true}})
  await seed(fixture.stores)
  let seen=0
  const broken=[...steps,{to:3,record:r=>{if(++seen===50)throw Error('Bad step');return r}}]
  await assert.rejects(upgradeVault(broken),/Bad step/)
  assert.deepEqual(await dump(),fixture.stores)
  await assert.rejects(upgradeVault([...steps,{to:3,record:r=>({...r,id:'other'})}]),/record ID/)
  assert.deepEqual(await dump(),fixture.stores)

  assert.equal(await upgradeVault(list),true)
  assert.equal(await upgradeVault(list),false)
  const after=await dump()
  assert.equal(meta(after).format.version,3)
  assert.equal(meta(after).head.version,meta(fixture.stores).head.version+1)
  assert.deepEqual(after.records,fixture.stores.records.map(([id,r])=>[id,lifted(r)]))
  const frames=after.snapshots.filter(([key])=>key.startsWith('snapshot:'))
  assert.equal(frames.length,fixture.stores.snapshots.length)
  frames.forEach(([key,frame],i)=>{
    const [name,before]=fixture.stores.snapshots[i]
    assert.equal(key,name)
    assert.deepEqual(frame.records,{order:before.records.order,replaced:before.records.replaced.map(lifted)})
    assert.deepEqual(frame.assets,before.assets)
  })
  await assert.rejects(readVault(),/newer Grimoire/)
})

test('packs say format 2, open in 0.7.0, and a newer pack is refused',async()=>{
  await seed(fixture.stores)
  const vault=await readVault()
  const pack=await exportPack(vault,true)
  assert.equal(await digest(await oldPack.importPack(pack)),last.digest)
  assert.equal(await digest(await importPack(await oldPack.exportPack(vault,true))),last.digest)
  const text=Buffer.from(await pack.arrayBuffer()).toString('latin1')
  assert.match(text,/\{"version":1,"format":2,"records":/)
  const newer=await packWith(vault,3)
  await assert.rejects(importPack(newer),NewerFormatError)
  await assert.rejects(importPack(await packWith(vault,0)),/Unreadable pack format/)
})

/** A valid pack whose manifest carries another number. */
async function packWith(vault,format){
  const stringify=JSON.stringify
  JSON.stringify=(value,...rest)=>stringify(value?.version===1&&value.records?{...value,format}:value,...rest)
  try{return await exportPack(vault,true)}finally{JSON.stringify=stringify}
}

test('a folder with a newer pack is refused without offering an older revision',async()=>{
  await seed(empty)
  const vault={records:[entry('Notes','Kept')],assets:[],version:0}
  const base64=async blob=>Buffer.from(await blob.arrayBuffer()).toString('base64')
  const good=await base64(await exportPack(vault,true)),newer=await base64(await packWith(vault,3))
  const state=desktop([good,newer])
  const storage=await import('../src/sync/storage.ts?newer')
  await assert.rejects(storage.read(),/newer Grimoire/)
  assert.deepEqual([state.asked,state.packs.length,state.ops],[[],2,['read']])
})
