import {test} from 'node:test'
import assert from 'node:assert/strict'
import {blank} from '../src/features/maps/model.ts'
import {isPrivateLayer,publicShapes,render} from '../src/features/maps/render.ts'
import {tableView} from '../src/features/maps/table.ts'

const secret={id:'a',kind:'label',points:[[4,4]],label:'Hidden cellar',layer:'dm'}
const inn={id:'b',kind:'label',points:[[8,8]],label:'Green Inn',layer:'town'}
const chart=(layer)=>({...blank(),shapes:[secret,inn,{id:'c',kind:'tower',points:[[9,9]],site:'a'}],
  sheets:[{id:'dm',name:'DM only',...layer},{id:'town',name:'Town'}]})

test('nothing on a private layer reaches the players, ticked or not',()=>{
  for(const c of [chart(),chart({name:'Plans',dm:true})]){
    assert.deepEqual(publicShapes(c.shapes,c.sheets).map(s=>s.id),['b'])
    const seen=JSON.stringify(tableView(c))
    assert(seen.includes('Green Inn'))
    assert(!seen.includes('Hidden cellar'))
    assert(!seen.includes('Plans'))
    assert.equal(tableView(c).sheets.length,1)
    assert(!render({...c,shapes:publicShapes(c.shapes,c.sheets)}).includes('Hidden cellar'))
  }
})
test('the owner decides, and an ordinary name is not private',()=>{
  assert.equal(publicShapes(chart({dm:false}).shapes,chart({dm:false}).sheets).length,3)
  for(const name of ['DM only','dm-only','DM','DM layer'])assert(isPrivateLayer({id:'x',name}),name)
  for(const name of ['Admin','Dmitri’s house','Names'])assert(!isPrivateLayer({id:'x',name}),name)
})
