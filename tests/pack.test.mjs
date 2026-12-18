import { test } from 'node:test'
import assert from 'node:assert/strict'
import { exportPack, importPack } from '../src/packs/pack.ts'

const updatedAt = '2026-02-01T10:01:00Z'
const row = {id:'dm-1',kind:'Monsters',title:'Åska',body:'[[Road]]',tags:['mist'],fields:{hp:30},
  role:'dm',ownerId:'dm',revision:2,updatedAt,notes:[{text:'secret',at:updatedAt,pinned:true,imageId:'portrait'}],review:[]}
const asset = (id,text) => ({id,blob:new Blob([text],{type:'image/png'})})
const assets = [asset('portrait','note image'),asset('unrelated','excluded'),asset('old','history image')]

test('ordinary custom field names do not add attachment dependencies',async()=>{
  const records=[{...row,fields:{imageId:'user defined value',description:'\nOne\r\nTwo'}}]
  const incoming=await importPack(await exportPack({records,assets}))
  const again=await importPack(await exportPack(structuredClone(incoming)))
  assert.deepEqual(again.records,records)
  assert.deepEqual(again.assets.map(x=>x.id),['portrait'])
})

test('selection includes only attached files, including historical notes',async () => {
  const records = [{...row,history:[{...row,revision:1,imageId:'old'}]}]
  const pack = await exportPack({records,assets})
  assert.equal(pack.type,'application/zip')
  const result = await importPack(pack)
  assert.deepEqual(result.records,records)
  assert.deepEqual(result.assets.map(x=>x.id),['portrait','old'])
  assert.deepEqual(await Promise.all(result.assets.map(x=>x.blob.text())),['note image','history image'])
  assert.equal(result.assets[0].blob.type,'image/png')
  assert.deepEqual(await importPack(await exportPack({records:[],assets})),{records:[],assets:[]})
})
test('pack rejects duplicates, invalid shape, foreign ownership and missing or unsupported attachments',async () => {
  for (const patch of [{role:'player'},{id:'../file'},{fields:[]},{notes:[{}]},{review:null},{revision:1.5},{history:[{}]}]) {
    await assert.rejects(exportPack({records:[{...row,...patch}],assets}))
  }
  await assert.rejects(exportPack({records:[row,row],assets}),/Duplicate/)
  await assert.rejects(exportPack({records:[row],assets:[]}),/Missing/)
  await assert.rejects(exportPack({records:[row],assets:[...assets,assets[0]]}),/duplicate/)
  await assert.rejects(exportPack({records:[row],assets:[{id:'portrait',blob:new Blob(['<svg>'],{type:'image/svg+xml'})}]}),/Unsupported/)
})
test('pack rejects traversal, compression, corrupt CRC, truncated and inconsistent ZIP directory',async () => {
  const bytes = new Uint8Array(await (await exportPack({records:[row],assets})).arrayBuffer())
  const central = new DataView(bytes.buffer).getUint32(bytes.length - 6, true)
  for(const pos of [0,8,14,18,30,44,central-1,central+46,bytes.length-6]){
    const b = bytes.slice()
    b[pos] ^= 1
    await assert.rejects(importPack(new Blob([b])))
  }
  const b = bytes.slice()
  b.set(new TextEncoder().encode('../hidden.txt'),30)
  await assert.rejects(importPack(new Blob([b])))
  await assert.rejects(importPack(new Blob([bytes.slice(0,-1)])))
  await assert.rejects(importPack(new Blob([bytes,'trailing'])))
})
