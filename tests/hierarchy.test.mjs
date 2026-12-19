import test from 'node:test'
import assert from 'node:assert/strict'
import {entry} from '../src/core/journal.ts'
import {blank,chartOf} from '../src/features/maps/model.ts'
import {duplicateTree,reparent} from '../src/features/maps/hierarchy.ts'
function setup(){
  const atlas=(name,parent)=>entry('Atlas',name,'',{chart:{...blank('World',parent),campaignId:'one'}})
  const world=atlas('World'),city=atlas('City',world.id),hall=atlas('Hall',city.id),other=atlas('Island')
  const notes=entry('Notes','Log')
  world.fields.chart.shapes=[{id:'gate',kind:'city',points:[[3,3]],link:city.id}]
  city.ownerId='owner'
  city.tags=['ash']
  city.notes=[{text:'secret',pinned:false,at:'now'}]
  city.fields.chart.sheets=[{id:'town',name:'Town'}]
  city.fields.chart.shapes=[
    {id:'a',kind:'house',layer:'town',points:[[1,1]],link:hall.id,pinId:notes.id,entityId:notes.id,dm:true},
    {id:'b',kind:'room',layer:'town',points:[[1,2],[4,4]],site:'a'},
    {id:'p',kind:'party',points:[[2,1]]},
    {id:'c',kind:'tree',points:[[4,3]],site:'p',link:other.id}
  ]
  city.fields.checkpoints=[{name:'dawn',chart:structuredClone(city.fields.chart)}]
  return {world,city,hall,other,notes,rows:[hall,other,notes,world,city]}
}
test('duplicate root-first with independent sheets, nested sites, private notes and checkpoints',()=>{
  const {rows,city}=setup(),original=structuredClone(rows)
  const copies=duplicateTree(rows,city.id,'two')
  assert.equal(copies.length,2)
  const [town,hall]=copies,chart=chartOf(town,copies)
  assert.notEqual(town.id,city.id)
  assert.equal(town.ownerId,'owner')
  assert.equal(town.revision,1)
  assert.equal(chart.parent,undefined)
  assert.equal(chartOf(hall,copies).parent,town.id)
  assert.ok(copies.every(c=>c.fields.chart.campaignId==='two'))
  assert.equal(chart.shapes.length,3)
  const [house,room,tree]=chart.shapes
  assert.notEqual(house.id,'a')
  assert.notEqual(house.layer,'town')
  assert.equal(room.site,house.id)
  assert.equal(room.layer,chart.sheets[0].id)
  assert.equal(house.link,hall.id)
  assert.ok(house.dm&&tree.dm&&!tree.site&&!tree.link&&!house.pinId&&!house.entityId)
  assert.deepEqual(town.fields.checkpoints[0].chart,chart)
  town.notes[0].text='edited'
  town.tags.push('new')
  assert.deepEqual(rows,original)
})
test('moving a subtree revises the old portal and child atomically without mutating unrelated records',()=>{
  const {rows,city,world,hall,other,notes}=setup()
  const updated=reparent(rows,city.id,other.id),find=target=>updated.find(r=>r.id===target.id)
  assert.equal(find(city).fields.chart.parent,other.id)
  assert.equal(find(world).fields.chart.shapes[0].link,undefined)
  assert.equal(find(world).history[0].fields.chart.shapes[0].link,city.id)
  assert.equal(find(city).revision,2)
  assert.equal(find(world).revision,2)
  for(const row of [notes,other,hall])assert.equal(find(row),row)
  assert.equal(reparent(updated,city.id,other.id),updated)
  assert.equal(reparent(updated,city.id,'').find(r=>r.id===city.id).fields.chart.parent,undefined)
})
test('stale subjects, unavailable targets, duplicate IDs and cycles fail closed',()=>{
  const {rows,city,world,hall,other}=setup()
  assert.throws(()=>duplicateTree(rows,'gone'))
  assert.throws(()=>reparent(rows,world.id,hall.id))
  assert.throws(()=>reparent(rows,city.id,city.id))
  assert.throws(()=>reparent(rows,city.id,'gone'))
  assert.throws(()=>reparent([...rows,city],city.id,''))
  other.fields.chart.campaignId='two'
  assert.throws(()=>reparent(rows,city.id,other.id))
  world.fields.chart.parent=hall.id
  assert.throws(()=>duplicateTree(rows,world.id))
})
