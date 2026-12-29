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
  // Else new marks would be hidden from the players without a word.
  assert.equal(on(a,{...b,dm:true}),'a')
  assert.equal(on(a,{...b,name:'DM only'}),'a')
  assert.equal(on({...a,dm:true}),'')
})
test('the last used layer comes back only while it can be seen and changed',()=>{
  const a={id:'a',name:'Ground'},b={id:'b',name:'Houses'},c={id:'c',name:'Labels'},before=Object.getOwnPropertyDescriptor(globalThis,'localStorage')
  const last=id=>Object.defineProperty(globalThis,'localStorage',{configurable:true,value:{getItem:()=>JSON.stringify({invented:id})}})
  try{
    last('a')
    assert.equal(on(a,b,c),'a')
    assert.equal(on({...a,hidden:true},b,c),'c')
    assert.equal(on({...a,locked:true},b,{...c,locked:true}),'b')
    assert.equal(on({...a,opacity:0},b),'b')
    last('b');assert.equal(on(a,{...b,dm:true}),'b')
    last('');assert.equal(on(a,b),'')
    last('gone');assert.equal(on(a,b),'b')
  }finally{if(before)Object.defineProperty(globalThis,'localStorage',before);else delete globalThis.localStorage}
})
