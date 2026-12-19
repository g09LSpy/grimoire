import test from 'node:test'
import assert from 'node:assert/strict'
import {blank,migrateChart} from '../src/features/maps/model.ts'
import {realms,town,townStyles,cultures,fantasyName,nameTypes} from '../src/features/maps/realms.ts'

const area=points=>Math.abs(points.reduce((sum,[x,y],i)=>{
  const [u,v]=points[(i+1)%points.length]
  return sum+(x*v-y*u)/2
},0))

test('countries tile the mainland with two provinces each and a spanning route network',()=>{
  const chart=blank(),count=9
  const shapes=realms(chart,'West',count,'Elven')
  assert.deepEqual(shapes,realms(chart,'West',count,'Elven'))
  const countries=shapes.filter(s=>s.regionTags?.startsWith('Country'))
  const provinces=shapes.filter(s=>s.regionTags?.startsWith('Province'))
  assert.equal(countries.length,count)
  assert.equal(provinces.length,2*count)
  for(const rows of [countries,provinces]){
    const total=rows.reduce((sum,s)=>sum+area(s.points),0)
    assert.ok(Math.abs(total-chart.cols*chart.rows*.91)<.00001)
    assert.ok(rows.every(s=>s.ruler&&s.population&&s.faction&&s.note.includes('Elven')))
  }
  assert.equal(shapes.filter(s=>s.regionTags==='Trade route').length,count-1)
  assert.equal(shapes.filter(s=>s.kind==='city').length,count)
  assert.ok(shapes.some(s=>s.kind==='ship'))
  migrateChart({...chart,shapes})
  const again=realms({...chart,shapes},'West',count,'Elven')
  migrateChart({...chart,shapes:[...shapes,...again]})
})

test('all six settlement layouts are deterministic, valid, editable and bounded',()=>{
  for(const style of townStyles){
    const c={...blank(),cols:17,rows:30},shapes=town(c,'Bay',style)
    assert.deepEqual(shapes,town(c,'Bay',style))
    migrateChart({...c,shapes})
    assert.ok(shapes.some(s=>s.kind==='roof'))
    assert.ok(shapes.some(s=>s.regionTags))
    assert.ok(shapes.every(s=>s.points.every(([x,y])=>x>=0&&y>=0&&x<=c.cols&&y<=c.rows)))
  }
})

test('culture and subject select distinct deterministic names',()=>{
  for(const type of nameTypes){
    const names=cultures.map(c=>fantasyName('Elm',c,type))
    assert.equal(new Set(names).size,cultures.length)
    assert.equal(names[0],fantasyName('Elm',cultures[0],type))
  }
})
