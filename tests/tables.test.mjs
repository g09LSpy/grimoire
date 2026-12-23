import test from 'node:test'
import assert from 'node:assert/strict'
import {entry} from '../src/core/journal.ts'
import {libraryOf,readLines,resolve,roll} from '../src/features/tables/roll.ts'
import {starters,parts} from '../src/features/tables/starter.ts'
import {tableLibrary} from '../src/features/tables/sources.ts'
import {searchTables} from '../src/features/tables/shelf.ts'
import {ratingOf,secondLook,secondLookText} from '../src/features/campaign/difficulty.ts'

const table=(title,body,origin='Yours')=>({id:title,title,origin,body})
const first=()=>0,last=()=>.999999

test('lines are choices, and rising numbers in front of all of them are chances',()=>{
  assert.deepEqual(readLines('- Tar\n* Fish\n\nSalt').map(l=>l.text),['Tar','Fish','Salt'])
  assert.deepEqual(readLines('1-3: Wolves\n4. Bear\n5–00) Nothing').map(l=>[l.text,l.weight]),[['Wolves',3],['Bear',1],['Nothing',96]])
  assert.deepEqual(readLines('| d4 | What |\n|---|---|\n| 1-2 | Rain |\n| 3-4 | Sun |').map(l=>[l.text,l.weight]),[['Rain',2],['Sun',2]])
  // Numbers that do not rise are part of the text.
  assert.deepEqual(readLines('3 wolves\n2 bears').map(l=>l.text),['3 wolves','2 bears'])
  assert.deepEqual(readLines('10: ten\n2: two').map(l=>l.weight),[1,1])
})
test('a line can lead to another table and hold dice',()=>{
  const inn=table('Inn','The [[ inn NAME ]], {2d6} guests, [[Elena]]'),name=table('Inn name','Red Boar\nBlue Hen'),library=libraryOf([inn,name])
  const r=roll(inn,library,first)
  assert.equal(r.text,'The Red Boar, 2 guests, [[Elena]]')
  assert.deepEqual(r.steps.map(s=>[s.title,s.roll]),[['Inn','1 of 1'],['Inn name','1 of 2']])
  assert.equal(roll(inn,library,last).text,'The Blue Hen, 12 guests, [[Elena]]')
  assert.equal(resolve('Meet at [[Inn name]]',library,first),'Meet at Red Boar')
})
test('tables that lead to each other stop, and say so',()=>{
  const a=table('A','x [[B]] [[B]]'),b=table('B','y [[A]] [[A]]'),r=roll(a,libraryOf([a,b]),first)
  assert.ok(r.steps.length<=151)
  assert.match(r.warnings[0],/lead back to each other/)
  assert.match(roll(table('Empty',''),libraryOf([])).warnings[0],/is empty/)
})
test('your own table takes the place of a starter with its name',()=>{
  const own=entry('Tables','tavern name','The Quiet Eel'),{sources,library}=tableLibrary([own])
  assert.equal(library.title('Tavern name').body,'The Quiet Eel')
  assert.match(roll(sources.find(s=>s.title==='Tavern'),library).text,/^The Quiet Eel/)
})
test('every starter table can be rolled to the end',()=>{
  const {library}=tableLibrary([])
  for(const s of starters)for(let i=0;i<60;i++){
    const r=roll(s,library)
    assert.deepEqual(r.warnings,[],s.title)
    assert.ok(r.text&&!/\[\[|\]\]|\{|\}|undefined/.test(r.text),s.title+': '+r.text)
  }
  assert.equal(new Set(starters.map(s=>s.id)).size,starters.length)
  assert.ok(searchTables(starters,'').every(s=>!parts.has(s.id)))
  assert.ok(searchTables(starters,'sign beast').some(s=>parts.has(s.id)))
})
test('the second look follows the benchmark: a quarter of the levels, half from level 5',()=>{
  assert.deepEqual([0,10,25,50,450,500,25000,155000].map(ratingOf),[0,0,.125,.25,2,2,20,30])
  const ogres=count=>[{name:'Ogre',xp:450,count}]
  assert.equal(secondLook(ogres(1),'3, 3, 3, 3').deadly,false)
  const two=secondLook(ogres(2),'3, 3, 3, 3')
  assert.deepEqual([two.deadly,two.sum,two.limit],[true,4,3])
  assert.equal(secondLook(ogres(5),'5, 5, 5, 5').deadly,false)
  assert.equal(secondLook(ogres(6),'5, 5, 5, 5').deadly,true)
  assert.match(secondLookText([{name:'Troll',xp:1800,count:1}],'3, 3, 3, 3, 3, 3, 3, 3'),/Troll alone/)
  assert.match(secondLookText([{name:'Rat',xp:10,count:9}],'3, 3, 3, 3'),/more than two for each character/)
  assert.equal(secondLook([],'3'),undefined)
  assert.equal(secondLookText(ogres(1),'x'),'')
})
