import test from 'node:test'
import assert from 'node:assert/strict'
import {world} from '../src/features/maps/world.ts'
import {blank,migrateChart} from '../src/features/maps/model.ts'
const climate={land:43,sea:50,temperature:55,continents:3,roughness:62,rain:65}
const chart={...blank(),cols:60,rows:40}
test('climate generation is repeatable and rivers descend the heightfield',()=>{
  const result=world(chart,'Drift',climate)
  assert.deepEqual(world(chart,'Drift',climate,result.elevation),result)
  migrateChart({...chart,shapes:result.shapes})
  const kinds=new Set(result.shapes.map(s=>s.kind))
  for(const name of ['land','biome','river','volcano','tree','mountain','border'])assert.ok(kinds.has(name))
  for(const s of result.shapes.filter(s=>s.kind==='river')){
    let last=Infinity
    for(const [x,y] of s.points){
      const z=result.elevation[Math.floor(y)*chart.cols+Math.floor(x)]
      assert.ok(z<last);last=z
    }
  }
})
test('custom height map restores disjoint islands and sea level changes inundate them',()=>{
  const field=new Array(chart.cols*chart.rows).fill(0)
  field[88]=field[101]=.98
  assert.equal(world(chart,'S',climate,field).shapes.filter(s=>s.kind==='land').length,2)
  assert.equal(world(chart,'S',{...climate,sea:100},field).shapes.filter(s=>s.kind==='land').length,0)
  assert.throws(()=>world(chart,'S',climate,[NaN]))
})
