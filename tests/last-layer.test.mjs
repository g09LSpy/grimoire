import test from 'node:test'
import assert from 'node:assert/strict'
import {openingLayer} from '../src/features/maps/editor/lastLayer.ts'
import {blank} from '../src/features/maps/model.ts'

const on=(...sheets)=>openingLayer({...blank('City'),sheets},'invented')
test('without a last used layer, a map opens on the top one that can be seen and changed',()=>{
  const a={id:'a',name:'Ground'},b={id:'b',name:'Houses'},c={id:'c',name:'Labels'}
  assert.equal(on(a,b,c),'c')
  assert.equal(on(a,b,{...c,locked:true}),'b')
  assert.equal(on(a,{...b,hidden:true},{...c,opacity:0}),'a')
  assert.equal(on({...a,locked:true}),'')
  assert.equal(on(),'')
})
