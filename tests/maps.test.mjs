import 'fake-indexeddb/auto'
import test from 'node:test'
import assert from 'node:assert/strict'
import { migrate } from '../src/core/migrate.ts'
import { entry, revise, buildIndex } from '../src/core/journal.ts'
import { readVault, writeVault, backups, backupRaw, getRaw, restore } from '../src/sync/vault.ts'
import { generate, houses } from '../src/data/maps.ts'
import { blank, chartOf, levels, route } from '../src/features/maps/model.ts'
import { render } from '../src/features/maps/render.ts'

test('legacy map, attachment and pin survive editing, snapshot restore and rollback',async()=>{
  const legacy={rows:8,cols:10,parent:'Vale',image:'data:image/png;base64,YQ==',lines:[['Pin',[[128,64]],'Hollow',64]]}
  const raw=JSON.stringify([['Atlas','Canon','Vale',JSON.stringify({rows:8,cols:10,lines:[]})],
    ['Atlas','Secret','Lake',JSON.stringify(legacy)]])
  const {records,assets}=await migrate(raw,backupRaw)
  const [{id}]=await backups()
  assert.equal(await getRaw(id),raw)
  const version=await writeVault({records,assets,version:0})
  const [parent,child]=records
  const chart=chartOf(child,records)
  assert.equal(chart.parent,parent.id)
  assert.deepEqual(chart.shapes[0].points,[[2,1]])
  assert.doesNotMatch(render(chart,false),/Hollow/)
  chart.shapes[0].note='Thistle cache'
  const updated=revise(child,{fields:{...child.fields,chart}})
  assert.deepEqual(buildIndex([updated])('thistle'),[updated])
  const saved=await writeVault({records:[parent,updated],assets,version})
  assert.deepEqual((await readVault()).records[1],updated)
  await restore('snapshot:'+version,saved)
  const old=await readVault()
  assert.deepEqual(old.records,records)
  assert.equal(await old.assets[0].blob.text(),'a')
  await restore('snapshot:'+saved,old.version)
  assert.deepEqual((await readVault()).records[1],updated)
  assert.equal(await getRaw(id),raw)
})

test('seeded maps produce editable, repeatable, bounded geometry and keyed rooms',()=>{
  for(const kind of ['Continent','City','Town','Dungeon']){
    for(const [cols,rows] of [[16,16],[40,24],[128,16],[16,128]]){
      const create=seed=>generate(kind,seed,cols,rows)
      const shapes=create('reed')
      assert.deepEqual(shapes,create('reed'))
      assert.notDeepEqual(shapes.map(s=>s.points),create('oak').map(s=>s.points))
      const chart={...blank(),cols,rows,shapes}
      assert.deepEqual(chartOf(entry('Atlas','New','',{chart}),[]),chart)
      for(const s of shapes)for(const [x,y] of s.points) assert.ok(x>=0&&x<=cols&&y>=0&&y<=rows)
      if(kind==='Dungeon'){
        const count=k=>shapes.filter(s=>s.kind===k).length
        assert.equal(count('corridor'),count('room')-1)
        assert.equal(count('room'),count('pin'))
        for(const pin of shapes.filter(s=>s.kind==='pin'))
          assert.match(pin.note,/Encounter: .+\nTrap: .+\nTreasure: .+/)
        assert.doesNotMatch(render(chart,false),/Encounter:|Treasure:|glyph-trap|glyph-secret/)
      }
    }
  }
  assert.throws(()=>generate('Town','seed',4,4),RangeError)
  const homes=houses([[1,4],[12,4]])
  assert.ok(houses(Array.from({length:12},(_,i)=>[i+1,4])).length>5)
  assert.ok(homes.length>1&&homes.every(s=>s.kind==='house'))
})

test('public SVG excludes DM marks, links, notes and IDs and escapes public text',()=>{
  const chart=blank()
  const points=[[2,2],[5,4]]
  chart.shapes=['pin','region','party','fog','reveal','secret','trap','city'].map(kind=>({
    kind,id:'private-'+kind,points,label:'private-'+kind,dm:kind==='city'
  }))
  chart.shapes.push({kind:'label',id:'internal',points,label:'<script>&',note:'private-note',link:'private-map'})
  const result=render(chart,false)
  assert.doesNotMatch(result,/private-|internal|data-id|<script>|glyph-city|id="veil"/)
  assert.match(result,/&lt;script&gt;&amp;/)
  assert.match(render(chart),/private-city/)
  const validate=shapes=>chartOf(entry('Atlas','Bad','',{chart:{...chart,shapes}}),[])
  const mark={kind:'city',id:'one',points}
  assert.throws(()=>validate([mark,mark]))
  for(const bad of [{points:[[Infinity,1]]},{image:'https://example.invalid'},{size:'1" onclick="x'},{kind:'script'}])
    assert.throws(()=>validate([{...mark,...bad}]))
})

test('route follows bends, converts scale and applies pace multipliers',()=>{
  for(const level of levels) assert.ok(blank(level).scale>0)
  for(const [unit,scale] of Object.entries({mi:1,km:1.609344,m:1609.344,ft:5280})){
    const r=route([[0,0],[3,0],[3,4]],{...blank(),unit,scale},2,.5)
    assert.equal(r.distance,7*scale)
    assert.ok(Math.abs(r.hours-7)<1e-8)
  }
})
