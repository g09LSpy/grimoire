import test from 'node:test'
import assert from 'node:assert/strict'
import {arrange,grove} from '../src/features/maps/arrange.ts'
const mark=(id,x,y)=>({id,kind:'tree',points:[[x,y]]})
test('alignment and distribution preserve painter order and the original marks',()=>{
  const items=[mark('a',1,5),mark('b',9,3),mark('c',2,1)]
  assert.deepEqual(arrange(items,'Align left',1,1).map(s=>s.points[0][0]),[1,1,1])
  assert.deepEqual(arrange(items,'Distribute X',1,1).map(s=>s.points[0][0]),[1,9,5])
  assert.deepEqual(arrange(items,'Centre Y',1,1).map(s=>s.points[0][1]),[3,3,3])
  assert.equal(items[2].points[0][0],2)
})
test('arrays remap identities, keep private children private, and follow path length',()=>{
  const s={...mark('a',2,0),site:'secret',note:'secret',pinId:'pin',link:'map'}
  const arr=arrange([s],'Array',2,3)
  assert.equal(new Set(arr.map(x=>x.id)).size,4)
  assert.equal(arr[3].points[0][0],8)
  assert.ok(arr.slice(1).every(x=>x.dm&&!x.note&&!x.pinId&&!x.link&&!x.site))
  const circle=arrange([s],'Radial',2,3)
  assert.ok(circle.every(x=>Math.abs(Math.hypot(...x.points[0])-2)<.00001))
  const guide={id:'road',kind:'road',points:[[0,0],[4,0],[4,4]]}
  const path=arrange([guide,s],'Path array',1,4)
  assert.deepEqual(path.slice(2).map(x=>x.points[0]),[[2,0],[4,0],[4,2],[4,4]])
})
test('seeded forest brush respects climate, separation and depth sorting',()=>{
  const c={cols:40,rows:24,shapes:[{id:'a',kind:'biome',texture:'Snow',points:[[0,0],[40,0],[40,24],[0,24]]}]}
  const run=()=>grove(c,[[6,12],[32,12]],'Forests',6,1,1,'oak')
  const batch=run()
  assert.ok(batch.length>=120)
  const data=rows=>rows.map(({id,...s})=>s)
  assert.deepEqual(data(batch),data(run()))
  for(const [i,s] of batch.entries()){
    assert.match(s.asset,/^(fir|cedar)-/)
    if(i)assert.ok(batch[i-1].points[0][1]<=s.points[0][1])
    for(const t of batch.slice(0,i)){
      const [[x,y]]=s.points,[[u,v]]=t.points
      assert.ok(Math.hypot(x-u,y-v)>=Math.max(1,.52*(s.size+t.size)))
    }
  }
  c.shapes[0].texture='Water'
  assert.equal(run().length,0)
})
