import {test} from 'node:test'
import assert from 'node:assert/strict'
import {blank,migrateChart} from '../src/features/maps/model.ts'
import {emptyPlan,feetPerCell,grid,isPlan,lookOf,mapTold,publicPlan} from '../src/features/maps/city/plan.ts'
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
