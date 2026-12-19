import test from 'node:test'
import assert from 'node:assert/strict'
import {catalogue,engraving} from '../src/features/maps/catalogue.ts'
import {searchStamps} from '../src/features/maps/palette.ts'

test('catalogue has stable, distinct, self-contained drawings and metadata',()=>{
  assert.ok(catalogue.length>=576)
  assert.equal(new Set(catalogue.map(item=>item.id)).size,catalogue.length)
  const drawings=new Set()
  for(const item of catalogue){
    assert.match(item.id,/^[a-z0-9-]+$/)
    assert.ok(item.tags.length&&item.category&&item.name&&item.version)
    const art=engraving(item.id)
    assert.match(art,/^<g /)
    assert.doesNotMatch(art,/NaN|undefined|<script|href=|onload=/)
    assert.equal(art,engraving(item.id))
    drawings.add(art)
  }
  assert.equal(drawings.size,catalogue.length)
  assert.equal(engraving('__proto__'),'')
})

test('stamp query combines family, tags, category and saved ordering',()=>{
  assert.ok(searchStamps('pine snow','Forests').some(c=>c.id==='fir-01'))
  assert.equal(searchStamps('pine snow','Architecture').length,0)
  assert.ok(searchStamps('FoRt 01','Architecture').some(c=>c.id==='keep-01'))
  assert.deepEqual(searchStamps('','',['missing','mill-01','volcano']).map(c=>c.id),['mill-01','volcano'])
})
