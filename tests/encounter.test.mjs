import test from 'node:test'
import assert from 'node:assert/strict'
import {entry} from '../src/core/journal.ts'
import {changedSource,combat,combatSummary,namedConditions,rollMissing} from '../src/features/campaign/encounter.ts'
import {custom,foe} from '../src/features/library/data.ts'
import {store} from '../src/homebrew/convert.ts'
import {samples} from './homebrew-samples.mjs'

const saved=store(undefined,samples.monster.title,samples.monster.brew)
const lurker=entry(saved.kind,saved.title,saved.body,saved.fields)

test('an encounter copy carries the numbers of a fight',()=>{
  const {actions,...copy}=foe(custom(lurker))
  assert.deepEqual(copy,{id:lurker.id,name:'Gloamfen Lurker',xp:1800,hp:85,count:1,ac:15,initiative:5,size:'Large'})
  assert.match(actions,/Fen Breath/)
  assert.deepEqual(foe({id:'x',title:'X',body:'',group:''}),{id:'x',name:'X',xp:0,hp:0,count:1,actions:''})
  const prep=entry('Prep','Marsh','',{foes:[foe(custom(lurker))]})
  assert.match(combatSummary(prep,[]),/85 HP · AC 15 · Initiative \+5 · 1800 XP/)
  assert.match(combat(prep,[]),/Encounter builder/)
})

test('a changed library entry is pointed out without touching the copy, and old copies are not nagged about',()=>{
  const kept={...foe(custom(lurker)),count:3}
  assert.equal(changedSource(kept,custom(lurker)),undefined)
  assert.equal(changedSource(kept,undefined),undefined)
  const {ac:_ac,initiative:_bonus,size:_size,...old}=kept
  assert.equal(changedSource(old,custom(lurker)),undefined)
  const now=changedSource(kept,{...custom(lurker),hp:90})
  assert.deepEqual([now.hp,now.count,kept.hp],[90,3,85])
})

test('conditions written in the tracker are found by name',()=>{
  const all=['Prone','Exhaustion','Waterlogged'].map(title=>({id:title,title,body:'',group:'conditions'}))
  const names=text=>namedConditions(text,all).map(x=>x.title)
  assert.deepEqual(names('waterlogged, Exhaustion 2; proneness'),['Exhaustion','Waterlogged'])
  assert.deepEqual(names(''),[])
})

test('only foes without an initiative are rolled, identical ones together, and a 0 that was typed or rolled stays',()=>{
  const unit=(key,initiative,more={})=>({key,name:key,hp:1,temp:0,initiative,conditions:'',...more})
  const units=[unit('rat#1',0),unit('rat#2',0,{placed:true}),unit('ox#1',7),unit('ox#2',0)]
  rollMissing(units,[{id:'rat',initiative:-3},{id:'ox'}],()=>.1)
  assert.deepEqual(units.map(u=>u.initiative),[0,0,7,3])
  rollMissing(units,[],()=>.9)
  assert.deepEqual(units.map(u=>u.initiative),[0,0,7,3])
  const crowd=[unit('rat#1',0),unit('rat#2',0),unit('ox#1',0),unit('rat#3',9),unit('h1#1',0,{is:'hero'}),unit('guest-a#1',0,{is:'guest'})]
  const dice=[.5,.1]
  rollMissing(crowd,[{id:'rat',initiative:2},{id:'ox'}],()=>dice.shift())
  assert.deepEqual(crowd.map(u=>u.initiative),[13,13,3,9,0,0])
  assert.deepEqual([crowd[4].placed,crowd[5].placed,dice.length],[undefined,undefined,0])
})
