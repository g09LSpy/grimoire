// Folder vaults hold one pack per revision. Packs of every release must open there, take an edit and restore.
import 'fake-indexeddb/auto'
import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync,readdirSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {digest} from './fixtures/codec.mjs'
import {desktop} from './fixtures/desktop.mjs'
import {entry,revise} from '../src/core/journal.ts'

const folder=new URL('./fixtures/',import.meta.url)
const read=name=>gunzipSync(readFileSync(new URL(name,folder)))
const tags=readdirSync(folder).filter(f=>/^v.*\.pack\.gz$/.test(f)).map(f=>f.slice(0,-8))

for(const tag of tags)test(tag+' folder vault opens, saves and restores',async()=>{
  const expected=JSON.parse(read(tag+'.json.gz')).pack
  const state=desktop([read(tag+'.pack.gz').toString('base64')])
  const storage=await import('../src/sync/storage.ts?'+tag)
  const vault=await storage.read()
  assert.equal(vault.version,1)
  assert.equal(await digest(vault),expected.digest)
  assert.match(await storage.verify(vault),new RegExp('^Verified '+expected.records+' entries'))
  const records=vault.records.map((r,i)=>i?r:revise(r,{body:'Edited in the folder'}))
  assert.equal(await storage.write({...vault,records}),2)
  const edited=await storage.read()
  assert.deepEqual(edited.records,records)
  await storage.restore('1',2)
  assert.equal(await digest(await storage.read()),expected.digest)
  assert.equal(state.packs.length,3)
  assert.deepEqual(state.asked,[])
})

test('storage passes the previous vault on, so a save without a folder writes one record',async t=>{
  desktop([],{folder:false})
  const storage=await import('../src/sync/storage.ts?quick')
  const blank=await storage.read()
  await storage.write({...blank,records:[entry('Notes','One'),entry('Notes','Two')]})
  const vault=await storage.read()
  const put=t.mock.method(IDBObjectStore.prototype,'put')
  const all=t.mock.method(IDBObjectStore.prototype,'getAll')
  const next={...vault,records:vault.records.map((r,i)=>i?r:revise(r,{body:'Edited'}))}
  next.version=await storage.write(next,vault)
  assert.equal(all.mock.callCount(),0)
  assert.deepEqual(put.mock.calls.map(c=>c.arguments[1]),[next.records[0].id,'head'])
  assert.deepEqual((await storage.read()).records,next.records)
})
