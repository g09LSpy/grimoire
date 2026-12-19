import test from 'node:test'
import assert from 'node:assert/strict'
import {blank,chartOf,kinds} from '../src/features/maps/model.ts'
import {stampKinds,stampArt} from '../src/features/maps/palette.ts'
import {distribute,scatter,descendants} from '../src/features/maps/studio.ts'
import {render} from '../src/features/maps/render.ts'
import {makeIndex} from '../src/features/maps/geometry.ts'
import {textures} from '../src/features/maps/terrain.ts'

const mark=(kind,id,extra={})=>({id,kind,points:[[3,3]],...extra})
const reopen=chart=>chartOf({fields:{chart:JSON.parse(JSON.stringify(chart))}},[])
test('new stamp art and textures survive a map JSON roundtrip',()=>{
  const chart=blank()
  for(const name of stampKinds){
    assert.ok(kinds.includes(name)&&stampArt(name))
    chart.shapes.push(mark(name,name,{shadow:true,flipX:true,opacity:.7}))
  }
  for(const texture of textures)chart.shapes.push(mark('paint',texture,{texture}))
  const svg=render(reopen(chart),false)
  for(const name of stampKinds)assert.ok(svg.includes('glyph-'+name))
  for(const key of textures.slice(1))assert.ok(svg.includes('tile-'+key.replaceAll(' ','')))
  assert.doesNotMatch(svg,/data-id=|undefined|NaN/)
})
test('mask order, private ancestors and map styles',()=>{
  const chart={...blank(),grid:true,gridType:'hex',gridColor:'#abcd12',effect:'night',shapes:[
    mark('coast','a'),mark('cutout','b'),mark('paint','c'),mark('erase','d'),mark('paint','e',{color:'#123456'}),
    mark('castle','f',{dm:true}),mark('portal','g',{site:'f'})]}
  const svg=render(reopen(chart),false)
  assert.equal(svg.match(/<mask /g).length,2)
  assert.match(svg,/feColorMatrix/)
  assert.match(svg,/#abcd12/)
  assert.match(svg,/#123456/)
  assert.doesNotMatch(svg,/glyph-castle|glyph-portal/)
  assert.match(render(chart),/glyph-portal/)
  assert.throws(()=>reopen({...chart,background:'url(evil)'}))
  assert.throws(()=>reopen({...chart,shapes:[mark('paint','bad',{texture:'bogus'})]}))
})
test('trail spacing, bounded area fill and repeatable variation',()=>{
  const path=[[0,0],[.5,0],[3,0]]
  assert.deepEqual(distribute(path,'Trail',1),[[0,0],[1,0],[2,0],[3,0]])
  assert.equal(distribute([[0,0],[100,100]],'Area',.1).length,500)
  const batch=()=>scatter(mark('tree','a'),path,.8,'oak',()=> 'id')
  assert.deepEqual(batch(),batch())
})
test('brush bounds and nested sites survive order changes',()=>{
  const s=mark('paint','paint',{weight:12})
  assert.equal(makeIndex([s])([8,3,9,4],1).length,1)
  const shapes=[mark('bed','c',{site:'b'}),mark('roof','b',{site:'a'})]
  assert.deepEqual([...descendants(shapes,new Set(['a']))],['a','b','c'])
})

test('layer order and hidden descendants survive reopening',()=>{
  const chart=reopen({...blank(),sheets:[{id:'upper',name:'Canopy',opacity:.5}],shapes:[
    mark('tree','a',{layer:'upper'}),mark('rock','b'),mark('portal','c',{site:'a'})]})
  const svg=render(chart)
  assert.ok(svg.indexOf('data-id="a"')>svg.indexOf('data-id="b"'))
  assert.match(svg,/opacity="0.5"/)
  chart.sheets[0].hidden=true
  assert.doesNotMatch(render(chart,false),/glyph-tree|glyph-portal/)
})
