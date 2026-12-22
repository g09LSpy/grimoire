// Folder vaults hold one pack per revision. Packs of every release must open there, take an edit and restore.
import 'fake-indexeddb/auto'
import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync,readdirSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {digest} from './fixtures/codec.mjs'
import {desktop} from './fixtures/desktop.mjs'
import {revise} from '../src/core/journal.ts'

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
