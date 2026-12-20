import test from 'node:test'
import assert from 'node:assert/strict'
import {angleSnap,frameFor,transformed} from '../src/features/maps/interactions.ts'
import {worldPoints} from '../src/features/maps/geometry.ts'
import {blank,migrateChart} from '../src/features/maps/model.ts'
import {generatePatch} from '../src/features/maps/workshop.ts'
import {refineTactical} from '../src/features/maps/tacticalScenes.ts'
import {floorScene} from '../src/features/maps/floors.ts'
import {render} from '../src/features/maps/render.ts'

test('angle lock keeps segment length while snapping the bearing to 15 degrees',()=>{
  const [x,y]=angleSnap([3,5],[6,7])
  assert.ok(Math.abs((x-3)**2+(y-5)**2-13)<1e-10)
  assert.ok(Math.abs(Math.atan2(y-5,x-3)-Math.PI/6)<1e-10)
})

for(const [type,kind,theme] of [['Tavern','Interior','Tavern'],['Castle','Stronghold','Fortress'],
  ['Dungeon','Stronghold','Crypt'],['Forest battle','Wilderness',''],['Dark ruin','Stronghold','Ruins']]){
  test(type+' starter keeps unrelated data and renders editable, serializable marks',()=>{
    const map={...blank(),cols:48,rows:30,shapes:[{id:'secret',kind:'pin',label:'Private',dm:true,points:[[3,5]]}]}
    const options={buildingType:theme,dungeonTheme:theme,stories:type==='Castle'?'3':'1'}
    const patch=generatePatch(map,kind,'test',key=>options[key])
    const out=refineTactical({...map,...patch},type)
    const chart=migrateChart(JSON.parse(JSON.stringify(out)))
    assert.ok(chart.shapes.some(s=>s.id==='secret'))
    assert.ok(chart.shapes.length>70)
    const ids=new Set(chart.shapes.map(s=>s.id))
    for(const s of chart.shapes)if(s.site)assert.ok(ids.has(s.site))
    for(const floor of chart.floors??[0]){
      const active=floorScene({...chart,floor},false)
      assert.doesNotMatch(render(active,false),/Private/)
      if(type==='Castle'){
        assert.ok(active.shapes.some(s=>s.kind==='stairs'))
        assert.ok(active.shapes.some(s=>s.kind==='room'))
      }
    }
    if(type==='Castle')assert.deepEqual(chart.floors,[0,1,2])
  })
}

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
