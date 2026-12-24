import test from 'node:test'
import assert from 'node:assert/strict'
import {blank,deserializeChart,migrateChart,serializeChart} from '../src/features/maps/model.ts'
import {bounds} from '../src/features/maps/geometry.ts'
import {render} from '../src/features/maps/render.ts'
import {hasShore,strokeOutline} from '../src/features/maps/shore.ts'
import {tipFor} from '../src/features/maps/tips.ts'
import {tableView} from '../src/features/maps/table.ts'
import {childFromSelection} from '../src/features/maps/detail.ts'

let n=0
const land=(points,extra={})=>({id:'coast-'+n,seed:n++,kind:'coast',tip:'shore',points,weight:3,roughness:.6,color:'#7d7a34',texture:'Plain',...extra})
const cut=(points,extra={})=>land(points,{kind:'cutout',weight:1.5,...extra})
const chart=(shapes,extra={})=>({...blank(),shapes,...extra})
const coast=(c,...rest)=>/<clipPath id="coast-\d+"><path d="([^"]+)"/.exec(render(c,true,undefined,1,false,...rest))?.[1]??''
const rings=d=>d.split('M').slice(1).map(r=>[...r.matchAll(/Q(-?[\d.]+) (-?[\d.]+)/g)].map(m=>[+m[1],+m[2]]))
const span=ring=>[0,1].map(k=>Math.max(...ring.map(p=>p[k]))-Math.min(...ring.map(p=>p[k])))

test('strokes that touch are one land with one coastline, and strokes apart are two',()=>{
  const a=land([[6,8],[14,8]]),b=land([[14,8],[14,15]]),c=land([[30,18],[33,18]])
  assert.equal(rings(coast(chart([a,b]))).length,1)
  assert.equal(rings(coast(chart([a,b,c]))).length,2)
  // Also when one was drawn enlarged and falls in another depth of the map.
  assert.equal(rings(coast(chart([a,land([[14,8],[14,15]],{detail:1/16,weight:30,reveal:1})]))).length,1)
})
test('removing land works in the order of drawing',()=>{
  const a=land([[6,10],[20,10]],{weight:6}),hole=cut([[13,10]]),split=cut([[13,4],[13,16]],{weight:2})
  assert.equal(rings(coast(chart([a,hole]))).length,2,'a lake has its own shore')
  assert.equal(rings(coast(chart([a,split]))).length,2,'a cut right through leaves two lands')
  assert.equal(rings(coast(chart([a,split,land([[10,10],[16,10]])]))).length,1,'new land closes the cut')
  assert.equal(coast(chart([a,cut([[6,10],[20,10]],{weight:20})])),'')
})
test('the roughness makes the coast wander, and zero leaves an even edge',()=>{
  const at=roughness=>rings('M'+strokeOutline(land([[10,10]],{seed:7,roughness})).slice(1))[0].map(([x,y])=>Math.hypot(x-10,y-10))
  const width=r=>Math.max(...r)-Math.min(...r)
  assert.ok(width(at(0))<.05)
  assert.ok(width(at(1))>width(at(.4))&&width(at(.4))>.1)
})
test('a coast is the same each time, moves along with its stroke and stays inside its box',()=>{
  const s=land([[8,8],[12,9]],{roughness:1}),d=coast(chart([s]))
  assert.equal(coast(chart([s])),d)
  const moved=rings(coast(chart([{...s,points:s.points.map(([x,y])=>[x+5,y+4])}])))[0],[l,t,r,b]=bounds(s)
  for(const k of [0,1])assert.ok(Math.abs(span(moved)[k]-span(rings(d)[0])[k])<.06)
  for(const [x,y] of rings(d)[0])assert.ok(x>=l&&x<=r&&y>=t&&y<=b)
})
test('a tile at any zoom traces the same coast in finer steps',()=>{
  const c=chart([land([[8,8],[14,9]],{roughness:1})]),whole=rings(coast(c)).flat(),edge=whole.find(([x])=>x>14)
  for(const size of [2,.1,.004]){
    const box=[edge[0]-size,edge[1]-size,edge[0]+size,edge[1]+size],step=size/80,near=rings(coast(c,{box,step})).flat()
    const inside=near.filter(([x,y])=>x>box[0]&&x<box[2]&&y>box[1]&&y<box[3])
    if(size>.05)assert.ok(inside.length>20,'the coast crosses a tile of '+size)
    for(const [x,y] of size>1?inside:[])assert.ok(whole.some(([u,v])=>Math.hypot(x-u,y-v)<.12))
  }
  const svg=render(c,true,undefined,1,false,{box:[14,8,14.01,8.01],step:.0001})
  assert.ok(svg.length<2e6);assert.doesNotMatch(svg,/NaN|undefined|Infinity/)
})
test('a tile gives the same field after an added stroke as a fresh drawing',()=>{
  const view={box:[5,5,20,15],step:.1},a=land([[8,8],[14,9]]),b=land([[14,9],[15,12]]),c=cut([[11,8]])
  coast(chart([a]),view);coast(chart([a,b]),view)
  const grown=coast(chart([a,b,c]),view)
  assert.equal(coast(chart([{...a},{...b},{...c}]),view),grown)
})
test('the switch paints the land of a map from elsewhere and changes nothing that is saved',()=>{
  const polygon={id:'old',kind:'land',points:[[5,5],[20,6],[18,16],[6,15]],smooth:true,texture:'Parchment',color:'#e4cd95'}
  const line={id:'line',kind:'coast',points:[[19,10],[28,10]],weight:3,color:'#e5ce96'}
  const off=chart([polygon,line]),on={...off,coastline:true}
  assert.ok(!hasShore(off)&&hasShore(on))
  assert.equal(coast(off),'')
  assert.equal(rings(coast(on)).length,1,'land of both kinds shares one coastline')
  assert.equal(render({...on,coastline:false}),render(off))
  const back=deserializeChart(serializeChart(on))
  assert.equal(back.coastline,true)
  assert.deepEqual(back.shapes,off.shapes)
  assert.equal(childFromSelection(on,[polygon],'Continent','p').coastline,true)
  assert.throws(()=>migrateChart({...off,coastline:'yes'}))
  assert.throws(()=>migrateChart(chart([land([[1,1]],{roughness:2})])))
})
test('hidden layers, private land and other floors stay out of the coast',()=>{
  const a=land([[6,8],[12,8]]),far={points:[[30,15]]}
  const hidden=chart([a,land(far.points,{layer:'h'})],{sheets:[{id:'h',name:'Hidden',hidden:true}]})
  assert.equal(rings(coast(hidden)).length,1)
  assert.equal(rings(coast(chart([a,land(far.points,{floor:1})]))).length,1)
  const svg=render(chart([a,land(far.points,{dm:true})]),false)
  assert.equal(rings(/<clipPath id="coast-\d+"><path d="([^"]+)"/.exec(svg)[1]).length,1)
})
test('the coast brush is for land only, and land in another ground keeps it',()=>{
  assert.deepEqual(['coast','cutout','paint','erase'].map(k=>tipFor('shore',k)),['shore','shore',undefined,undefined])
  const svg=render(chart([land([[6,8],[12,8]]),land([[12,8],[18,8]],{color:'#dcc186'})]))
  assert.match(svg,/stroke="#dcc186"/)
  assert.equal(rings(/<clipPath id="coast-\d+"><path d="([^"]+)"/.exec(svg)[1]).length,1)
})
test('a copy, the table view and a child map show the coast of the original',()=>{
  const s=land([[8,8],[30,9]],{roughness:1}),c=chart([s])
  assert.equal(coast(chart([{...s,id:'copy'}])),coast(c))
  assert.equal(coast(tableView(c)),coast(c))
  assert.ok(tableView({...c,coastline:true}).coastline)
  // The child shows the right-hand half at twice the size.
  const child=childFromSelection(c,[{id:'r',kind:'region',points:[[20,2],[40,2],[40,14],[20,14]]}],'Continent','p')
  assert.equal(child.cols,40)
  const small=rings(coast(c)).flat(),large=rings(coast(child)).flat().filter(([x])=>x>1)
  assert.ok(large.length>50)
  for(const [x,y] of large)assert.ok(small.some(([u,v])=>Math.hypot(20+x/2-u,2+y/2-v)<.2),x+' '+y)
  // A very small part of a long coast makes a map too.
  const tiny=childFromSelection({...c,cols:128},[{id:'r',kind:'region',points:[[20,8.54],[20.011,8.54],[20.011,8.551],[20,8.551]]}],'Continent','p')
  assert.ok(tiny.shapes.length===1)
})
test('land in many pieces draws in reasonable time, and invisible land not at all',()=>{
  const isle=(i,extra)=>({id:'i'+i,kind:'land',points:Array.from({length:20},(_,k)=>[3+i%30*4+Math.cos(k*.314),3+Math.floor(i/30)*7+Math.sin(k*.314)]),...extra})
  const c=chart(Array.from({length:500},(_,i)=>isle(i)),{cols:128,rows:128,coastline:true}),before=performance.now()
  assert.ok(rings(coast(c,{box:[0,0,60,60],step:.3})).length>=15*9)
  assert.ok(performance.now()-before<4000)
  assert.equal(coast(chart([isle(1,{opacity:0})],{coastline:true})),'')
})
test('single strokes leave no specks beside them',()=>{
  let whole=0
  for(let seed=0;seed<100;seed++)whole+=strokeOutline(land([[10,10],[14,11],[18,14]],{seed:seed*77,weight:[1,3,8][seed%3]})).split('M').length===2?1:0
  assert.ok(whole>=97,whole+' of 100')
})
