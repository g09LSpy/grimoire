import test from 'node:test'
import assert from 'node:assert/strict'
import {frameFor,transformed} from '../src/features/maps/interactions.ts'
import {worldPoints} from '../src/features/maps/geometry.ts'
import {blank,migrateChart} from '../src/features/maps/model.ts'

test('selection transform rotates around a shared pivot and keeps local path knots editable',()=>{
  const shapes=[
    {kind:'road',id:'a',points:[[1,2],[5,4],[4,2]],angle:32,size:1.75,group:'test'},
    {kind:'motif',asset:'fir-01',id:'b',points:[[9,8]],angle:-30,group:'test'}
  ]
  const f=frameFor(shapes),next=shapes.map(s=>transformed(s,f,90,2))
  assert.doesNotThrow(()=>migrateChart({...blank(),shapes:next}))
  for(const [i,s] of shapes.entries()){
    const points=worldPoints(next[i])
    worldPoints(s).forEach(([x,y],j)=>{
      assert.ok(Math.abs(points[j][0]-(f.cx-2*(y-f.cy)))<1e-8)
      assert.ok(Math.abs(points[j][1]-(f.cy+2*(x-f.cx)))<1e-8)
    })
  }
  assert.equal(next[0].group,'test')
  assert.deepEqual(shapes[0].points[0],[1,2])
})

test('handle scaling respects saved chart limits as a group',()=>{
  const shapes=[.02,25].map((size,i)=>({kind:'city',id:'city'+i,points:[[3+i,4]],size}))
  const f=frameFor(shapes)
  assert.deepEqual(shapes.map(s=>transformed(s,f,0,1e9).size),[.08,100])
  assert.deepEqual(shapes.map(s=>transformed(s,f,0,0).size),[.01,12.5])
})
