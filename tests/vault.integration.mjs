import 'fake-indexeddb/auto'
import test from 'node:test'
import assert from 'node:assert/strict'
import { migrate } from '../src/core/migrate.ts'
import { readVault, writeVault, backups, backupRaw, getRaw, restore } from '../src/sync/vault.ts'

test('IndexedDB migration, concurrent tabs, retention and reversible restore',async ()=>{
  const raw = JSON.stringify({rev:'original',data:[
    ['Atlas','Canon','Cellar',JSON.stringify({rows:4,cols:4,lines:[],image:'data:image/png;base64,YQ=='})],
    ['NPCs','DM secret','Keeper','[[Cellar]]']
  ]})
  const blank = await readVault()
  assert.deepEqual(blank,{version:0,records:[],assets:[]})
  const {records,assets} = await migrate(raw,backupRaw)
  const [{id:original}] = await backups()
  assert.equal(await getRaw(original),raw)
  assert.equal(await writeVault({...blank,records,assets}),1)
  const [a,b] = await Promise.all([readVault(),readVault()])
  assert.deepEqual(a.records,records)
  assert.equal(await a.assets[0].blob.text(),'a')
  a.records[1].title='First tab'
  b.records[1].title='Second tab'
  const results = await Promise.allSettled([writeVault(a),writeVault(b)])
  assert.equal(results.filter(r=>r.status==='fulfilled').length,1)
  assert.match(results.find(r=>r.status==='rejected').reason.message,/another tab/)
  const winner = await readVault()
  assert.equal(winner.version,2)
  assert.equal(winner.records[1].title,results[0].status==='fulfilled'?'First tab':'Second tab')
  await assert.rejects(restore('snapshot:1',1),/another tab/)
  await assert.rejects(writeVault({...winner,assets:[]}),/Missing attachment/)
  assert.equal((await readVault()).version,2)
  await writeVault({...blank,version:2})
  await restore('snapshot:1',3)
  const restored = await readVault()
  assert.equal(restored.version,4)
  assert.deepEqual(restored.records,records)
  assert.equal(await restored.assets[0].blob.text(),'a')
  await restore('snapshot:3',4)
  assert.deepEqual(await readVault(),{...blank,version:5})
  const current = await readVault()
  current.records.push(records[1])
  for (let i=0;i<22;i++) {
    current.records[0].title=String(i)
    current.version=await writeVault(current)
  }
  assert.equal((await backups()).length,21)
  await assert.rejects(restore('snapshot:1'),/not found/)
  await restore('snapshot:'+(current.version-20))
  assert.equal((await readVault()).records[0].title,'1')
  assert.equal(await getRaw(original),raw)
})
