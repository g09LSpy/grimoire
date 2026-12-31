import test from 'node:test'
import assert from 'node:assert/strict'
import {entry} from '../src/core/journal.ts'
import {blank} from '../src/features/maps/model.ts'
import {emptyPlan} from '../src/features/maps/city/plan.ts'
import {openAtlas,wayUp} from '../src/features/maps/editor/atlas.ts'
import {arrival,faultsOf,frameOf,headFor,placesOf} from '../src/features/maps/editor/places.ts'

const map=(id,level,shapes=[],more={})=>({...entry('Atlas',id,'',{chart:{...blank(level),shapes,...more}}),id})
const mark=(id,more={})=>({id,kind:'city',points:[[8,5]],label:id,...more})
const names=path=>path.map(m=>m.title)

test('the way up crosses from file to file, to the nearest larger map, and saves nothing',()=>{
  const land=map('Land','Country',[mark('a',{link:'Shire'}),mark('b',{link:'Town'})]),shire=map('Shire','Province',[mark('c',{link:'Town'})])
  const town=map('Town','City',[mark('d',{link:'Inn'}),mark('gate',{link:'Shire'})]),twin=map('Twin','City',[mark('e',{link:'Town'})]),inn=map('Inn','Building interior',[],{parent:'Town'})
  const rows=[twin,land,inn,town,shire],before=structuredClone(rows),atlas=openAtlas(rows,'Inn')
  assert.deepEqual(names(wayUp(atlas,atlas.row)),['Land','Shire','Town','Inn'])
  assert.deepEqual(names(wayUp(atlas,land)),['Land'])
  assert.deepEqual(rows,before)
})
test('a drawn house leads up as well, and a broken circle of parents ends',()=>{
  const city={...emptyPlan(),houses:[{id:'h',name:'Town',b:[[5,5,1,1,0,10,0]],link:'Town'}]}
  const land=map('Land','Province',[],{city}),town=map('Town','City')
  const atlas=openAtlas([land,town],'Town')
  assert.deepEqual(names(wayUp(atlas,town)),['Land','Town'])
})
test('places are found by mark, house and lettering, each on its own map',()=>{
  const city={...emptyPlan(),houses:[{id:'h',name:'Bakery',b:[[5,5,2,1,0,10,0]]},{id:'n',b:[[9,9,1,1,0,10,0]]}],
    names:[{id:'t',t:'Bakery',k:'place',p:[[5,5]]},{id:'u',t:'Old Ward',k:'district',p:[[20,10]]}]}
  const atlas=openAtlas([map('Town','City',[mark('Inn')],{city}),map('Land','Country',[mark('Inn')])],'Town')
  assert.deepEqual(placesOf(atlas).map(p=>[p.map.title,p.id,p.name]),[['Town','Inn','Inn'],['Town','h','Bakery'],['Town','u','Old Ward'],['Land','Inn','Inn']])
  const [[l,t],[r,b]]=frameOf(atlas.chart,'h').points
  assert.ok(l<4&&t<4.5&&r>6&&b>5.5,'room around the house')
  assert.equal(frameOf(atlas.chart,'gone'),undefined)
})
test('broken links and missing stamps are listed, and good ones are not',()=>{
  const town=map('Town','City',[mark('good',{link:'Land'}),mark('lost',{link:'deleted'}),mark('wait',{link:'folder:harbour'}),
    {id:'s',kind:'stairs',points:[[2,2]],destinationFloor:3},{id:'x',kind:'motif',asset:'mill-01',art:'nothing-9',points:[[3,3]]},{id:'y',kind:'motif',asset:'mill-01',art:'nothing-9',points:[[4,3]]},
    {id:'z',kind:'motif',asset:'cottage-01',art:'cottage-1',points:[[4,4]]}])
  const broken=map('Broken','City');broken.fields.chart.cols=-1
  const found=faultsOf(openAtlas([town,map('Land','Country'),broken],'Town'))
  assert.deepEqual(found.map(f=>f.id),['lost','wait','s','x',undefined])
  assert.match(found[1].text,/harbour/)
  assert.equal(found[4].map.title,'Broken')
})
test('a place to show is for its own map, and only once',()=>{
  headFor('a','x');assert.equal(arrival('b'),undefined);assert.equal(arrival('a'),undefined)
  headFor('a','x');assert.equal(arrival('a'),'x');assert.equal(arrival('a'),undefined)
})
