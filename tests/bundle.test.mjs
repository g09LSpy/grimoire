import test from 'node:test'
import assert from 'node:assert/strict'
import {blank,chartOf,migrateChart,serializeChart,deserializeChart,MAP_VERSION} from '../src/features/maps/model.ts'
import {pack,packSet,unpack,unpackMaps} from '../src/features/maps/bundle.ts'
import {adopt,setOf} from '../src/features/maps/hierarchy.ts'
import {keep} from '../src/features/maps/pictures.ts'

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
const own='data:image/webp;base64,'+'UklGRh4AAABXRUJQ'.repeat(40)
function set(){
  const art=keep(own),at=(kind,x,more={})=>({id:kind+x,kind,points:[[x,2]],...more})
  const world={...blank('World'),campaignId:'one',shapes:[at('city',1,{link:'land',art,pinId:'note',entityId:'npc'}),at('pin',2,{link:'elsewhere',dm:true,note:'Hidden'}),at('party',3)]}
  const land={...blank('Country','world'),campaignId:'one',shapes:[at('city',1,{link:'town',art}),at('label',4,{label:'Öst'})],sheets:[{id:'names',name:'Names'}]}
  land.shapes[1].layer='names'
  const town={...blank('City','land'),shapes:[at('custom',1,{image})]}
  return [['world','The World',world],['land','The Land',land],['town','The Town',town]].map(([id,title,chart])=>({id,title,chart}))
}
test('a set of maps keeps its tree, titles and links, and holds each picture once',async()=>{
  const maps=set(),blob=await packSet(maps),text=await blob.text()
  assert.equal(text.split(own).length,2,'one copy of a picture that two maps use')
  assert(!text.includes('"party"'),'the party marker stays behind')
  assert(!text.includes('"campaignId"')&&!text.includes('"npc"')&&!text.includes('elsewhere'),'nothing of the vault goes along')
  const back=await unpackMaps(blob)
  assert.deepEqual(back.map(m=>[m.id,m.title,m.chart.parent]),[['world','The World',undefined],['land','The Land','world'],['town','The Town','land']])
  assert.deepEqual(back.map(m=>m.chart.shapes[0].link),['land','town',undefined])
  assert.equal(back[1].chart.pictures[back[1].chart.shapes[0].art],own)
  assert.equal(back[2].chart.shapes[0].image,image)
  assert.equal(back[0].chart.shapes[1].note,'Hidden')

  const rows=adopt(back,'two'),again=adopt(back,'two')
  assert.deepEqual(rows.map(r=>r.title),['The World','The Land','The Town'])
  const [world,land,town]=rows.map(r=>chartOf(r,rows))
  assert.equal(world.shapes[0].link,rows[1].id);assert.equal(land.shapes[0].link,rows[2].id)
  assert.equal(land.parent,rows[0].id);assert.equal(town.parent,rows[1].id);assert.equal(world.parent,undefined)
  assert([world,land,town].every(c=>c.campaignId==='two'))
  assert(!world.shapes.some(s=>s.kind==='party'),'a campaign has one party marker')
  assert.equal(new Set([...rows,...again].map(r=>r.id)).size,6,'opened twice, the maps stand side by side')
  // What is saved from the vault again is the same set.
  assert.deepEqual((await unpackMaps(await packSet(setOf(rows,rows[0].id)))).map(m=>[m.title,m.chart.shapes.length]),[['The World',2],['The Land',2],['The Town',1]])
  assert.equal(setOf(rows,rows[1].id).length,2,'a branch on its own')
})
test('a single map opens in the same place, and a damaged set does not open',async()=>{
  const [single]=await unpackMaps(await pack({...map(),shapes:map().shapes.map(s=>({...s,link:'x',pinId:'y'}))}))
  assert.equal(single.title,'')
  assert.equal(single.chart.parent,undefined)
  assert(single.chart.shapes.every(s=>s.link===undefined&&s.pinId===undefined&&s.note!==''))
  await assert.rejects(unpack(await packSet(set())),'the old way in takes one map only')
  const twice=set();twice[2].id='land'
  await assert.rejects(packSet(twice))
  const lost=set();lost[1].chart.parent='nowhere'
  await assert.rejects(packSet(lost))
  const loop=set();loop[1].chart.parent='town'
  await assert.rejects(packSet(loop))
  await assert.rejects(packSet([]))
  const nameless=set();nameless[2].title='  '
  assert.equal((await unpackMaps(await packSet(nameless)))[2].title,'City')
  // One picture that hundreds of maps name would fill the memory when each map gets its copy.
  const big='data:image/webp;base64,'+'A'.repeat(4e6),name=keep(big)
  const many=Array.from({length:40},(_,i)=>({id:'m'+i,title:'M',chart:{...blank('City',i?'m0':undefined),shapes:[{id:'a',kind:'tree',points:[[1,1]],art:name}]}}))
  await assert.rejects(packSet(many))
})
