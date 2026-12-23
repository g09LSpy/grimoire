import test from 'node:test'
import assert from 'node:assert/strict'
import {blueprints,compose,preset} from '../src/features/maps/scenes.ts'
import {illustrate} from '../src/features/maps/scenery.ts'
import {familyOf} from '../src/features/maps/pictures.ts'

const scene=(name,styleId)=>{
  const i=blueprints.findIndex(b=>b[0]===name),base=preset(i)
  return compose({...base,styleId:styleId??base.styleId},i,true)
}
test('new maps use the painted stamps, the same ones for the same seed',()=>{
  for(const name of ['World','Mountain valley','Tavern','Forest battle']){
    const painted=c=>c.shapes.filter(s=>s.art).map(s=>s.art),first=scene(name)
    assert.ok(painted(first).length>10,name)
    for(const art of painted(first))assert.ok(familyOf(art),art)
    assert.deepEqual(painted(scene(name)),painted(first))
  }
})
test('pen and ink styles keep their drawings, and nothing already dressed is changed',()=>{
  assert.equal(scene('World','ink').shapes.filter(s=>s.art).length,0)
  const own={id:'a',kind:'tree',points:[[1,1]],art:'own-1'},[same]=illustrate([own])
  assert.equal(same,own)
})
