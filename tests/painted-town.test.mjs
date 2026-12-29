import {test} from 'node:test'
import assert from 'node:assert/strict'
import {BALL_WORDS,FACE_WORDS,LEAN} from '../src/features/maps/city/painted/mesh.ts'
import {buildTown} from '../src/features/maps/city/painted/shapes.ts'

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
  for(const kind of ['barrel','sack','basket','crate','pot','planter','bench','table','logs','cart','stall','coop','sign','washing','bunting','lamp','well','tree','bush']){
    const {mesh:m}=buildTown(town({things:[{kind,x:100,y:100,turn:.4,picture:[{color:[1,0,0],shape:[[-.5,.2],[.5,.2],[0,.8]]}]}]}));assert(m.index.length+m.balls.n/BALL_WORDS>0,kind)
  }
})
