import test from 'node:test'
import assert from 'node:assert/strict'
import {floorScene,stairsPair,smartJoin} from '../src/features/maps/floors.ts'

test('adjacent levels are translucent only in preview and legacy marks live on zero',()=>{
  const chart={floors:[-1,0,1,3],ghost:.4,hideRoofs:true,shapes:[
    {kind:'room',id:'legacy'},{kind:'roof',id:'roof'},{kind:'table',id:'above',floor:1,opacity:.5},
    {kind:'bed',id:'below',floor:-1},{kind:'door',id:'higher',floor:3},{kind:'erase',id:'mask',floor:-1}
  ]}
  const before=structuredClone(chart)
  assert.deepEqual(floorScene(chart,true).shapes.map(s=>[s.id,s.opacity]),[['above',.2],['below',.4],['legacy',undefined]])
  assert.deepEqual(floorScene(chart,false).shapes.map(s=>s.id),['legacy'])
  assert.deepEqual(floorScene({...chart,floor:1},false).shapes.map(s=>s.id),['above'])
  assert.deepEqual(chart,before)
})

test('stairs point to the reciprocal landing at the same independent coordinates',()=>{
  const [a,b]=stairsPair([7,3],-2,1,.25)
  assert.notEqual(a.id,b.id)
  assert.deepEqual(a.points,b.points)
  assert.equal(a.destinationFloor,b.floor)
  assert.equal(b.destinationFloor,a.floor)
  assert.equal(a.site,undefined)
  assert.equal(b.detail,.25)
  a.points[0][0]=42
  assert.equal(b.points[0][0],7)
  assert.throws(()=>stairsPair([0,0],1,1,1))
})

test('join transformed room sides and diagonal walls, ignoring other floors and hidden layers',()=>{
  const chart={sheets:[{id:'secret',hidden:true}],shapes:[
    {kind:'room',points:[[2,1],[5,4]],angle:90,size:2},
    {kind:'wall',points:[[0,0],[4,4]],floor:1},
    {kind:'wall',points:[[0,0],[4,4]],layer:'secret'},
    {kind:'wall',points:[[5,5],[9,9]]}
  ]}
  function near(p,q){assert.ok(Math.hypot(p[0]-q[0],p[1]-q[1])<1e-8)}
  near(smartJoin([2.1,2.1],chart,.15),[2,2.1])
  near(smartJoin([6,6.2],chart,.2),[6.1,6.1])
  near(smartJoin([3,3],chart,.2),[3,3])
  near(smartJoin([9.08,9.05],chart,.2),[9,9])
  near(smartJoin([3,3.05],{...chart,floor:1},.2),[3.025,3.025])
})
