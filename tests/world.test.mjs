import test from 'node:test'
import assert from 'node:assert/strict'
import {blank,migrateChart} from '../src/features/maps/model.ts'
import {world} from '../src/features/maps/world.ts'
import {generatorKinds,generatePatch,relief} from '../src/features/maps/workshop.ts'
const settings={land:42,continents:3,roughness:55,sea:50,temperature:50,rain:60}
const field=k=>({...settings,heat:50,landPct:42,states:5,stories:2,culture:'Human',dungeonTheme:'Crypt',buildingType:'Tavern',townLayout:'City'})[k]
test('world seeds, elevation and re-generation preserve source arrays',()=>{
 const map=blank(),a=world(map,'Briar',settings)
 assert.deepEqual(a,world(map,'Briar',settings))
 assert.equal(a.elevation.length,map.cols*map.rows)
 assert.ok(a.elevation.every(h=>h>=0&&h<=1))
 const raised=relief({...map,elevation:a.elevation},[[3,3]],3,1)
 assert.notDeepEqual(raised,a.elevation)
 assert.deepEqual(world(map,'Briar',settings,raised).elevation,raised)
})
test('all generator batches serialize, reroll and retain independent marks',()=>{
 for(const kind of generatorKinds){
  const map=blank()
  map.shapes.push({id:'dm',kind:'pin',points:[[1,1]],dm:true})
  const first=migrateChart({...map,...generatePatch(map,kind,'Test',field)})
  const second=migrateChart({...first,...generatePatch(first,kind,'New',field,undefined,true)})
  assert.ok(second.shapes.length>1,kind)
  assert.equal(second.shapes[0].id,'dm')
  assert.ok(second.shapes.slice(1).every(s=>s.batch!==first.batches[kind]))
  first.shapes[1].link='external'
  assert.throws(()=>generatePatch(first,kind,'Test',field,undefined,true))
 }
})
