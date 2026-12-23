// Imported entries with older versions once blocked every later export. Backups must work from such a vault too.
import 'fake-indexeddb/auto'
import test from 'node:test'
import assert from 'node:assert/strict'
import {seed} from './fixtures/codec.mjs'
import * as old from './fixtures/app-0.7.0/src/sync/vault.ts'
import {importRows} from '../src/app/remap.ts'
import {entry,revise} from '../src/core/journal.ts'
import {exportPack,importPack} from '../src/packs/pack.ts'
import {readVault,writeVault} from '../src/sync/vault.ts'

const empty={meta:[],records:[],assets:[],snapshots:[],raw:[]}
const json=value=>JSON.parse(JSON.stringify(value))
const picture=()=>[{id:'pic',blob:new Blob(['x'],{type:'image/png'})}]
const reed=()=>revise(revise({...entry('NPCs','Reed','one'),imageId:'pic'},{body:'two'}),{body:'three'})

test('a vault with an imported history can be exported, also after a reload',async()=>{
  await seed(empty)
  const draft=await importPack(await exportPack({records:[reed(),entry('Notes','Plain')],assets:picture()}))
  const choices=draft.records.map(r=>({include:true,title:r.title,kind:r.kind}))
  const {rows,assets}=importRows({draft:draft.records,choices,existing:new Set(),conflicts:''},draft.assets)
  assert.equal(Object.hasOwn(rows[0].history[0],'history'),false)
  assert.equal(Object.hasOwn(rows[1],'history'),false)
  await writeVault({records:rows,assets,version:0})
  const vault=await readVault()
  const copy=await importPack(await exportPack(vault,true))
  assert.deepEqual(copy.records,json(vault.records))
  assert.deepEqual(copy.records[0].history.map(h=>h.body),['two','one'])
})

// What the import of 0.7.0 made of every entry, version by version.
const remap070=r=>({...r,history:r.history?.map(remap070)})

test('a vault that 0.7.0 damaged this way exports everything and stays editable',async()=>{
  await seed(empty)
  const rows=[reed(),entry('Notes','Plain')].map(remap070)
  await old.writeVault({records:rows,assets:picture(),version:0})
  const vault=await readVault()
  assert.ok(Object.hasOwn(vault.records[0].history[0],'history'),'the damage is really there')
  const before=structuredClone(vault.records)
  const copy=await importPack(await exportPack(vault,true))
  assert.deepEqual(copy.records,json(vault.records))
  assert.deepEqual(vault.records,before,'exporting changes nothing in the vault')
  // The entry can be edited and then exported again.
  const next={...vault,records:vault.records.map((r,i)=>i?r:revise(r,{body:'four'}))}
  next.version=await writeVault(next,vault)
  const again=await importPack(await exportPack(await readVault()))
  assert.deepEqual(again.records[0].history.map(h=>h.body),['three','two','one'])
})

test('a version that really holds versions of its own is still refused',async()=>{
  const row=reed()
  const nested={...row,history:[{...row.history[0],history:[row.history[1]]}]}
  await assert.rejects(exportPack({records:[nested],assets:picture()}),/history/i)
})
