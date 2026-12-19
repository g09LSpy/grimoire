import test from 'node:test'
import assert from 'node:assert/strict'
import {readPack,slices,safeVector} from '../src/features/maps/packs.ts'

const png='data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRZkAAAAASUVORK5CYII='
const source={name:'Bracken',tags:['woods','forest'],id:'external',png}
const archive=item=>JSON.stringify({format:'grimoire-stamps',version:1,items:[item]})
test('personal packs preserve tags and image content, without reusing imported IDs',()=>{
  const [stamp]=readPack(archive(source)).items
  assert.notEqual(stamp.id,source.id)
  assert.deepEqual(stamp.tags,source.tags)
  assert.equal(stamp.png,png)
  for(const patch of [{name:''},{tags:[null]},{png:'https://example.invalid'},{png:'data:image/svg+xml,test'},{png:png.replace('AAAAEAAAAB','AAgAEAAAAB')}]){
    assert.throws(()=>readPack(archive({...source,...patch})))
  }
  assert.throws(()=>readPack(archive(source).replace('"version":1','"version":2')))
})
test('slicing covers uneven sheets exactly in row-major order',()=>{
  assert.deepEqual(slices(5,7,2,2),[[0,0,3,4],[3,0,2,4],[0,4,3,3],[3,4,2,3]])
  assert.throws(()=>slices(1000,1000,20,20))
  assert.throws(()=>slices(1,1,2,1))
  assert.throws(()=>slices(100,100,0,2))
})
test('external SVG entities and stylesheets are rejected before parsing',()=>{
  for(const value of ['<!DOCTYPE svg><svg/>','<?xml-stylesheet href="other.css"?><svg/>'])
    assert.throws(()=>safeVector(value),/standalone/)
})

import {pack,unpack} from '../src/features/maps/bundle.ts'
import {blank} from '../src/features/maps/model.ts'
import {tableView} from '../src/features/maps/table.ts'
test('map with optional homebrew stamps and a private region table',async()=>{
  const chart=blank()
  chart.shapes.push({kind:'region',id:'a',points:[[1,1],[2,1],[2,2]],encounters:'secret patrol'})
  let received
  const scene=await unpack(await pack(chart,archive(source)),async raw=>{received=readPack(raw)})
  assert.equal(received.items[0].png,png)
  assert.equal(scene.shapes[0].encounters,'secret patrol')
  assert.ok(!JSON.stringify(tableView(scene)).includes('secret patrol'))
  await assert.rejects(pack(chart,archive({...source,png:'bad'})))
})
