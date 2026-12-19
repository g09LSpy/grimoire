import test from 'node:test'
import assert from 'node:assert/strict'
import {dungeonArt,doorStyles,wallStyles,sight} from '../src/features/maps/dungeon.ts'

const wall={id:'w',kind:'wall',points:[[4,0],[4,8]]}
const room={id:'r',kind:'room',points:[[0,0],[4,8]]}
const door={id:'d',kind:'door',points:[[4,4]],angle:90}
const light={id:'l',kind:'light',points:[[2,4]],radius:5}
const chart=(...shapes)=>({cols:10,rows:10,shapes})
const view=(...shapes)=>sight(chart(...shapes),[2,4],5)
test('wall, rotated wall, room, closed door and open door occlude the expected rays',()=>{
  assert.equal(view(wall)[0][0],4)
  assert.equal(view({...wall,points:[[4,0],[12,0]],angle:90})[0][0],4)
  assert.equal(view(room,door)[0][0],4)
  assert.equal(view(room,{...door,open:true})[0][0],7)
  assert.equal(view(wall,{...door,kind:'window'})[0][0],7)
  assert.equal(view(door)[0][0],4)
  assert.equal(view(room,{...door,doorStyle:'Arch'})[0][0],7)
  assert.ok(view(room,{...door,open:true}).some(([x,y])=>x===4&&y>5))
  assert.equal(sight({...chart({...wall,layer:'x'}),sheets:[{id:'x',hidden:true}]},[2,4],5)[0][0],7)
})
test('wall and door profiles differ, cave closes and follows the selected floor texture',()=>{
  const defs=new Map(),paint=s=>dungeonArt(s,chart(),defs)
  assert.equal(new Set(wallStyles.map(wallStyle=>paint({...wall,wallStyle}))).size,9)
  assert.equal(new Set(doorStyles.map(doorStyle=>paint({...door,doorStyle}))).size,8)
  const cave=paint({...wall,kind:'cave',points:[[1,1],[5,1],[6,5],[2,4]],texture:'Stone'})
  assert.match(cave,/Z" fill="url\(#tile-Stone/)
  assert.doesNotMatch(cave,/NaN|Infinity|undefined/)
})
test('point, cone and area lights use a world-space visibility clip and bounded colour values',()=>{
  const defs=new Map(),lights=['Point','Cone','Area'].map(lightType=>dungeonArt({...light,lightType,color:'bad',angle:36},chart(room),defs))
  assert.equal(new Set(lights).size,3)
  assert.equal(defs.size,3)
  for(const entry of defs.values()){
    assert.match(entry,/polygon points="4,4 /)
    assert.doesNotMatch(entry,/bad|NaN|Infinity/)
  }
})
