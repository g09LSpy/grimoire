import assert from 'node:assert/strict'
import test from 'node:test'
import {entry} from '../src/core/journal.ts'
import {roster,tokens} from '../src/features/maps/entities.ts'

const wolf=entry('Monsters','Wolf','',{Size:'Medium'})
const giant=entry('Monsters','Colossus','Huge construct')
const records=[wolf,giant]
test('encounter drop resolves record references, quantities and prep lines',()=>{
  const encounter=entry('Prep','Gate','3 × Wolf\n- Colossus')
  assert.deepEqual(roster(encounter,records),[wolf,wolf,wolf,giant])
  encounter.fields.roster=[{monsterId:giant.id,count:2},wolf.id]
  assert.deepEqual(roster(encounter,records),[giant,giant,wolf])
  encounter.fields.roster=['501 Wolf']
  assert.throws(()=>roster(encounter,records))
})
test('token placement respects footprints, existing tokens, privacy and floor',()=>{
  const chart={floor:1,cols:10,rows:10,shapes:[{kind:'token',points:[[5,5]],floor:1,size:2}]}
  const dropped=tokens([giant,wolf,wolf],chart,[5,5])
  assert.deepEqual(dropped.map(s=>s.size),[3,1,1])
  assert.equal(dropped[0].entityId,giant.id)
  assert.ok(dropped.every(s=>s.dm&&s.floor===1))
  const all=chart.shapes.concat(dropped)
  for(const [i,s] of all.entries())for(const other of all.slice(i+1)){
    const [x,y]=s.points[0],[u,v]=other.points[0]
    assert.ok(Math.max(Math.abs(x-u),Math.abs(y-v))>=(s.size+other.size)/2)
  }
  assert.throws(()=>tokens([giant],{...chart,cols:2},[0,0]))
  assert.equal(chart.shapes.length,1)
})
test('encounters from the tracker give tokens by id, for homebrew and SRD creatures',()=>{
  const toad={id:'monsters/giant-toad',title:'Giant Toad',size:'Large',body:'',group:''}
  const encounter=entry('Prep','Marsh','3 × Wolf',{foes:[
    {id:giant.id,name:'Old name',count:2},{id:toad.id,name:toad.title,count:1},
    {id:'monsters/x',name:'Sized',count:1,size:'Huge'},{id:'deleted',name:'Gone',count:1,size:'Tiny'},{id:'bad',name:'Bad',count:0}]})
  const rows=roster(encounter,records,[toad])
  assert.deepEqual(rows.map(r=>r.title),['Colossus','Colossus','Giant Toad','Sized','Gone'])
  const placed=tokens(rows,{cols:20,rows:20,shapes:[]},[5,5])
  assert.deepEqual(placed.map(s=>s.size),[3,3,2,3,.5])
  assert.equal(placed[2].entityId,toad.id)
  encounter.fields.foes=[{id:wolf.id,name:'Wolf',count:501}]
  assert.throws(()=>roster(encounter,records),/500/)
})
