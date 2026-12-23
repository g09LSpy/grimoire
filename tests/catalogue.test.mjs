import test from 'node:test'
import assert from 'node:assert/strict'
import {catalogue,engraving} from '../src/features/maps/catalogue.ts'
import {painted} from '../src/features/maps/painted.ts'
import {searchStamps} from '../src/features/maps/palette.ts'

test('catalogue has stable, distinct, self-contained drawings and metadata',()=>{
  assert.ok(catalogue.length>=2500)
  assert.ok(new Set(catalogue.filter(c=>c.category==='Forests').map(c=>c.family)).size>=60)
  assert.ok(new Set(catalogue.map(c=>c.family)).size>=160)
  assert.equal(new Set(catalogue.map(item=>item.id)).size,catalogue.length)
  const drawings=new Set()
  for(const item of catalogue){
    assert.match(item.id,/^[a-z0-9-]+$/)
    assert.ok(item.tags.length&&item.category&&item.name&&item.version)
    if(item.id.startsWith('art-')){assert.equal(engraving(item.id),'');continue}
    const art=engraving(item.id)
    assert.match(art,/^<g /)
    assert.doesNotMatch(art,/NaN|undefined|<script|href=|onload=/)
    assert.equal(art,engraving(item.id))
    drawings.add(art)
  }
  assert.equal(drawings.size,catalogue.length-painted.reduce((n,p)=>n+p.count,0))
  assert.equal(engraving('__proto__'),'')
})

test('stamp query combines family, tags, category and saved ordering',()=>{
  assert.ok(searchStamps('pine snow','Forests').some(c=>c.id==='fir-01'))
  assert.equal(searchStamps('pine snow','Architecture').length,0)
  assert.ok(searchStamps('FoRt 01','Architecture').some(c=>c.id==='keep-01'))
  assert.deepEqual(searchStamps('','',['missing','mill-01','volcano']).map(c=>c.id),['mill-01','volcano'])
  for(const name of ['dragon','comet','caravel','torch','sarcophagus','pine','seal','hazard','citadel']){
    assert.ok(searchStamps(name,'').some(c=>c.id===name+'-01'))
  }
})
