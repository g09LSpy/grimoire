import test from 'node:test'
import assert from 'node:assert/strict'
import {entry} from '../src/core/journal.ts'
import {blank,chartOf} from '../src/features/maps/model.ts'
import {openAtlas} from '../src/features/maps/editor/atlas.ts'
import {mapTree} from '../src/features/maps/editor/mapPanels.ts'
import {below,duplicateTree,reparent,unlinked} from '../src/features/maps/hierarchy.ts'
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
test('deleting a map takes everything below it, and nothing points at it afterwards',()=>{
  const {rows,world,city,hall,other,notes}=setup()
  assert.deepEqual([...below(rows,city.id)].sort(),[city.id,hall.id].sort())
  assert.deepEqual([...below(rows,hall.id)],[hall.id])
  const campaign=entry('Campaign','One','',{partyMap:hall.id,Location:'Hall',Calendar:'kept'}),gone=below(rows,city.id)
  other.fields.chart.shapes=[{id:'x',kind:'pin',points:[[1,1]],link:hall.id,note:'kept'},{id:'y',kind:'pin',points:[[1,1]],link:world.id}]
  const changed=unlinked([...rows,campaign],gone),find=row=>changed.find(r=>r.id===row.id)
  assert.deepEqual(changed.map(r=>r.id).sort(),[world.id,other.id,campaign.id].sort(),'nothing else is written')
  assert.equal(find(world).fields.chart.shapes[0].link,undefined)
  assert.deepEqual(find(other).fields.chart.shapes.map(s=>[s.link,s.note]),[[undefined,'kept'],[world.id,undefined]])
  assert.deepEqual([find(campaign).fields.partyMap,find(campaign).fields.Location,find(campaign).fields.Calendar],['','','kept'])
  assert.equal(find(world).history.length,1,'the version before is kept')
  assert(!changed.includes(notes))
  campaign.fields.Location='On the road'
  world.fields.chart.shapes.push(null)
  const again=unlinked([...rows,campaign],gone)
  assert.equal(again.find(r=>r.id===campaign.id).fields.Location,'On the road','what the DM wrote stays')
  assert.equal(again.find(r=>r.id===world.id).fields.chart.shapes[0].link,undefined)
  world.fields.chart.shapes.pop()
  // A loop or an unreadable map must not stand in the way of deleting it.
  world.fields.chart.parent=hall.id
  assert.equal(below(rows,world.id).size,3)
  hall.fields.chart={parent:city.id}
  assert.equal(below(rows,city.id).size,3)
})
test('the map tree lists every map and dates a set by its latest change',()=>{
  const {rows,world,city,hall,other}=setup(),shown=html=>[...html.matchAll(/data-chart="([^"]+)"/g)].map(m=>m[1])
  const copy=duplicateTree(rows,world.id).map((r,i)=>({...r,title:[world,city,hall][i].title}))
  for(const r of [...rows,...copy])r.updatedAt='2026-01-01T10:00:00.000Z'
  hall.updatedAt='2026-03-01T10:00:00.000Z';copy[0].updatedAt='2026-02-01T10:00:00.000Z'
  const all=[...rows,...copy],html=mapTree(openAtlas(all,other.id)),list=shown(html)
  assert.deepEqual(list.slice(-6),[world,city,hall,...copy].map(r=>r.id),'the set with the latest change deep inside comes first')
  assert.match(html,/3 maps · changed [^<]*2026/)
  assert(!html.includes('class="map-set" open'),'only the set with the open map is unfolded')
  assert(mapTree(openAtlas(all,city.id)).includes('class="map-set" open'))
  // Two old maps, each the parent of the other, have no top. They still need a way to be opened and deleted.
  const a=entry('Atlas','A','',{parent:'B',lines:[]}),b=entry('Atlas','B','',{parent:'A',lines:[]})
  assert.deepEqual(shown(mapTree(openAtlas([...all,a,b],other.id))).sort(),[...all.filter(r=>r.kind==='Atlas'),a,b].map(r=>r.id).sort())
})
