import assert from 'node:assert/strict'
import test from 'node:test'
import {styleNames,styleArt,styleScene,weatherNames} from '../src/features/maps/styles.ts'
import {render} from '../src/features/maps/render.ts'
import {blank} from '../src/features/maps/model.ts'

test('all editions have distinct pigments and preserve explicit user ink',()=>{
  const c=blank()
  assert.equal(styleScene(c),c)
  c.shapes.push({kind:'land',points:[[1,1],[1,3],[3,2]],id:'a'},{kind:'label',id:'b',label:'Name',points:[[2,2]],color:'#101010'})
  const before=JSON.stringify(c)
  const variants=Object.keys(styleNames).slice(1).map(styleId=>{
    const styled={...c,styleId}
    const markup=render(styled,false)
    assert.match(markup,/paper-grain/)
    assert.match(markup,/#101010/)
    assert.equal(markup,render(styled,false))
    return styleScene(styled).shapes[0].color
  })
  assert.equal(variants.length,18)
  assert.equal(new Set(variants).size,variants.length)
  assert.equal(JSON.stringify(c),before)
})
test('local swatches, static weather and invalid override handling',()=>{
  const c={...blank(),styleId:'blueprint',swatches:{paper:'#a3b2c1',ink:'malformed'}}
  assert.match(render(c),/#a3b2c1/)
  assert.doesNotMatch(render(c),/malformed/)
  const skies=weatherNames.map(weather=>render({...c,weather}))
  assert.equal(new Set(skies).size,weatherNames.length)
  assert.equal(styleArt({...blank(),weather:'unknown'},'<svg/>'),'<svg/>')
})
