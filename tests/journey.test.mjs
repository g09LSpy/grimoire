import test from 'node:test'
import assert from 'node:assert/strict'
import {blank} from '../src/features/maps/model.ts'
import {distanceLog,recordLeg,recap} from '../src/features/maps/journey.ts'
test('daily pace, route log and single private party',()=>{
 const c={...blank(),scale:1,unit:'mi'}
 for(const [speed,miles] of [[4,30],[3,24],[2,18]]){
   const pts=[[0,0],[miles,0]]
   assert.equal(distanceLog(pts,c,speed,1).days,1)
   Object.assign(c,recordLeg(c,pts,speed,1,'Trail'))
 }
 assert.equal(c.shapes.filter(s=>s.kind==='party'&&s.dm).length,1)
 assert.match(recap(c,'Coast'),/Day 3/)
 assert.equal(distanceLog([[0,0],[3,0],[3,4]],c,3,1).area,6)
})
