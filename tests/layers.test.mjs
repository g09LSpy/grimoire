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

test('in a layer that is stacked by hand, the last mark lies on top, whatever it is',()=>{
  const small={id:'small',kind:'tower',points:[[5,5]],detail:.2,layer:'l'},house={id:'house',kind:'house',points:[[5,5]],layer:'l'},road={id:'road',kind:'road',points:[[1,5],[9,5]],layer:'l'}
  const draw=(free,shapes)=>{const svg=render({...blank(),shapes,sheets:[{id:'l',name:'Town',free}]});return ['small','house','road'].sort((a,b)=>svg.indexOf('data-id="'+a+'"')-svg.indexOf('data-id="'+b+'"'))}
  assert.deepEqual(draw(true,[small,road,house]),['small','road','house'])
  assert.deepEqual(draw(true,[house,small,road]),['house','small','road'])
  // Layers from before keep the order they had.
  assert.deepEqual(draw(undefined,[small,house,road]),['road','house','small'])
})

test('cuts in land and rooms that touch still work together in a layer that is stacked by hand',()=>{
  const shapes=[{id:'isle',kind:'land',points:[[1,1],[20,1],[20,20],[1,20]],layer:'l'},{id:'cut',kind:'cutout',points:[[5,5],[9,9]],weight:2,layer:'l'},
    {id:'a',kind:'room',points:[[2,2],[6,6]],layer:'l'},{id:'b',kind:'room',points:[[5,2],[9,6]],layer:'l'},{id:'t',kind:'tower',points:[[4,4]],layer:'l'}]
  // An empty group more or less draws nothing.
  const draw=free=>render({...blank(),shapes,sheets:[{id:'l',name:'Isle',free}]}).replace(/<g[^>]*><\/g>/g,'')
  assert.equal(draw(true),draw(undefined))
})
