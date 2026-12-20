import {test} from 'node:test'
import assert from 'node:assert/strict'
import {budget, recap, validateLinks} from '../src/features/campaign/engine.ts'
import {entry,markdown} from '../src/core/journal.ts'
import {readFileSync} from 'node:fs'

test('2024 encounter budget matches local SRD for every level',()=>{
  const table=JSON.parse(readFileSync('src/data/rules/tables.json')).find(r=>r.id.includes('xp-budget-partys-level'))
  const rows=table.body.split('\n').slice(2)
  assert.equal(rows.length,20)
  for(const s of rows){
    const [level,...xp]=s.replaceAll(',','').split('|').slice(1,-1).map(Number)
    assert.deepEqual(budget(String(level)),xp)
  }
  assert.deepEqual(budget('1, 1, 2'),[200,300,400])
  for(const bad of ['0','21','2.3','1,,2','x'])assert.throws(()=>budget(bad))
})
test('links preserve renamed records and reject circular parenthood',()=>{
  const a=entry('Places','A'),b=entry('Places','B')
  a.fields.relations=[{role:'Parent',id:b.id}]
  b.title='new'
  assert.doesNotThrow(()=>validateLinks(a,a.fields.relations,[a,b]))
  assert.throws(()=>validateLinks(b,[{role:'Parent',id:a.id}],[a,b]))
})
test('recap preserves chronology and renders tables without HTML injection',()=>{
  assert.equal(recap('First\n\nLast'),'• First\n• Last')
  const s=markdown('| A | B |\n| --- | --- |\n| <img> | c |')
  assert.match(s,/<table>/)
  assert.doesNotMatch(s,/<img>/)
})
