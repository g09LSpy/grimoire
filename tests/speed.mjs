// How long the DM waits for a search. `npm test` runs this file by itself, after the others,
// because their load would be measured too.
import test from 'node:test'
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {buildIndex,entry} from '../src/core/journal.ts'
import {lookup,textOf} from '../src/features/library/catalog.ts'
import {custom} from '../src/features/library/data.ts'
import {store} from '../src/homebrew/convert.ts'
import {samples} from './homebrew-samples.mjs'

const note=text=>({text,at:'2026-03-01T10:00:00Z',pinned:true})
const reference=async path=>new Response(await readFile(new URL('../src/data'+path,import.meta.url)))
const record=type=>{
  const {title,brew}=samples[type],saved=store(undefined,title,brew)
  return entry(saved.kind,title,saved.body,saved.fields)
}

test('indexed private-note search across 10,000 entries takes under 100 ms', t => {
  const rows = Array.from({ length: 10_000 }, (_, i) => ({
    ...entry('Places', 'Tower ' + i, 'A ruined keep above the river.'),
    notes: [note(i === 9999 ? 'Hidden passage' : 'Blocked passage')]
  }))
  const search = buildIndex(rows)
  // Measure full scans separately from index construction. Use the median to
  // avoid failing on a single GC pause or scheduler interruption in CI.
  const samples = []
  for (let i = 0; i < 9; i++) {
    const start = performance.now()
    const hits = search('tower passage hidden')
    samples.push(performance.now() - start)
    assert.deepEqual(hits, [rows.at(-1)])
  }
  const median = samples.sort((a, b) => a - b)[4]
  t.diagnostic('Median search time: ' + median.toFixed(2) + ' ms')
  assert.ok(median < 100)
  assert.deepEqual(search('tower'), rows.slice(0, 60))
})

test('search stays under 100 ms with 10,000 homebrew records',async t=>{
  t.mock.method(globalThis,'fetch',reference)
  const base=record('monster')
  // Entries with a text of their own, as new objects like those a vault read returns: nothing is prepared yet.
  const vault=run=>JSON.parse(JSON.stringify(
    Array.from({length:10000},(_,i)=>({...base,id:'m'+i,title:'Lurker '+i,body:base.body+run+'.'+i}))))
  const time=async(q,rows)=>{
    const start=performance.now()
    await lookup(q,rows)
    return performance.now()-start
  }
  const median=times=>[...times].sort((a,b)=>a-b)[times.length>>1]
  const report=(name,times)=>t.diagnostic(name+', ms: '+times.map(x=>x.toFixed(1)).join(', '))
  const judge=(name,times)=>{
    report(name,times)
    assert.ok(median(times)<100,name+' '+JSON.stringify(times))
  }
  // Loading the rule files happens once per start and depends on the disk, so it is reported, not judged.
  report('first search of all, rule files included',[await time('lurker 1',vault('a'))])
  // What the first search in a loaded vault really costs, preparing 10,000 texts included.
  const first=[]
  for(let i=0;i<5;i++)first.push(await time('lurker 9999',vault('b'+i)))
  judge('first search in a fresh vault',first)
  const rows=vault('c')
  await lookup('warm up',rows)
  for(const q of ['lurker 9999','poison','l','no such words']){
    const times=[]
    for(let i=0;i<5;i++)times.push(await time(q,rows))
    judge('then "'+q+'"',times)
  }
  assert.equal(custom(rows[5]),custom(rows[5]))
  assert.equal(textOf(custom(rows[5])),textOf(custom(rows[5])))
})
