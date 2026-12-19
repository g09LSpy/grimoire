import test from 'node:test'
import assert from 'node:assert/strict'
import {blank,chartOf,migrateChart,serializeChart,deserializeChart,MAP_VERSION} from '../src/features/maps/model.ts'
import {pack,unpack} from '../src/features/maps/bundle.ts'

const image='data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII='
const map=()=>({...blank(),parent:'world',sheets:[{id:'floor',name:'Öst'}],shapes:[
  {kind:'custom',id:'a',points:[[4,5]],layer:'floor',dm:true,note:'Hidden vault',image},
  {kind:'custom',id:'b',points:[[1,2]],site:'a',image}
]})
test('unversioned scenes migrate on an independent copy and reject newer formats',()=>{
  const legacy=map()
  delete legacy.schemaVersion
  const scene=migrateChart(legacy)
  assert.equal(scene.schemaVersion,MAP_VERSION)
  scene.shapes[0].points[0][0]=42
  assert.equal(legacy.shapes[0].points[0][0],4)
  assert.equal(legacy.schemaVersion,undefined)
  assert.deepEqual(deserializeChart(serializeChart(map())),map())
  for(const schemaVersion of [null,'1',-1,MAP_VERSION+1])
    assert.throws(()=>migrateChart({...legacy,schemaVersion}))
})
test('reject invalid layer, site and parent relationships',()=>{
  for(const patch of [{layer:'missing'},{site:'missing'},{site:'b'}]){
    const scene=map()
    Object.assign(scene.shapes[0],patch)
    assert.throws(()=>migrateChart(scene))
  }
  assert.throws(()=>chartOf({id:'town',fields:{chart:map()}},[{id:'world',fields:{chart:{parent:'town'}}}]))
})
test('private ZIP round trip retains Unicode, notes and links and deduplicates PNG bytes',async()=>{
  const scene=map(),blob=await pack(scene)
  assert.equal(scene.shapes[0].image,image)
  const data=new Uint8Array(await blob.arrayBuffer())
  assert.equal(new DataView(data.buffer).getUint16(data.length-12,true),2)
  assert.deepEqual(await unpack(blob),scene)
  assert.deepEqual(await unpack(await pack(blank())),blank())
  assert.deepEqual(await (await pack(scene)).arrayBuffer(),data.buffer)
  await assert.rejects(unpack(blob.slice(0,-1)))
  data[45]^=1
  await assert.rejects(unpack(new Blob([data])))
  await assert.rejects(unpack(new Blob(['not a zip'])))
})
