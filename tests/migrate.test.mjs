import { test } from 'node:test'
import assert from 'node:assert/strict'
import { migrate } from '../src/core/migrate.ts'

const marker = '\n⟡GRIMOIRE⟡'
const picture = 'data:image/jpeg;base64,/9j/2Q=='
const map = { parent: 'World', cols: 32, rows: 20, image: picture, lines: [['Pin', [[1, 2]], 'Castle']] }
const person = { 'Class and levels': 'Fighter 4', Race: 'Elf', STR: 12, image: picture, custom: [1, 'α'] }
const rows = [
  ['Characters', 'Canon', 'Áine', '[[Castle]]' + marker + JSON.stringify(person)],
  ['Atlas', 'DM secret', 'Valley', JSON.stringify(map)],
  ['Prep', 'Proposal', 'Print', 'a' + marker + 'literal'],
  ['Mysteries', 'Custom', '', '  '],
  ['Mysteries', 'Custom', '', '  ']
]

test('all legacy envelopes preserve order, duplicates, custom fields, maps and portraits', async () => {
  for (const source of [rows, { grimoire: 1, data: rows }, { rev: 'now', base: 'then', data: rows }]) {
    let copy
    const raw = '  ' + JSON.stringify(source, null, 2) + '\n'
    const { records, assets } = await migrate(raw, async value => {
      await new Promise(resolve => setTimeout(resolve, 1))
      copy = value
    })
    assert.equal(copy, raw)
    assert.deepEqual(records.map(r => [r.kind, ...r.tags, r.title]), rows.map(r => r.slice(0, 3)))
    assert.equal(new Set(records.map(r => r.id)).size, rows.length)
    for (const r of records) {
      assert.equal(r.ownerId, 'dm')
      assert.equal(r.role, 'dm')
      assert.equal(r.revision, 1)
      assert.ok(Number.isFinite(Date.parse(r.updatedAt)))
      assert.deepEqual(r.notes, [])
    }
    const [hero, atlas, prep, custom] = records
    assert.equal(hero.body, '[[Castle]]')
    assert.deepEqual({ ...hero.fields, image: picture }, { ...person, Species: 'Elf' })
    assert.ok(hero.review.length)
    assert.deepEqual({ ...atlas.fields, image: picture }, map)
    assert.equal(prep.body, rows[2][3])
    assert.equal(custom.body, '  ')
    assert.ok(!JSON.stringify(records).includes('base64'))
    for (const record of [hero, atlas]) {
      const { blob } = assets.find(a => a.id === record.imageId)
      assert.equal(blob.type, 'image/jpeg')
      assert.deepEqual([...new Uint8Array(await blob.arrayBuffer())], [255, 216, 255, 217])
    }
  }
})

test('backup failure aborts before any conversion', async () => {
  await assert.rejects(migrate('broken', async () => { throw Error('quota') }), /quota/)
})

test('reject invalid documents, future versions and malformed geometry atomically', async () => {
  for (const source of [null, {}, { grimoire: 2, data: rows }, [...rows, ['bad']],
    ...[{ cols: 0 }, { lines: [['Pin', [[100000, 0]]]] }, { image: 'data:text/html;base64,QQ==' }]
      .map(change => [...rows, ['Atlas', 'Canon', 'Bad', JSON.stringify({ ...map, ...change })]])]) {
    await assert.rejects(migrate(JSON.stringify(source), async () => {}))
  }
})

test('existing species and narrative with literal separators survive untouched', async () => {
  const body = 'a' + marker + 'b'
  const fields = { Species: 'Custom', Race: 'Elf' }
  const { records: [r] } = await migrate(JSON.stringify([
    ['Characters', 'Canon', 'C', body + marker + JSON.stringify(fields)]
  ]), async () => {})
  assert.equal(r.body, body)
  assert.deepEqual(r.fields, fields)
})
