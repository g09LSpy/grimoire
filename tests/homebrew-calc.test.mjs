import test from 'node:test'
import assert from 'node:assert/strict'
import {modifier,proficiency,experience,challenge,average,bounds,parseDice,rollDice,spellSlots,armorClass,weaponAttack,coverage,
  rollTable,saveBonus,sixScores} from '../src/homebrew/calc.ts'
import {samples,linkedTable} from './homebrew-samples.mjs'

const fixed=(...values)=>()=>values.length>1?values.shift():values[0]
test('modifiers, proficiency and experience',()=>{
  assert.deepEqual([1,8,9,10,11,20,30].map(modifier),[-5,-1,-1,0,0,5,10])
  assert.deepEqual(['0','1/8','4','5','8','9','17','30'].map(proficiency),[2,2,2,3,3,4,6,9])
  assert.equal(experience('1/4'),50)
  assert.equal(challenge('1/8'),0.125)
  for(const bad of ['banana','',undefined,5,'toString','31']){
    assert.equal(proficiency(bad),undefined)
    assert.equal(experience(bad),undefined)
  }
  const m=samples.monster.brew
  assert.deepEqual([saveBonus(m,'STR'),saveBonus(m,'DEX'),saveBonus({schema:1,type:'monster'},'DEX')],[4,5,undefined])
  assert.deepEqual(sixScores(m.scores),[18,14,16,7,13,8])
  assert.equal(sixScores({STR:10}),undefined)
})
test('dice formulas',()=>{
  assert.equal(average('9d8 + 18'),58)
  assert.equal(average('2d6-1'),6)
  assert.equal(average('d8'),4)
  assert.equal(average('5'),5)
  assert.deepEqual(bounds('2d6 + 1d4 - 1'),[2,15])
  assert.deepEqual(bounds('10 - 1d4'),[6,9])
  assert.equal(rollDice('2d6 + 3',()=>0),5)
  assert.equal(rollDice('2d6 + 3',()=>0.999),15)
  for(const bad of ['','lots','2d','d1','0d6','1d6+','99999d6','1d6;1','1'.repeat(200),null,{}])assert.equal(parseDice(bad),null,String(bad))
  assert.throws(()=>rollDice('banana'))
})
test('spell slots by progression',()=>{
  assert.deepEqual(spellSlots('Full',5),[4,3,2,0,0,0,0,0,0])
  assert.deepEqual(spellSlots('Half',5),[4,2,0,0,0,0,0,0,0])
  assert.deepEqual(spellSlots('Third',2),Array(9).fill(0))
  assert.deepEqual(spellSlots('Third',7),[4,2,0,0,0,0,0,0,0])
  assert.deepEqual(spellSlots('Pact',5),[0,0,2,0,0,0,0,0,0])
  assert.deepEqual(spellSlots(undefined,5),Array(9).fill(0))
})
test('armor and weapon numbers',()=>{
  const armor=(a,bonus)=>({schema:1,type:'item',armor:a,bonus})
  assert.equal(armorClass(armor({category:'Light',ac:11}),4),15)
  assert.equal(armorClass(armor({category:'Medium',ac:14,dexCap:2}),4),16)
  assert.equal(armorClass(armor({category:'Medium',ac:14,dexCap:2},1),-1),14)
  assert.equal(armorClass(armor({category:'Heavy',ac:18,dexCap:0}),4),18)
  assert.equal(armorClass(armor({category:'Shield',ac:2},1),4),3)
  assert.equal(armorClass(samples.item.brew,2),undefined)
  const gaff=samples.item.brew
  assert.deepEqual(weaponAttack(gaff,{STR:3,DEX:4},2),{ability:'STR',bonus:6,damage:[{dice:'1d6 + 4',type:'Piercing'}]})
  assert.equal(weaponAttack(gaff,{STR:-1},0,true).damage[0].dice,'1d8')
  const finesse={...gaff,bonus:undefined,weapon:{...gaff.weapon,properties:['Finesse']}}
  assert.equal(weaponAttack(finesse,{STR:3,DEX:4}).ability,'DEX')
  assert.equal(weaponAttack({...gaff,weapon:{kind:'Ranged'}},{DEX:2},2).bonus,5)
  assert.equal(weaponAttack({schema:1,type:'item'},{}),undefined)
})
test('table coverage finds gaps, overlaps and unreachable rows',()=>{
  const table=(dice,...rows)=>({schema:1,type:'table',dice,rows:rows.map(([min,max])=>({min,max,text:'x'}))})
  assert.deepEqual(coverage(table('1d6',[1,2],[5,6])),{gaps:[[3,4]],overlaps:[],outside:[]})
  assert.deepEqual(coverage(table('1d6',[4,6],[1,4])),{gaps:[],overlaps:[[4,4]],outside:[]})
  assert.deepEqual(coverage(table('2d6',[1,12])),{gaps:[],overlaps:[],outside:[[1,12]]})
  assert.deepEqual(coverage(table('1d6',[1,6],[2,3])),{gaps:[],overlaps:[[2,3]],outside:[]})
  assert.deepEqual(coverage(table('1d4')),{gaps:[[1,4]],overlaps:[],outside:[]})
  assert.equal(coverage(table('banana',[1,2])),undefined)
})
test('table rolls follow links up to a limit',()=>{
  const find=id=>id==='sample-table'?linkedTable:undefined,table=samples.table.brew
  assert.equal(rollTable(table,()=>0).text,'Nothing but frogs')
  const linked=rollTable(table,fixed(0.99,0),find)
  assert.deepEqual([linked.roll,linked.next.text],[6,'A silver hook'])
  assert.match(rollTable(table,()=>0.99).warning,/missing/)
  const loop={schema:1,type:'table',dice:'1d1000',rows:[{min:1,max:1000,text:'again',table:'loop'}]}
  let steps=0
  let step=rollTable(loop,()=>0,()=>loop)
  for(;step.next;step=step.next)steps++
  assert.equal(steps,4)
  assert.match(step.warning,/too many/)
  assert.throws(()=>rollTable({...table,dice:'1d8'},()=>0),/7–8/)
  assert.throws(()=>rollTable({...table,dice:undefined}),/no valid dice/)
  const broken=rollTable(table,()=>0.99,()=>({schema:1,type:'table'}))
  assert.match(broken.warning,/no valid dice/)
})
