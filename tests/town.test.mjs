import {test} from 'node:test'
import assert from 'node:assert/strict'
import {blank,deserializeChart,migrateChart,route,serializeChart} from '../src/features/maps/model.ts'
import {emptyPlan,feetPerCell,grid,isPlan,lookOf,mapTold,publicPlan} from '../src/features/maps/city/plan.ts'
import {corners,inside} from '../src/features/maps/city/plan.ts'
import {alongStreet,ground} from '../src/features/maps/city/build.ts'
import {found,habitOf} from '../src/features/maps/city/found.ts'
import {cleared,withStreet} from '../src/features/maps/city/tools.ts'
import {render} from '../src/features/maps/render.ts'
import {tableView} from '../src/features/maps/table.ts'
import {packSet,unpackMaps} from '../src/features/maps/bundle.ts'
import {duplicateTree,unlinked} from '../src/features/maps/hierarchy.ts'
import {keep} from '../src/features/maps/pictures.ts'

const pixel='data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg=='
const house=(id,x,more={})=>({id,b:[[x,4,.3,.4,20,25,0]],d:'plain',c:0,...more})
const town=(more={})=>({...emptyPlan(),houses:[house('inn',3,{name:'Green Inn',info:'Warm beds',note:'Smugglers below',big:true,link:'cellar'}),
  house('oren-hideout',6,{name:'Hideout',info:'Hidden door',dm:true,big:true})],
  names:[{id:'n',t:'Lower Ward',k:'district',p:[[5,5]]},{id:'n2',t:'Old Wrist',k:'small',p:[[5,6]],dm:true}],
  districts:[{id:'ward',name:'Secret plan',p:[[0,0],[9,0],[9,9]]}],...more})
const chart=(city=town(),more={})=>({...blank('City'),unit:'ft',scale:75,city,...more})

test('a drawn town is checked before it is opened',()=>{
  assert(isPlan(emptyPlan()));assert(isPlan(town()))
  migrateChart(chart())
  const bad=[{v:2},{base:'jam'},{houses:[house('a',1),house('a',2)]},{houses:[{id:'a',b:[]}]},{houses:[{id:'a',b:[[1,1,1,1,0,9,99]]}]},{houses:[{id:'a',b:[[1,1,-1,1,0,9,0]]}]},
    {houses:[{id:'a',b:[[1,NaN,1,1,0,9,0]]}]},{trees:[1,2,3]},{looks:{x:{roofs:['red'],cover:'tile'}}},{areas:[{id:'a',k:'grass',p:[[0,0],[1,1]]}]},{names:[{id:'n',t:5,k:'city',p:[[1,1]]}]},
    {stamps:[{id:'s',art:'../x',x:1,y:1,w:1}]},
    // Each of these would keep the painter busy for ever, or make it fail.
    {walls:[{id:'w',p:[[0,0],[9,9]],w:.1,h:20,tower:1e-9}]},{areas:[{id:'a',k:'garden',p:[[-999999,0],[999999,0],[0,999999]]}]},{houses:[{id:'a',b:[[1,1,999999,1,0,9,2]]}]},
    {looks:{}},{houses:[house('a',1,{c:-1})]},{houses:[house('a',1,{c:1.5})]},{trees:[1,1,.2,8]},{trees:[1,1,-1,0]},{roads:[{id:'r',k:'stairs',p:[[0,0],[1,1]],w:-1}]}]
  for(const patch of bad)assert.throws(()=>migrateChart(chart(town(patch))),JSON.stringify(patch))
})
test('players get the houses, and none of the secrets',()=>{
  for(const text of [JSON.stringify(tableView(chart())),JSON.stringify(publicPlan(town())),render(chart(),false)]){
    assert(text.includes('Green Inn')&&text.includes('Lower Ward'))
    for(const secret of ['Smugglers','Hideout','hideout','Hidden door','Old Wrist','Secret plan','cellar'])assert(!text.includes(secret),secret)
  }
  // The house itself stays: a hole in the street would give it away.
  assert.equal(publicPlan(town()).houses.length,2)
  assert.equal(tableView({...chart(),floor:1}).city,undefined)
})
test('a house looks the same to the players, and an odd look name does no harm',()=>{
  const city=town({looks:{plain:{roofs:['#111111','#222222','#333333','#444444'],cover:'tile'}},houses:[house('inn',3,{c:undefined}),house('b',5,{d:'constructor'})]})
  migrateChart(chart(city))
  assert.deepEqual(publicPlan(city).houses.map(h=>lookOf(city,h).color),city.houses.map(h=>lookOf(city,h).color))
  assert(render(chart(city)).includes('<path'))
})
test('a map that cannot be read does not stand in the way of others',()=>{
  const row=(id,c)=>({id,kind:'Atlas',title:id,body:'',fields:{chart:c},notes:[],tags:[],revision:1})
  for(const city of [{v:2},{houses:[null]},5])assert.equal(unlinked([row('odd',{...blank(),city})],new Set(['x'])).length,0)
})
test('a drawing of a town is safe markup',()=>{
  const svg=render(chart(town({names:[{id:'n',t:'<script>&"',k:'city',p:[[5,5]]}]})))
  assert(!svg.includes('<script>'));assert(svg.includes('&lt;script&gt;'))
})
test('links of houses survive a set, a copy and the end of a map',async()=>{
  const art=keep(pixel),city=town({stamps:[{id:'s',art,x:2,y:2,w:1,name:'Gate',link:'gone'}]})
  const blob=await packSet([{id:'top',title:'Town',chart:chart(city,{pictures:{[art]:pixel}})},{id:'cellar',title:'Cellar',chart:{...blank('Building interior'),parent:'top'}}])
  const [back]=await unpackMaps(blob)
  assert.equal(back.chart.city.houses[0].link,'cellar')
  assert.equal(back.chart.city.stamps[0].link,undefined)
  assert.equal(back.chart.pictures[art],pixel)
  assert(render(back.chart).includes('href="#town-'+art),'landmarks are in a picture of the map')
  const row=(id,c)=>({id,kind:'Atlas',title:id,body:'',fields:{chart:c},notes:[],tags:[],revision:1})
  const rows=[row('top',chart(town())),row('cellar',{...blank('Building interior'),parent:'top'})]
  const copy=duplicateTree(rows,'top')
  assert.equal(copy[0].fields.chart.city.houses[0].link,copy[1].id)
  const [changed]=unlinked(rows,new Set(['cellar']))
  assert.equal(changed.fields.chart.city.houses[0].link,undefined)
  assert.equal(changed.fields.chart.city.houses[0].name,'Green Inn')
  const same=town()
  assert.equal(mapTold(same,o=>o),same)
})
test('the finder gives what is near, in order, and distances are in feet',()=>{
  const items=Array.from({length:3000},(_,i)=>({i,x:i%60,y:Math.floor(i/60)})),near=grid(items,o=>[o.x,o.y,o.x+.5,o.y+.5],1.5)
  assert.deepEqual(near([10.2,10.2,11.2,11.2]).map(o=>o.i),items.filter(o=>o.x>=10&&o.x<=11&&o.y>=10&&o.y<=11).map(o=>o.i))
  assert.equal(near([-9,-9,99,99]).length,3000)
  assert.equal(Math.round(feetPerCell({unit:'mi',scale:.5})),2640)
})

test('a small model of a land is painted at the size of a town, and measured in real miles',async()=>{
  const land={unit:'mi',scale:2.27},small=town({model:33}),map=chart(small,land),miles=c=>route([[0,0],[10,0]],c,3,1).distance
  assert.equal(feetPerCell(map),33);assert.equal(feetPerCell(chart(town(),land)),2.27*5280)
  assert.equal(feetPerCell({...map,scale:5,unit:'km'}),33,'another scale does not change the picture')
  assert.equal(miles(map),22.7);assert.equal(miles(map),miles(chart(town(),land)))
  for(const model of [8,600])assert(isPlan(town({model})))
  for(const model of [0,-33,7.9,601,NaN,Infinity,'33',null,[33]]){
    assert(!isPlan(town({model})),String(model))
    assert.equal(feetPerCell(chart(town({model}),land)),2.27*5280)
  }
  const [back]=await unpackMaps(await packSet([{id:'top',title:'Land',chart:map}]))
  const [copy]=duplicateTree([{id:'top',kind:'Atlas',title:'Land',body:'',fields:{chart:map},notes:[],tags:[],revision:1}],'top')
  for(const c of [back.chart,copy.fields.chart,tableView(map),deserializeChart(serializeChart(map)),{...map,city:cleared(small,[[3,4]],1)}]){
    assert.equal(feetPerCell(c),33);assert.equal(miles(c),22.7)
  }
  const svg=render({...map,scaleBar:true}),picture=c=>render(c).replace(/<title>.*?<\/title>/g,'')
  assert(/>[\d.]+ mi</.test(svg),'the scale bar is in miles')
  assert.equal(picture(map),picture(chart(small,{unit:'ft',scale:33})),'the drawing is that of a town')
})

test('houses along a street stand clear of each other, of the street and of water, the same for the same seed',()=>{
  const road={id:'r',k:'street',p:[[2,10],[12,9],[24,12],[38,10]],w:.24},water={id:'w',k:'water',p:[[18,5],[21,5],[21,16],[18,16]]}
  const build=()=>{const plan={...emptyPlan(),areas:[water],roads:[road]};return alongStreet(road,habitOf('market'),ground(plan,75),75)}
  const made=build()
  assert.deepEqual(made,build())
  assert(made.length>60)
  for(const [i,h] of made.entries()){
    for(const b of h.b){const p=corners(b);assert(!p.some(q=>inside(q,water.p)),'not in the water')}
    // No middle of a house lies in another house.
    for(const o of made.slice(i+1))assert(!o.b.some(b=>h.b.some(a=>inside([b[0],b[1]],corners(a)))))
  }
})
test('a founded town is a plan like any other, at every size',()=>{
  for(const size of ['village','town','city'])for(const seed of ['1','frost']){
    const plan=found({seed,size,river:true,wall:true},60,44,75)
    assert(isPlan(plan),size)
    assert(plan.houses.length>(size==='city'?1500:size==='town'?500:60),size+' '+plan.houses.length)
    assert.deepEqual(plan,found({seed,size,river:true,wall:true},60,44,75))
  }
})
test('a map in miles does not get a town, and the answer comes at once',()=>{
  for(const feet of [5280*50,5280,.01,NaN])assert.throws(()=>found({seed:'1',size:'city',river:true,wall:true},40,24,feet),/feet to a cell/)
  for(const [cols,rows,feet] of [[128,128,300],[4,4,60],[40,24,500],[40,24,8]])assert(isPlan(found({seed:'2',size:'city',river:true,wall:true},cols,rows,feet)),cols+' '+feet)
})
test('building a street again keeps the houses with a name',()=>{
  const road={id:'r',k:'street',p:[[2,10],[30,10]],w:.24},first=withStreet({...emptyPlan(),roads:[road]},road,'market',75)
  const named={...first,houses:first.houses.map((h,i)=>i===5?{...h,name:'Old Tam',keep:true}:h)}
  const again=withStreet(named,road,'north',75,'other seed')
  assert(again.houses.some(h=>h.name==='Old Tam'))
  assert(again.houses.filter(h=>h.d==='north').length>20&&!again.houses.some(h=>h.d==='market'&&!h.keep))
  assert(isPlan(again))
  const less=cleared(again,[[10,10]],2)
  assert(less.houses.length<again.houses.length&&less.roads.length===1)
})
