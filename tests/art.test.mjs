import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import {plates,plate,slug,headerFor,emptyFor,forCreature,plateFor,sceneFor} from '../src/ui/art.ts'

const tabs=['Campaign','Maps','Characters','Sessions','Story','Notes','World','NPCs','Gear','Monsters','Prep','Rules','Vault','Legal']
const spec=JSON.parse(fs.readFileSync('docs/design/art.json','utf8'))
const size=p=>fs.statSync('public'+p.file).size

test('every tab has a header plate and the rest fail quietly',()=>{
  for(const tab of tabs)assert.ok(headerFor(tab)?.roles.includes('header'),tab)
  assert.equal(new Set(tabs.map(t=>headerFor(t).id)).size,tabs.length)
  assert.equal(emptyFor('Legal'),undefined)
  assert.equal(headerFor('Nowhere'),undefined)
})
test('plates are bundled, small enough and match the manifest',()=>{
  const files=fs.readdirSync('public/art')
  assert.deepEqual(files.sort(),plates.map(p=>p.file.slice(5)).sort())
  for(const p of plates.filter(p=>p.roles.includes('header')))assert.ok(size(p)<=250_000,p.id)
  assert.ok(plates.reduce((n,p)=>n+size(p),0)<6_000_000)
  assert.equal(new Set(plates.map(p=>p.id)).size,plates.length)
})
test('every plate has a checked licence, alternative text and a credit in ASSETS.md',()=>{
  const assets=fs.readFileSync('ASSETS.md','utf8')
  for(const p of spec.plates){
    const s=spec.sources[p.source]
    assert.ok(s.check['usage.access']==='CC0'||s.check.is_public_domain===true,p.id)
    const shipped=plate(p.id)
    assert.ok(shipped.alt&&shipped.title&&shipped.artist&&shipped.date,p.id)
    assert.equal(shipped.licence,'CC0 1.0')
    assert.ok(assets.includes('`'+p.id+'`')&&assets.includes(s.record),p.id)
  }
})
test('creatures resolve by id or name, then by family',()=>{
  const monsters=JSON.parse(fs.readFileSync('src/data/rules/monsters.json','utf8'))
  const known=new Set(monsters.map(m=>slug(m.id)))
  for(const p of plates)for(const name of p.creatures??[])assert.ok(known.has(name),name+' is not an SRD creature')
  assert.equal(slug('monsters/giant-boar'),'giant-boar')
  assert.equal(forCreature('monsters/hydra'),forCreature('Hydra'))
  assert.ok(plateFor('Hydra').width>forCreature('Hydra').width)
  assert.equal(forCreature('Copper Dragon Wyrmling','Medium Dragon (Metallic)').types[0],'dragon')
  assert.equal(forCreature('Gelatinous Cube','Large Ooze'),undefined)
  assert.equal(plateFor('Gelatinous Cube'),undefined)
})
test('scenes are found by their words',()=>{
  assert.ok(sceneFor('Storm off the coast'))
  assert.equal(sceneFor('The old forests'),sceneFor('forest'))
  assert.equal(sceneFor('Nothing in particular'),undefined)
})
