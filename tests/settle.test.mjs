// An editor that opened before another save must never put old entries back.
import test from 'node:test'
import assert from 'node:assert/strict'
import {entry,revise} from '../src/core/journal.ts'
import {settle,withChanges} from '../src/core/settle.ts'

const hero=()=>({...entry('Characters','Mira','Text',{hero:{current:'',name:'Mira',scores:[1,2]},purse:5}),id:'h'})
const tapped=row=>revise(row,{fields:{...row.fields,hero:{...row.fields.hero,current:'22'}}})

test('entries that were not changed stay as they are now, and new ones are added',()=>{
  const map={...entry('Atlas','Isle'),id:'m'},old=hero()
  const now=[tapped(old),map]
  const next=withChanges(now,[revise(map,{title:'Isle of Bells'}),{...entry('Pins','New'),id:'p'}],[old,map])
  assert.equal(next[0],now[0])
  assert.deepEqual(next.map(r=>r.title),['Mira','Isle of Bells','New'])
})

test('an edit of an older version is laid over the newer one when they touch different things',()=>{
  const old=hero(),now=tapped(old)
  const mine=revise(old,{notes:[{text:'n',at:'2026-01-01',pinned:false}],fields:{...old.fields,purse:9}})
  const row=settle(mine,mine.history[0],now)
  assert.equal(row.fields.hero.current,'22')
  assert.equal(row.fields.purse,9)
  assert.equal(row.notes.length,1)
  assert.deepEqual([row.revision,row.history.length,row.history[0].fields.hero.current],[now.revision+1,2,'22'])
  const {history,...last}=now
  assert.deepEqual(row.history[0],last)
})

test('removed and added keys survive on both sides',()=>{
  const old={...hero(),imageId:'x'},now=revise(old,{fields:{...old.fields,extra:1}})
  const fields={...old.fields}
  delete fields.purse
  const row=settle(revise(old,{fields,imageId:undefined}),old,now)
  assert.deepEqual([row.imageId,row.fields.extra,'purse' in row.fields],[undefined,1,false])
})

test('two different changes of one value are refused, and equal ones are not',()=>{
  const old=hero(),now=revise(old,{body:'Theirs'})
  assert.throws(()=>settle(revise(old,{body:'Mine'}),old,now),/changed while you had it open/)
  assert.throws(()=>settle(entry('Notes','x'),undefined,now),/changed while/)
  assert.equal(settle(revise(old,{body:'Theirs',title:'New'}),old,now).title,'New')
})

test('an entry edited twice in one go is compared with what the editor opened',()=>{
  const old=hero(),twice=revise(revise(old,{body:'a'}),{title:'b'})
  assert.equal(withChanges([old],[twice],[old])[0],twice)
})
