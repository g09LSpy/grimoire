import { test } from 'node:test'
import assert from 'node:assert/strict'
import { buildIndex, entry, escape, markdown, revise, splitNotes } from '../src/core/journal.ts'

const note = text => ({ text, at: '2026-03-01T10:00:00Z', pinned: true })
test('imported metadata cannot override string coercion',()=>{
  assert.equal(escape({toString:0}),'{'+'&quot;toString&quot;:0}')
})

test('splitNotes preserves preamble, paragraph breaks, links and repeated headings', () => {
  const rows = splitNotes([
    '', 'Prologue', '# Session 12', 'Meet [[Rowan]].', '', 'At noon.',
    '## NPC: Rowan', 'Courier', 'Person - Rowan', 'A different courier',
    'Location – Bridge', 'Place: Marsh', 'Quest — Recover the key',
    'Arc: Winter', 'scene: Ambush', '### Rumours', 'The river froze.'
  ].join('\r\n'))
  assert.deepEqual(rows.map(r => [r.kind, r.title, r.body]), [
    ['Notes', 'Campaign notes', 'Prologue'],
    ['Sessions', 'Session 12', 'Meet [[Rowan]].\n\nAt noon.'],
    ['NPCs', 'Rowan', 'Courier'],
    ['NPCs', 'Rowan', 'A different courier'],
    ['Places', 'Bridge', ''],
    ['Places', 'Marsh', ''],
    ['Quests', 'Recover the key', ''],
    ['Arcs', 'Winter', ''],
    ['Scenes', 'Ambush', ''],
    ['Notes', 'Rumours', 'The river froze.']
  ])
  assert.equal(new Set(rows.map(r => r.id)).size, rows.length)
  assert.deepEqual(splitNotes(' \r\n\t'), [])
})

test('search combines terms across private notes, fields, tags and prose on the same record', () => {
  const courier = entry('NPCs', 'Rowan', 'Crossed the river', { faction: 'Lanterns' })
  courier.tags.push('ally')
  courier.notes.push(note('Secret identity'), note('Brass key'))
  const bridge = entry('Places', 'Bridge', 'Rowan crossed the river')
  const search = buildIndex([bridge, courier])
  assert.deepEqual(search('  ROWAN\tally lanterns  river NPCs brass secret '), [courier])
  assert.deepEqual(search('bridge brass'), [])
  assert.deepEqual(search('river', 1), [bridge])
  assert.deepEqual(search('river', 0), [])
})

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

test('Markdown renders supported formatting while escaping HTML and wiki-link attributes', () => {
  assert.equal(escape(`<&"'>`), '&lt;&amp;&quot;&#39;&gt;')
  assert.equal(markdown('# **Winter**\n> *Cold*\n- `frost`'),
    '<h4><strong>Winter</strong></h4>\n<blockquote><em>Cold</em></blockquote>\n• <code>frost</code>')
  assert.equal(markdown('<img src=x onerror=alert(1)> [open](javascript:alert(1))'),
    '&lt;img src=x onerror=alert(1)&gt; [open](javascript:alert(1))')
  const label = 'A &amp; B&quot; onclick=&quot;alert(1)'
  assert.equal(markdown('[[A & B" onclick="alert(1)]]'),
    `<button type="button" data-link="${label}">${label}</button>`)
})

test('restoring an earlier snapshot creates a new revision with the original identity', () => {
  const original = entry('NPCs', 'Rowan', 'Missing', { hp: 6 })
  original.tags.push('ally')
  original.notes.push(note('In hiding'))
  const before = structuredClone(original)
  const changed = revise(original, { body: 'Found', fields: { hp: 4 }, notes: [] })
  assert.deepEqual(original, before)
  assert.deepEqual(changed.history, [before])
  assert.equal(changed.revision, 2)
  const restored = revise(changed, { ...changed.history[0], id: 'foreign' })
  assert.equal(restored.id, original.id)
  assert.equal(restored.revision, 3)
  assert.equal(restored.ownerId, 'dm')
  assert.equal(restored.role, 'dm')
  assert.equal(restored.body, before.body)
  assert.deepEqual(restored.fields, before.fields)
  assert.deepEqual(restored.notes, before.notes)
  assert.deepEqual(restored.tags, before.tags)
  assert.deepEqual(restored.history.map(r => r.body), ['Found', 'Missing'])
})

test('history retains the last 12 snapshots newest first without recursive copies', () => {
  let row = entry('Quests', 'Recover the key')
  for (let i = 1; i <= 15; i++) row = revise(row, { body: 'Update ' + i })
  assert.equal(row.revision, 16)
  assert.deepEqual(row.history.map(r => r.revision), [15, 14, 13, 12, 11, 10, 9, 8, 7, 6, 5, 4])
  assert.ok(row.history.every(r => !('history' in r)))
})

test('underscore emphasis renders and leaves names with underscores alone',()=>{
  assert.equal(markdown('_Huge Dragon, Chaotic Evil_'),'<em>Huge Dragon, Chaotic Evil</em>')
  assert.equal(markdown('**_Multiattack._** Two hits. _Hit:_ 13'),'<strong><em>Multiattack.</em></strong> Two hits. <em>Hit:</em> 13')
  assert.equal(markdown('map_of_the_vale and ____'),'map_of_the_vale and ____')
  assert.equal(markdown('_<b>_'),'<em>&lt;b&gt;</em>')
})
