import test from 'node:test'
import assert from 'node:assert/strict'
import {blueprints,preset,compose} from '../src/features/maps/scenes.ts'
import {blank,migrateChart,serializeChart,deserializeChart} from '../src/features/maps/model.ts'
import {render} from '../src/features/maps/render.ts'
import {connectPaths} from '../src/features/maps/organization.ts'

test('every desktop setup creates blank and editable scenes that survive the vault codec',()=>{
  assert.equal(blueprints.length,24)
  for(const [i,[name]] of blueprints.entries()){
    const source=preset(i)
    assert.equal(compose(source,i,false).shapes.length,0)
    const scene=compose(source,i,true)
    assert.ok(scene.shapes.length>5,name)
    assert.equal(source.shapes.length,0)
    const copy=deserializeChart(serializeChart(scene))
    assert.deepEqual(copy,JSON.parse(JSON.stringify(scene)))
    assert.doesNotMatch(render(copy,false),/NaN|undefined|Infinity/)
  }
})
test('untrusted effects fail validation and transparent exports omit paper and weather',()=>{
  const base={...blank(),styleId:'world',ambient:'#102030',ambientAmount:.28,grain:.25,vignette:.75,weather:'Rain',weatherOpacity:.5,
    shapes:[{kind:'paint',id:'s',square:true,points:[[3,3],[5,4]]}]}
  const chart=migrateChart(base)
  const svg=render(chart,false)
  assert.match(svg,/stroke-linecap="square"/)
  assert.match(svg,/#102030/)
  assert.match(svg,/opacity="0.5" pointer-events/)
  assert.doesNotMatch(render(chart,false,undefined,1,true),/#102030|paper-grain|url\(#weather\)/)
  for(const patch of [{vignette:-1},{grain:Infinity},{ambient:'red'},{ambientAmount:2},{weatherOpacity:'1'}])
    assert.throws(()=>migrateChart({...base,...patch}))
})
test('join nearest ends without removing linked or annotated geometry',()=>{
  const a={kind:'road',points:[[1,1],[2,1]],id:'road1'}
  const b={kind:'road',points:[[4,1],[2,1]],id:'road2'}
  const c={...blank(),shapes:[a,b]}
  assert.deepEqual(connectPaths(c,c.shapes)[0].points,[[1,1],[2,1],[4,1]])
  assert.throws(()=>connectPaths(c,[a,{...b,note:'secret'}]))
  assert.throws(()=>connectPaths({...c,shapes:[a,b,{...b,id:'3',site:b.id}]},[a,b]))
  assert.deepEqual(b.points,[[4,1],[2,1]])
})
