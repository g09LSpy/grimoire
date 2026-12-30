// The painted look in a plan: what a file may bring, what players get, and that what one sees is what one clicks.
import test from 'node:test'
import assert from 'node:assert/strict'
import {pack,unpack} from '../src/features/maps/bundle.ts'
import {blank} from '../src/features/maps/model.ts'
import {cleared} from '../src/features/maps/city/tools.ts'
import {emptyPlan,isPlan,publicPlan} from '../src/features/maps/city/plan.ts'
import {isPainted,packHeights,readHeights} from '../src/features/maps/city/painting.ts'
import {found} from '../src/features/maps/city/found.ts'
import {FACE_WORDS,LEAN,Mesh} from '../src/features/maps/city/painted/mesh.ts'
import {buildTown} from '../src/features/maps/city/painted/shapes.ts'
import {lift,relief,townOf} from '../src/features/maps/city/painted/survey.ts'
import {alike,sights} from '../src/features/maps/city/painted/view.ts'
import {landmarks} from '../src/features/maps/city/painted/town.ts'

// 10 by 10 cells of 20 feet, so 60 units to a cell. North of the line y=300 the land lies 100 units higher.
const cols=161,rows=161,heights=Float32Array.from({length:cols*rows},(_,k)=>Math.floor(k/cols)*5-100<300?100:0)
const land={x:-100/60,y:-100/60,step:5/60,cols,rows,z:packHeights(heights)}
const house=(id,x,y,more={})=>({id,b:[[x,y,.8,1,0,24,0]],...more})
const plan=(more={})=>({...emptyPlan(),painted:{light:'night'},...more})

test('a plan without the painted look keeps its bytes, and one with it comes back the same',async()=>{
  const chart=city=>({...blank('City'),cols:10,rows:10,unit:'ft',scale:20,city}),old={...emptyPlan(),houses:[house('a',2,2)]}
  assert.deepEqual(Object.keys((await unpack(await pack(chart(old)))).city),Object.keys(old))
  assert.equal(JSON.stringify((await unpack(await pack(chart(old)))).city),JSON.stringify(old))
  const full=plan({painted:{off:true,light:'parchment',land,things:[{kind:'lamp',x:1,y:1,z:3,turn:1}],slabs:[{kind:'flag',x:1,y:1,turn:0,w:20,d:20}]},
    houses:[house('a',2,2,{paint:{z:4,accent:[[.8,.2,.1]],bays:[{x:0,y:0,w:60,d:40,h:50,pitch:.8}],towers:[{x:9,y:0,r:9,h:90,cap:20}]}}),house('b',5,5,{paint:{landmark:'windmill'}})],
    cliffs:[{id:'c',k:'terrace',p:[[0,5],[9,5]],z:[1,2],w:.2,rock:.5}],areas:[{id:'f',k:'field',crop:'corn',p:[[0,0],[1,0],[1,1]]}]})
  assert.ok(isPlan(full));assert.equal(isPainted(full),false);assert.ok(isPainted(plan()))
  assert.deepEqual((await unpack(await pack(chart(full)))).city,full)
  const back=readHeights(land);assert.ok(back.every((v,i)=>v===heights[i]));assert.deepEqual([...readHeights({cols:2,rows:1,z:packHeights([-3.5,1e9])})],[-3.5,32767/32])
})

test('nothing in the painted look of a file is trusted',()=>{
  const bad=[{light:'dusk'},{light:'day',secret:'x'},{off:false},[],'night',{land:{...land,z:land.z.slice(4)}},{land:{...land,cols:8192,rows:8192}},{land:{...land,z:'<'+land.z.slice(1)}},{land:{...land,step:0}},{land:{...land,x:NaN}},
    {things:[{kind:'dragon',x:1,y:1}]},{things:[{kind:'cats',x:1,y:1,size:1e9}]},{things:[{kind:'lamp',x:1}]},{things:[{kind:'lamp',x:1,y:1,note:'psst'}]},{things:{length:1}},{slabs:[{kind:'flag',x:1,y:1,turn:0,w:1e9,d:1}]}]
  for(const painted of bad)assert.equal(isPlan(plan({painted})),false,JSON.stringify(painted).slice(0,80))
  for(const paint of [{landmark:'palace'},{note:'psst'},{bays:[{x:0,y:0}]},{towers:[{x:0,y:0,r:0,h:1,cap:1}]},{arches:[{x:0,y:0,w:1,d:1,h:1,n:1e6}]},{accent:[[1,2]]},{accent:[]},{seed:'1'},{z:Infinity},{cover:'gold'},null])
    assert.equal(isPlan(plan({houses:[house('a',1,1,{paint})]})),false,JSON.stringify(paint))
  const line={id:'c',k:'rock',p:[[0,0],[1,1]],w:.2}
  for(const more of [{z:[1]},{z:[1,'2']},{z:[1,1e9]},{rock:2}])assert.equal(isPlan(plan({cliffs:[{...line,...more}]})),false,JSON.stringify(more))
  assert.equal(isPlan(plan({areas:[{id:'f',k:'field',crop:'gold',p:[[0,0],[1,0],[1,1]]}]})),false)
})

test('a file that asks for too much is not painted',()=>{
  assert.throws(()=>townOf(plan({painted:{land:{...land,step:1e-4}}}),20,10,10),/too fine/)
  const m=new Mesh;m.faces.n=2**28;assert.throws(()=>m.faces.room(1),/too much detail/)
})

test('clearing a place takes its painted things along, and nothing else',()=>{
  const lamp=(x,y)=>({kind:'lamp',x,y}),flag=(x,y)=>({kind:'flag',x,y,turn:0,w:20,d:20}),p=plan({painted:{light:'night',things:[lamp(1,1),lamp(8,8)],slabs:[flag(1,1.2),flag(8,8)]}})
  assert.deepEqual(cleared(p,[[1,1]],.5).painted,{light:'night',things:[lamp(8,8)],slabs:[flag(8,8)]})
  assert.equal(cleared(p,[[4,4],[5,5]],.5).painted,p.painted);assert.ok(!('painted' in cleared(emptyPlan(),[[4,4],[5,5]],.5)))
})

test('players get the painted town without what only the DM may know',()=>{
  const open=publicPlan(plan({painted:{light:'night',land},houses:[house('inn',2,2,{name:'The Loud Goose',note:'psst',link:'cellar',paint:{candle:true}}),house('lair',5,5,{name:'Mole Tower',dm:true,paint:{landmark:'watchtower'}}),
    house('den',7,7,{name:'Quiet Den',dm:true})]})),text=JSON.stringify({...open,painted:{...open.painted,land:undefined}})
  assert.ok(isPlan(open));assert.equal(open.houses.length,2);assert.deepEqual(open.painted,{light:'night',land});assert.deepEqual(open.houses[0].paint,{candle:true})
  assert.match(text,/Loud Goose/);assert.doesNotMatch(text,/psst|cellar|Mole|Quiet|watchtower|lair|inn|den/)
})

test('a place in the picture is found on the ground, the nearest to the eye',()=>{
  const g=townOf(plan({painted:{land}}),20,10,10).ground,hill=relief(g),near=(a,b)=>assert.ok(a.every((v,i)=>Math.abs(v-b[i])<3),a+' is not '+b)
  near(lift(hill,200,450),[200,450,0])
  near(lift(hill,200,100),[200,100+100*LEAN,100])
  // On the face of the terrace: its line, at some height between.
  const [,y,z]=lift(hill,200,285);assert.ok(Math.abs(y-298)<6&&z>10&&z<60,y+' '+z)
})

test('a click on a roof or a wall finds the nearest house, not the ground or the house behind it',()=>{
  // Two houses in line: the front one covers the foot of the back one.
  const p=plan({houses:[house('back',5,6),house('front',5,6.9)]}),town=townOf(p,20,10,10),{mesh}=buildTown(town),see=sights(mesh,relief(town.ground)),at=id=>town.houses.find(h=>h.id===id)
  const f=at('front'),b=at('back')
  assert.equal(see(f.x,f.y),'front');assert.equal(see(f.x,f.y+20-LEAN*30),'front','its wall');assert.equal(see(f.x,f.y-LEAN*80),'front','its roof')
  assert.equal(see(b.x,b.y-LEAN*80),'back','the roof behind');assert.equal(see(b.x,f.y-LEAN*66),'front','where one hides the other')
  assert.equal(see(30,30),undefined)
  // A house at the foot of the terrace, on its high side, is hidden by nothing; one behind the rim on low ground is.
  const low=townOf(plan({painted:{land},houses:[house('up',5,(200-100*LEAN)/60)]}),20,10,10),up=low.houses[0]
  assert.ok(Math.abs(up.y-200)<2&&Math.abs(up.z-100)<2,'it stands on the high land')
  assert.equal(sights(buildTown(low).mesh,relief(low.ground))(up.x,up.y-LEAN*up.z-20),'up')
})

test('any drawn town can be painted: every kind of thing, and every landmark by its house',()=>{
  const p=plan({houses:[...landmarks.map((landmark,i)=>house('m'+i,1+i%5*2,1+(i/5|0)*2,{paint:{landmark}})),...[0,1,2,3,4,5,6,7].map(i=>({id:'r'+i,b:[[.5+i,9.3,.5,.6,i*40,i%2?10:30,i]]}))],
    roads:['main','street','lane','path','stairs','bridge'].map((k,i)=>({id:k,k,p:[[0,i+.5],[5,i+.7],[10,i+.5]],w:.3})),walls:[{id:'w',p:[[1,1],[9,1],[9,9],[1,9]],w:.5,h:30,tower:4,closed:true},{id:'thin',p:[[1,1],[5,5]],w:.05,h:6}],
    cliffs:[{id:'c',k:'rock',p:[[1,5],[9,5]],w:1}],areas:['water','snow','field','garden','marble','lava','grass'].map((k,i)=>({id:k,k,p:[[i,0],[i+1,0],[i+1,1]]})),
    trees:[0,1,2,3,4,5,6,7].flatMap(k=>[k+.5,8,.3,k]),props:Array.from({length:20},(_,k)=>[k/2,7,30,k]).flat()})
  assert.ok(isPlan(p))
  const town=townOf(p,20,10,10),{mesh}=buildTown(town),owners=new Set(mesh.parts.map(o=>o.of))
  for(const h of p.houses)assert.ok(owners.has(h.id),h.id+' can be clicked')
  assert.ok([mesh.faces.f.subarray(0,1),...town.houses.map(h=>[h.x,h.y,h.z]),...town.things.map(o=>[o.x,o.y])].every(l=>l.every(Number.isFinite)))
  // The low side of an edge is on the right hand.
  const {g,...r}=relief(town.ground);assert.ok(r.low<-60&&r.high<5)
  assert.deepEqual(townOf(p,20,10,10).houses,town.houses,'the same town every time')
  // Naming a house does not build the town again.
  assert.ok(alike(p,{...p,houses:p.houses.map(h=>({...h,name:'x'}))}));assert.ok(!alike(p,{...p,houses:p.houses.slice(1)}))
})
test('a whole town stays the same to the last stone when making it gets faster',()=>{
  const {ground:g,...town}=townOf({...found({seed:'oak',size:'village',river:true,wall:true},56,36,60),painted:{light:'day'},cliffs:[{id:'l',k:'rock',p:[[6,5],[14,7],[22,5]],w:.4}]},60,56,36)
  const {mesh:m}=buildTown({ground:g,...town}),sum=l=>l.reduce((a,v)=>a+v,0),f=m.faces.f;let place=0
  for(let i=0;i<m.faces.n;i+=FACE_WORDS)place+=f[i]+f[i+1]+f[i+2]
  assert.deepEqual([m.faces.n,m.balls.n,m.index.length],[2050398,2165436,145830])
  // Taken from the first version of the painter.
  for(const [now,then] of [[sum(g.z),-3673461],[sum(g.paving),54007],[sum(g.grass),1640367],[place,720305263]])assert.ok(Math.abs(now-then)<=1,now+' was '+then)
})
