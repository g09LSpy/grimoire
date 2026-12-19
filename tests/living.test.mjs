import test from 'node:test'
import assert from 'node:assert/strict'
import {settlement,interior} from '../src/data/settlement.ts'
import {makeIndex,simplify,smoothPath,worldPoints} from '../src/features/maps/geometry.ts'
import {blank,chartOf} from '../src/features/maps/model.ts'
import {render} from '../src/features/maps/render.ts'

test('seeded settlements have editable, distinct plans that survive journal validation',()=>{
  for(const [style,landmark] of [['City','rampart'],['Harbour','ship'],['Village','bridge']]){
    const shapes=settlement('Hearth',style)
    assert.deepEqual(shapes,settlement('Hearth',style))
    assert.notDeepEqual(shapes.map(s=>s.points),settlement('Rill',style).map(s=>s.points))
    assert.ok(shapes.length>=300)
    assert.ok(shapes.some(s=>s.kind===landmark))
    assert.ok(shapes.some(s=>s.kind==='roof'))
    const chart={...blank('City'),shapes}
    assert.deepEqual(chartOf({fields:{chart:structuredClone(chart)}},[]),chart)
    const svg=render(chart,false)
    assert.match(svg,/href="#glyph-roof"/)
    assert.doesNotMatch(svg,/NaN|Infinity|data-id=/)
  }
})

test('zoom swaps one marker for a town, then reveals a furnished interior',()=>{
  const marker={id:'town',kind:'city',points:[[0,0]],until:8}
  const town=settlement('Fens','City').map(s=>({...s,reveal:8,site:marker.id}))
  const rooms=interior('Inn').map(s=>({...s,reveal:256,detail:1/32,site:'inn',
    points:s.points.map(([x,y])=>[x/32,y/32])}))
  const index=makeIndex([marker,...town,...rooms])
  const all=[-30,-20,30,20]
  assert.deepEqual(index(all,1),[marker])
  assert.deepEqual(index(all,8),town)
  assert.deepEqual(index(all,256),[...town,...rooms])
  const detail=index([-.5,-.5,.5,.5],256)
  assert.ok(detail.length<town.length)
  const svg=render({...blank(),shapes:detail})
  assert.match(svg,/scale\(0\.03125\)/)
  for(const kind of ['bed','door','table','stairs'])
    assert.ok(svg.includes('href="#glyph-'+kind+'"'))
  assert.deepEqual(index([500,500,502,502],256),[])
})

test('viewport preserves painter order across batches and includes rotated geometry',()=>{
  const shapes=Array.from({length:5000},(_,i)=>({id:String(i),kind:'tree',points:[[i*10,100]]}))
  const room={id:'hall',kind:'room',points:[[0,0],[4,2]],size:2,angle:90}
  const end=worldPoints(room)[1]
  assert.ok(Math.abs(end[0]+4)<1e-8&&Math.abs(end[1]-8)<1e-8)
  const pond={id:'pond',kind:'sphere',points:[[0,0],[9,0]]}
  const index=makeIndex([room,...shapes,pond])
  assert.deepEqual(index([-4,7,-3,8],1),[room,pond])
  assert.deepEqual(index([300,99,670,101],1),shapes.slice(30,68))
})

test('road simplification keeps turnarounds and closed curves return to their start',()=>{
  assert.deepEqual(simplify([[0,0],[1,.001],[2,0],[1,0]],.01),[[0,0],[2,0],[1,0]])
  const loop=[[0,0],[1,2],[4,3]]
  const path=smoothPath(loop,true)
  assert.equal(path,smoothPath([...loop,loop[0]],true))
  assert.match(path,/^M0,0C.* 0,0Z$/)
})

test('public drawings exclude DM shapes, private metadata and hidden glyph definitions',()=>{
  const chart=blank()
  chart.shapes=[{id:'dm-id',kind:'label',points:[[1,1]],label:'Inn & <Hall>',note:'dm-note',
    site:'dm-site',link:'dm-link',pinId:'dm-pin'},
    ...['secret','trap','party','region','pin','fog','reveal','bed'].map(kind=>({
      kind,id:kind,label:'hidden-'+kind,dm:kind==='bed',points:[[0,0],[2,2]]}))]
  const before=structuredClone(chart)
  const output=render(chart,false)
  assert.match(output,/Inn &amp; &lt;Hall&gt;/)
  assert.doesNotMatch(output,/data-id=|dm-|hidden-|glyph-|id="veil"/)
  assert.match(render(chart,true),/hidden-bed/)
  assert.deepEqual(chart,before)
})

test('private sites mask descendants even if the landmark is out of view',()=>{
  const chart=blank()
  chart.shapes=[{id:'a',kind:'city',points:[[1,1]],dm:true,until:5},
    {id:'b',kind:'roof',points:[[1,1]],site:'a',label:'Private lodge'},
    {id:'c',kind:'room',points:[[1,1],[2,2]],site:'b',label:'Hidden hall'}]
  assert.doesNotMatch(render(chart,false),/Private lodge|Hidden hall|9c8565/)
})
