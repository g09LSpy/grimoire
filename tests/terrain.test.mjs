import {test} from 'node:test'
import assert from 'node:assert/strict'
import {brush,fillInk,ocean,textures} from '../src/features/maps/terrain.ts'

const mark={id:'a',kind:'coast',weight:2,points:[[3,5],[9,5]]}
test('terrain fills have distinct original paths, reusable transforms and safe fallback',()=>{
  const paths=new Set()
  assert.equal(fillInk(mark,new Map()),'')
  assert.equal(fillInk({...mark,texture:'invalid',gradient:'invalid'},new Map()),'')
  for(const texture of textures.slice(1)){
    const defs=new Map(),s={...mark,texture,textureAngle:45,textureScale:.5}
    assert.equal(fillInk(s,defs),fillInk(s,defs))
    assert.equal(defs.size,1)
    const xml=[...defs.values()].join('')
    assert.match(xml,/rotate\(45\) scale\(0.5\)/)
    paths.add(xml.match(/<path d="([^"]+)"/)[1])
  }
  assert.equal(paths.size,textures.length-1)
  assert(paths.size>=100)
  for(const name of ['Bone','Flesh','Wet-stone','Checkerboard','Parquet','Carpet','Void-stars'])assert.ok(textures.includes(name+'-Mosaic'))
  for(const path of paths)assert.doesNotMatch(path,/NaN|undefined|Infinity/)
})

test('coastal spray is deterministic with soft edges, shore foam and gradient ink',()=>{
  const draw=id=>{
    const defs=new Map()
    const svg=brush({...mark,id,scatter:.5,hardness:.5,gradient:'#abcdef'},defs,false)
    return [...defs.values()].join('')+svg
  }
  assert.equal(draw('a'),draw('a'))
  assert.notEqual(draw('a'),draw('b'))
  for(const expected of ['feGaussianBlur','linearGradient','#abcdef','#fff7df','<circle'])assert(draw('a').includes(expected))
  assert.doesNotMatch(brush(mark,new Map(),true),/#fff7df/)
})

test('ocean is opt-in and its style controls depth shading',()=>{
  const defs=new Map(),c={rows:30,cols:40}
  assert.equal(ocean(c,defs,'#345678'),'#345678')
  assert.equal(defs.size,0)
  assert.equal(ocean({...c,ocean:true,styleId:'parchment'},defs,'#345678'),'url(#ocean)')
  const warm=defs.get('ocean')
  assert.match(warm,/waves/)
  assert.match(warm,/depth/)
  ocean({...c,ocean:true,styleId:'watercolour'},defs,'#345678')
  assert.notEqual(defs.get('ocean'),warm)
})
