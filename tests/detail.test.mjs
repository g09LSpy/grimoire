import test from 'node:test'
import assert from 'node:assert/strict'
import {blank,serializeChart} from '../src/features/maps/model.ts'
import {childFromSelection,simplifyView} from '../src/features/maps/detail.ts'
import {render} from '../src/features/maps/render.ts'

const box={id:'b',kind:'room',points:[[10,5],[20,15]]}
const road={id:'r',kind:'road',points:[[0,7],[23,7],[23,8],[12,8]]}
test('child map clips land and split roads, preserves scale and avoids parent mutation',()=>{
  const scene=blank()
  scene.shapes=[box,road,{id:'land',kind:'land',points:[[0,0],[32,0],[32,20],[0,20]]}]
  const original=serializeChart(scene)
  const next=childFromSelection(scene,[box],'Province','world')
  assert.equal(next.parent,'world')
  assert.equal(next.cols*next.scale,scene.scale*10)
  assert.deepEqual(next.shapes.slice(0,2).map(s=>s.points),[[[0,8],[40,8]],[[40,12],[8,12]]])
  assert.equal(next.shapes[2].points.length,4)
  assert.equal(serializeChart(scene),original)
  assert.throws(()=>childFromSelection(scene,[],'Province','world'))
})
test('crop preserves inherited privacy and remaps layer IDs without dangling references',()=>{
  const scene=blank()
  scene.sheets=[{id:'one',name:'Highway'}]
  scene.shapes=[{...box,dm:true},{...road,site:'b',layer:'one',note:'secret',link:'map-id',color:'#123abc'}]
  const next=childFromSelection(scene,[box],'Province','world')
  assert.ok(next.shapes.every(s=>s.dm&&!s.site&&!s.link&&!s.note&&s.id!=='r'&&s.layer===next.sheets[0].id))
  assert.notEqual(next.sheets[0].id,'one')
  assert.doesNotMatch(render(next,false),/123abc/)
})
test('low zoom simplifies preview sprites and retains important labels',()=>{
  const stamp={kind:'motif',asset:'oak-01',label:'Old root',points:[[1,2]]}
  const [small,capital]=simplifyView([stamp,{...stamp,kind:'city'}],12)
  assert.equal(small.kind,'tree')
  assert.equal(small.label,undefined)
  assert.equal(capital.label,'Old root')
  assert.equal(simplifyView([stamp],24)[0],stamp)
  assert.equal(stamp.kind,'motif')
})
