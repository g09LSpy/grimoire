// Vaults, packs and journals written by the real code of every release must open, edit, restore and travel intact.
import 'fake-indexeddb/auto'
import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync,readdirSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {seed,dump,decode,digest} from './fixtures/codec.mjs'
import {readVault,writeVault,restore,backups,getRaw} from '../src/sync/vault.ts'
import {exportPack,importPack} from '../src/packs/pack.ts'
import {migrate} from '../src/core/migrate.ts'
import {project,merge} from '../src/core/scope.ts'
import {revise,buildIndex} from '../src/core/journal.ts'

const folder=new URL('./fixtures/',import.meta.url)
const unpack=name=>gunzipSync(readFileSync(new URL(name,folder)))
const tags=readdirSync(folder).filter(f=>/^v.*\.json\.gz$/.test(f)).map(f=>f.slice(0,-8)).sort()
const vaults=Object.fromEntries(tags.map(tag=>[tag,JSON.parse(unpack(tag+'.json.gz'))]))
const packs=Object.fromEntries(tags.map(tag=>[tag,unpack(tag+'.pack.gz')]))
const stored=(fixture,store)=>new Map(decode(fixture.stores[store]))

test('there is a fixture for every released version',()=>{
  assert.deepEqual(tags,['v0.1.0-alpha.1','v0.2.0','v0.3.0','v0.3.1','v0.3.2','v0.4.0','v0.5.0','v0.5.1','v0.6.0','v0.7.0'])
})

for(const tag of tags){
  const fixture=vaults[tag],last=fixture.states.at(-1)

  test(tag+' vault opens with every record, history entry, note and picture',async()=>{
    await seed(fixture.stores)
    const vault=await readVault()
    const head=stored(fixture,'meta').get('head'),records=stored(fixture,'records'),assets=stored(fixture,'assets')
    assert.equal(vault.version,head.version)
    assert.deepEqual(vault.records,head.records.map(id=>records.get(id)))
    assert.deepEqual(vault.assets.map(a=>a.id),head.assets)
    for(const {id,blob} of vault.assets){
      assert.equal(blob.type,assets.get(id).blob.type)
      assert.deepEqual(await blob.bytes(),await assets.get(id).blob.bytes())
    }
    assert.equal(await digest(vault),last.digest)
    for(const kind of fixture.kinds)if(kind!=='Monsters')assert.ok(vault.records.some(r=>r.kind===kind),kind)
    assert.ok(vault.records.some(r=>r.history?.length>=3)&&vault.records.some(r=>r.notes.some(n=>n.imageId)))
    const listed=(await backups()).map(b=>b.id)
    for(const {id} of head.history)assert.ok(listed.includes(id),id)
    for(const [id,raw] of fixture.stores.raw)assert.equal(await getRaw(id),raw)
  })

  test(tag+' vault can be edited, saved and taken back to every older snapshot',async()=>{
    for(const [i,state] of fixture.states.slice(0,-1).entries()){
      await seed(fixture.stores)
      const before=await readVault()
      await restore(fixture.states[i].snapshot,before.version)
      const old=await readVault()
      assert.equal(await digest(old),state.digest,state.snapshot)
      await restore('snapshot:'+before.version,old.version)
      assert.equal(await digest(await readVault()),last.digest)
    }
    await seed(fixture.stores)
    const vault=await readVault()
    const target=vault.records.find(r=>r.title==='Sample NPCs')
    const records=vault.records.map(r=>r===target?revise(r,{body:'Edited after the upgrade'}):r)
    assert.equal(await writeVault({...vault,records}),vault.version+1)
    const edited=await readVault()
    assert.deepEqual(edited.records,records)
    assert.deepEqual(edited.records.find(r=>r.id===target.id).history[0].body,target.body)
    await restore('snapshot:'+vault.version,edited.version)
    assert.equal(await digest(await readVault()),last.digest)
  })

  test(tag+' vault survives campaign scoping, search and a full export and import',async()=>{
    await seed(fixture.stores)
    const vault=await readVault()
    // Saving in a second campaign puts that one first, so look the campaign up by name.
    const campaign=vault.records.find(r=>r.title==='The Drowned Bell').id
    const visible=project(vault,campaign)
    const full=merge(vault,campaign,visible.records,visible.assets)
    const plain=rows=>new Map(rows.map(({campaignId,...r})=>[r.id,r]))
    assert.deepEqual(plain(full.records),plain(vault.records))
    assert.ok(buildIndex(visible.records)('turned coat').some(r=>r.title==='Sample NPCs'))
    const copy=await importPack(await exportPack(vault,true))
    assert.equal(await digest(copy),last.digest)
  })

  test(tag+' pack imports whole, also into an empty vault',async()=>{
    const selection=await importPack(new Blob([packs[tag]]))
    assert.equal(selection.records.length,fixture.pack.records)
    assert.equal(await digest(selection),fixture.pack.digest)
    assert.equal(JSON.stringify(selection.records),JSON.stringify((await inVault(fixture)).records))
    await seed({meta:[],records:[],assets:[],snapshots:[],raw:[]})
    await writeVault({...selection,version:0})
    const again=await readVault()
    assert.equal(await digest(again),fixture.pack.digest)
    assert.equal(await digest(await importPack(await exportPack(again,true))),fixture.pack.digest)
  })
}
async function inVault(fixture){
  await seed(fixture.stores)
  return readVault()
}

test('workbench journals import from every envelope with sheets, maps and pictures',async()=>{
  const source=JSON.parse(readFileSync(new URL('journal-array.json',folder),'utf8'))
  for(const name of ['journal-array','journal-export','journal-host','journal-bom']){
    const raw=readFileSync(new URL(name+'.json',folder),'utf8')
    let kept
    const {records,assets}=await migrate(raw,async text=>{kept=text})
    assert.equal(kept,raw)
    const rows=name==='journal-bom'?source.slice(0,3):source
    assert.deepEqual(records.map(r=>[r.kind,r.tags[0],r.title]),rows.map(r=>r.slice(0,3)))
    assert.equal(assets.length,name==='journal-bom'?1:2)
    const hero=records[2]
    assert.deepEqual([hero.fields.Species,hero.fields['Current HP'],hero.fields.custom],['Dwarf','21',[1,'α',null]])
    if(name!=='journal-bom'){
      assert.equal(records[6].body,source[6][3])
      assert.deepEqual(records[10].fields.lines,JSON.parse(source[10][3]).lines)
    }
    await seed({meta:[],records:[],assets:[],snapshots:[],raw:[]})
    await writeVault({records,assets,version:0})
    assert.equal(await digest(await readVault()),await digest({records,assets}))
  }
})

test('a fixture is read back exactly as it was seeded',async()=>{
  for(const tag of tags){
    await seed(vaults[tag].stores)
    assert.deepEqual(await dump(),vaults[tag].stores)
  }
})
