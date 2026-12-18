import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { expected, validate } from '../src/data/schema.ts'

const raw = file => readFileSync(new URL('../src/data/rules/' + file, import.meta.url), 'utf8').replace(/\r\n/g, '\n')
const read = id => JSON.parse(raw(id + '.json'))
test('SRD 5.2.1 metadata, attribution, category counts, integrity and record schemas', () => {
  const idx = read('index')
  assert.equal(idx.version, '5.2.1')
  assert.match(idx.attribution, /Wizards of the Coast LLC.*creativecommons.org\/licenses\/by\/4.0\/legalcode/)
  assert.deepEqual(idx.categories.map(c => c.id), Object.keys(expected))
  for (const {id, file, count, sha256} of idx.categories) {
    assert.equal(file, id + '.json')
    assert.equal(createHash('sha256').update(raw(file)).digest('hex'), sha256)
    assert.equal(count, expected[id])
    validate(id, read(id))
  }
})
test('2024 background benefits, mastery, initiatives, spells and malformed entries', () => {
  const get = (k,t) => read(k).find(x => x.title === t)
  assert.equal(get('backgrounds','Criminal').feat, 'Alert')
  assert.equal(get('equipment','Dagger').stats.Mastery, 'Nick')
  assert.equal(get('monsters','Goblin Boss').initiative, 2)
  assert.equal(get('spells','Fireball').level, 3)
  assert.ok(get('spells','Detect Magic').ritual)
  assert.ok(get('spells','Detect Magic').concentration)
  const spells = read('spells')
  spells[0].level = 10
  assert.throws(() => validate('spells', spells), /Invalid spell/)
  const monsters = read('monsters')
  monsters[0] = monsters[1]
  assert.throws(() => validate('monsters', monsters), /Invalid entry/)
})
