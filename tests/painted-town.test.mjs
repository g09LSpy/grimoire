import {test} from 'node:test'
import assert from 'node:assert/strict'
import {BALL_WORDS,FACE_WORDS,LEAN,Mesh,materials} from '../src/features/maps/city/painted/mesh.ts'
import {buildTown} from '../src/features/maps/city/painted/shapes.ts'
import {fieldMap} from '../src/features/maps/city/painted/town.ts'
import {landmark,landmarks} from '../src/features/maps/city/painted/landmarks.ts'

const cols=61,rows=61,bay={x:0,y:0,w:100,d:60,h:60,pitch:.7}
// Flat land that drops 60 units south of y = 150.
const ground={x:0,y:0,step:5,cols,rows,z:Float32Array.from({length:cols*rows},(_,i)=>Math.floor(i/cols)*5<150?60:0),paving:new Float32Array(cols*rows),grass:new Float32Array(cols*rows)}
const house=(id,x,y,more={})=>({id,x,y,z:60,turn:.2,seed:5,cover:'slate',wall:'stone',moss:.3,lit:1,bays:[{...bay,door:0,chimneys:1,dormers:1}],...more})
const town=(more={})=>({ground,houses:[],walls:[],stairs:[],treads:[],slabs:[],things:[],lights:[],...more})

test('a painted house becomes faces that turn to the reader',()=>{
  const {mesh:m,smoke,lights}=buildTown(town({houses:[house('a',100,80)]})),f=m.faces.f,count=m.faces.n/FACE_WORDS
  assert(m.index.length>300&&m.index.every(i=>i<count));assert(m.faces.f.subarray(0,m.faces.n).every((v,i)=>i%FACE_WORDS>14||Number.isFinite(v)))
  for(let i=0;i<count;i++){const n=[3,4,5].map(k=>f[i*FACE_WORDS+k]);assert(Math.abs(Math.hypot(...n)-1)<1e-4);assert(n[1]*LEAN+n[2]>=0)}
  // Eaves, half the depth times the pitch, a chimney of at most 13 and its cap.
  assert(m.top>60+60+21&&m.top<60+60+21+22);assert.equal(smoke.length,1);assert(lights.length>0)
  const [part]=m.parts;assert(part.box[0]<60&&part.box[2]>140);assert.deepEqual(part.faces,[0,m.index.length])
})
test('the same town gives the same faces, and a new neighbour does not change a house',()=>{
  // All but the object number, which counts through the town.
  const shape=t=>{const m=buildTown(t).mesh,part=m.parts.reduce((a,b)=>a.box[0]<b.box[0]?a:b),end=[...m.index.slice(...part.faces)];return end.map(i=>[...m.faces.u.subarray(i*FACE_WORDS,(i+1)*FACE_WORDS)].filter((_,k)=>k!==18))}
  const one=town({houses:[house('a',100,80)]});assert.deepEqual(shape(one),shape(one))
  assert.deepEqual(shape(one),shape(town({houses:[house('b',240,90,{seed:9}),house('a',100,80)]})))
})
test('a terrace wall stands on the edge of the ground, except where a stair passes',()=>{
  const line=[[10,150],[290,150]],heights=m=>Array.from({length:m.faces.n/FACE_WORDS},(_,i)=>[...m.faces.f.subarray(i*FACE_WORDS,i*FACE_WORDS+3)])
  const all=heights(buildTown(town({walls:[{line}]})).mesh);assert(all.some(p=>p[2]>62)&&all.some(p=>p[2]<0));assert(all.some(p=>Math.abs(p[0]-150)<10))
  const stair={from:[150,120,60],to:[150,200,0],w:20,steps:[10,70]},open=buildTown(town({walls:[{line}],stairs:[stair]})).mesh,wall=open.parts.length
  assert.equal(wall,2);assert(buildTown(town({walls:[{line:[[10,60],[290,60]]}]})).mesh.parts.length===0,'no wall on level ground')
})
test('every thing in the street can be drawn',()=>{
  for(const kind of ['barrel','sack','basket','crate','pot','planter','bench','table','logs','cart','stall','coop','sign','washing','bunting','lamp','well','tree','bush','rock','vine','hay','sheep','chair','cats','chalk','curve','crane','ring','oven','hearth','stack','sails','barrier','target']){
    const {mesh:m}=buildTown(town({things:[{kind,x:100,y:100,turn:.4,picture:[{color:[1,0,0],shape:[[-.5,.2],[.5,.2],[0,.8]]}]}]}));assert(m.index.length+m.balls.n/BALL_WORDS>0,kind)
  }
})

const colours=(m,material)=>new Set(Array.from({length:m.faces.n/FACE_WORDS},(_,i)=>m.faces.u.subarray(i*FACE_WORDS,(i+1)*FACE_WORDS)).filter(u=>(u[17]&255)===materials.indexOf(material)).map(u=>u[15]&0xffffff))
const whole=m=>m.index.every(i=>i<m.faces.n/FACE_WORDS)&&m.faces.f.subarray(0,m.faces.n).every((v,i)=>i%FACE_WORDS>14||Number.isFinite(v))
test('accent colours reach the door and the shutters, and nothing else changes',()=>{
  const tall=more=>buildTown(town({houses:[house('a',150,80,{bays:[{...bay,h:110,door:0}],...more})]})).mesh,plain=tall({}),blue=tall({accent:[[.1,.2,.9]]}),packed=26|51<<8|230<<16
  assert(colours(blue,'door').has(packed));assert(!colours(plain,'door').has(packed));for(const m of ['slate','stone'])assert.deepEqual(colours(blue,m),colours(plain,m))
  assert.deepEqual([...tall({}).faces.u.subarray(0,plain.faces.n)],[...plain.faces.u.subarray(0,plain.faces.n)])
  // Two leaves with their boards 2.8 apart: a closed shutter.
  const closed=m=>Array.from({length:m.faces.n/FACE_WORDS},(_,i)=>i*FACE_WORDS).filter(k=>(m.faces.u[k+17]&255)===materials.indexOf('wood')&&Math.abs(m.faces.f[k+11]-2.8)<1e-4).length/4
  assert.deepEqual([closed(plain),closed(blue)],[0,2])
})
test('every landmark is whole, stays near its place and is the same for the same seed',()=>{
  const flat={...ground,z:new Float32Array(cols*rows)}
  for(const kind of landmarks){
    const make=()=>landmark(flat,kind,{x:150,y:150,turn:.3,seed:4}),extra=make();assert.deepEqual(make(),extra,kind)
    const {mesh:m}=buildTown({...town(extra),ground:flat});assert(whole(m)&&m.index.length>60,kind)
    for(const {box:b} of m.parts)assert(b[0]>-220&&b[2]<520&&b[1]>-220&&b[3]<520,`${kind} ${b}`)
    assert.equal(new Set(extra.houses.map(h=>h.id)).size,extra.houses.length,kind)
  }
})
test('a long house on arches stands as high as the banks beside the gap',()=>{
  const gap={...ground,z:Float32Array.from({length:cols*rows},(_,i)=>Math.abs(i%cols*5-150)<120?-80:20)};assert.equal(landmark(gap,'arched',{x:150,y:150}).houses[0].z,20)
})
test('a field covers its own shape and the last field lies on top',()=>{
  const square=(x,y,w)=>[[x,y],[x+w,y],[x+w,y+w],[x,y+w]],map=fieldMap(ground,[{shape:square(50,50,100),turn:0,crop:'corn',seed:1},{shape:square(100,100,100),turn:0,crop:'plough',seed:2}]),at=(x,y)=>map[y/5*cols+x/5]
  assert.deepEqual([at(75,75),at(125,125),at(175,175),at(225,75)],[1,2,2,0])
})
test('living rock, water and cracks are drawn along their line',()=>{
  const line=[[10,150],[290,150]],bare=buildTown(town({walls:[{line}]})).mesh,rock=buildTown(town({walls:[{line,rock:1}]})).mesh
  assert.equal(colours(bare,'cliff').size,0);assert(colours(rock,'cliff').size>0)
  const {mesh:m}=buildTown(town({waters:[{line:[[20,40],[150,60],[280,40]],w:30}],cracks:[{line:[[20,100],[150,110],[280,100]],w:20,flowers:[.2,.3,.9]}]}));assert(whole(m)&&colours(m,'water').size>0&&colours(m,'dark').size>0&&m.balls.n>0)
})
test('a part that is cut keeps every triangle once',()=>{
  const m=new Mesh,square=x=>m.poly([[x,0,0],[x+5,0,0],[x+5,5,0],[x,5,0]],'plain',[1,1,1]);m.part(1,()=>{square(0);m.cut();square(50)});m.part(2,()=>{})
  assert.deepEqual(m.parts.map(p=>p.faces),[[0,6],[6,12]]);assert(m.parts[0].box[2]<m.parts[1].box[0])
})
