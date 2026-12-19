import test from 'node:test'
import assert from 'node:assert/strict'
import {blank} from '../src/features/maps/model.ts'
import {legendArt,tableView} from '../src/features/maps/table.ts'
const mark=(id,kind,fields={})=>({id,kind,points:[[3,3]],...fields})
const hero=mark('private-token','token',{note:'private-text',entityId:'private-id',radius:8})
const chart={...blank(),campaignId:'private-campaign',parent:'private-parent',sheets:[{id:'secret',name:'private-name',hidden:true}],
  shapes:[hero,mark('a','wall',{points:[[5,0],[5,7]]}),mark('b','city',{dm:true}),mark('c','temple',{site:'b'}),
    mark('d','mountain',{layer:'secret'}),mark('e','fog',{dm:true,points:[[0,0],[5,5]],note:'private-mask'}),
    mark('f','reveal',{dm:true,points:[[0,0],[2,2]]}),mark('g','door',{doorStyle:'Trapped'})]}
test('table preview strips journal data, hidden ancestry, private doors and retains manual fog',()=>{
  const view=tableView(chart)
  assert.equal(view.tablePreview,true)
  assert.doesNotMatch(JSON.stringify(view),/private-|temple|city|mountain|door/)
  assert.deepEqual(view.shapes.map(s=>s.kind),['token','wall','fog','reveal'])
  assert.equal(hero.note,'private-text')
})
test('token vision stops at the wall and stale references fail closed',()=>{
  const visible=tableView(chart,hero)
  assert.equal(visible.shapes.at(-1).kind,'reveal')
  assert.deepEqual(visible.shapes.at(-1).points[0],[5,3])
  const stale=tableView(chart,mark('missing','token'))
  assert.equal(stale.shapes.at(-1).kind,'fog')
  assert.ok(!stale.shapes.some(s=>s.kind==='reveal'))
})
test('legend uses visible kinds, escapes edits and excludes private marks',()=>{
  assert.equal(legendArt(chart),'')
  const svg=legendArt({...chart,legend:true,legendNames:{token:'<Heroes>',temple:'private-temple'}})
  assert.match(svg,/&lt;Heroes&gt;/)
  assert.doesNotMatch(svg,/private-|Temple|Mountain|City|Door|<Heroes>/)
})
