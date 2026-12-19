import test from 'node:test'
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {classes, cost, derive, roll} from '../src/features/characters/engine.ts'
import {catalog, origin} from '../src/features/characters/catalog.ts'

test('point buy validates every score and charges the higher tiers',()=>{
  assert.equal(cost([15,14,13,12,10,8]),27)
  assert.equal(cost([15,15,15,8,8,8]),27)
  assert.equal(cost([15,15,15,15,8,8]),36)
  for(const n of [7,16,8.5,NaN])assert.equal(cost([n,10,10,10,10,10]),Infinity)
  assert.equal(cost([10,10]),Infinity)
})

test('ability dice drop the lowest, enforce bounds and cap retry work',()=>{
  let i=0
  const result=roll('4d6dl1',90,90,()=>[.99,0,.7,.51][i++%4])
  assert.deepEqual(result.scores,Array(6).fill(15))
  assert.equal(result.history.length,7)
  assert.match(result.history[1],/Dropped 1/)
  assert.deepEqual(roll('2d6 + 6',48,48,()=>0).scores,Array(6).fill(8))
  for(const formula of ['4d6dl4','0d6','200d6','1d101','3d6*3'])assert.throws(()=>roll(formula))
  assert.throws(()=>roll('3d6',109,120),/range/)
  assert.throws(()=>roll('1d6',36,36,()=>0),/1,000/)
})

test('fighter saves, proficiency, expertise, armor and hit points scale with level',()=>{
  const hero={levels:Array(5).fill('Fighter'),scores:[15,14,14,9,13,8],bonus:[1,0,0,0,0,0],
    species:'Dwarf',armor:'Chain Mail',shield:true,feats:['Defense','Tough','Alert'],
    proficient:['Athletics'],expertise:['Perception']}
  const d=derive(hero)
  assert.equal(d.pb,3)
  assert.equal(d.hp,12+4*8+5+10)
  assert.equal(d.ac,19)
  assert.equal(d.initiative,5)
  assert.equal(d.attack,6)
  assert.equal(d.saves.STR,6)
  assert.equal(d.saves.INT,-1)
  assert.equal(d.skills.Athletics,6)
  assert.equal(d.passive,17)
  const custom=derive({...hero,overrides:{ac:12,'skill:Perception':0,'save:STR':-1}})
  assert.equal(custom.ac,12)
  assert.equal(custom.passive,10)
  assert.equal(custom.saves.STR,-1)
})

test('multiclass hit dice, spell slots, pact magic and first class saves stay distinct',()=>{
  const d=derive({levels:['Wizard','Wizard','Paladin','Warlock','Warlock','Warlock'],
    scores:[8,10,10,16,10,14],casting:'INT',rolls:[0,2]})
  assert.equal(d.hp,6+2+6+3*5)
  assert.equal(d.saves.INT,6)
  assert.equal(d.saves.CHA,2)
  assert.equal(d.dc,14)
  assert.deepEqual(d.slots,[4,2,0,0,0,0,0,0,0])
  assert.match(d.pact,/^2 [x\u00d7] level 2$/)
  const capped=derive({levels:Array(21).fill('Wizard')})
  assert.equal(capped.level,20)
  assert.equal(capped.pb,6)
  assert.deepEqual(capped.slots,[4,3,3,3,3,2,2,1,1])
})

test('armor alternatives never stack and shields disable monk defense',()=>{
  const hero={levels:['Monk','Barbarian'],scores:[10,18,14,10,16,10]}
  assert.equal(derive(hero).ac,17)
  assert.equal(derive({...hero,shield:true}).ac,18)
  assert.equal(derive({...hero,armor:'Half Plate'}).ac,17)
  assert.equal(derive({...hero,armor:'Plate',scores:[10,8]}).ac,18)
})

test('catalog recovers after failure, reads real offline rules and isolates edits',async t=>{
  let offline=true
  t.mock.method(globalThis,'fetch',async path=>{
    assert.match(path,/^\/rules\/[a-z]+\.json$/)
    if(offline)return new Response(null,{status:404})
    return new Response(await readFile(new URL('../src/data'+path,import.meta.url)))
  })
  await assert.rejects(catalog(),/local reference library/)
  offline=false
  const data=await catalog()
  assert.deepEqual(data.classes.map(c=>c.title).sort(),Object.keys(classes).sort())
  assert.equal(data.subclasses.length,12)
  assert.equal(data.subclasses.find(s=>s.parent==='Wizard').title,'Evoker')
  const fireball=data.spells.find(s=>s.title==='Fireball')
  assert.equal(fireball.level,3)
  assert.ok(fireball.classes.includes('Wizard'))
  const soldier=origin('Soldier')
  assert.deepEqual(soldier.abilities,['STR','DEX','CON'])
  assert.deepEqual(soldier.skills,['Athletics','Intimidation'])
  assert.equal(soldier.feat,'Savage Attacker')
  assert.match(soldier.equipment,/Spear/)
  assert.deepEqual(origin('Homebrew').skills,[])
  data.classes.pop()
  assert.equal((await catalog()).classes.length,12)
})

