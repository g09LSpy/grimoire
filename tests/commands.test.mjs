import test from 'node:test'
import assert from 'node:assert/strict'
import {bindings,matchesCommand,starters} from '../src/features/maps/commands.ts'
import {levels,kinds} from '../src/features/maps/model.ts'
import {styleNames} from '../src/features/maps/styles.ts'
import {generatorKinds} from '../src/features/maps/workshop.ts'
import {townStyles} from '../src/features/maps/realms.ts'
import {buildingTypes,dungeonThemes} from '../src/features/maps/adventures.ts'

test('starter settings match all map levels and registered generator controls',()=>{
  assert.deepEqual(starters.map(s=>s.level),levels)
  for(const s of starters){
    assert.ok(Object.hasOwn(styleNames,s.style))
    assert.ok(generatorKinds.includes(s.generator))
    assert.ok([...kinds,'Forests'].includes(s.tool))
    if(s.extra)assert.ok(({townLayout:townStyles,buildingType:buildingTypes,dungeonTheme:dungeonThemes})[s.extra[0]].includes(s.extra[1]))
  }
})
test('custom key preferences validate tool IDs and recover from bad data',()=>{
  const tools=['room','city']
  assert.equal(bindings('{',tools).size,0)
  const data=JSON.stringify([['9','room'],['1','bad'],['Ctrl+X','city'],['9','city'],null])
  assert.deepEqual([...bindings(data,tools)],[['9','city']])
})
test('command matching combines case-insensitive terms',()=>{
  assert.ok(matchesCommand('Layer · Eastern coast','COAST east'))
  assert.equal(matchesCommand('Tool · Lake','Lake west'),false)
})
