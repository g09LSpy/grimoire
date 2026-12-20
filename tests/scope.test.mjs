import test from 'node:test'
import assert from 'node:assert/strict'
import {entry} from '../src/core/journal.ts'
import {project,merge} from '../src/core/scope.ts'
import {exportPack,importPack} from '../src/packs/pack.ts'
test('legacy records, history attachments and opaque links stay with first campaign across edits and pack roundtrip',async()=>{
 const a=entry('Campaign','A'),b=entry('Campaign','B')
 const m=entry('Atlas','Old','',{opaque:{link:a.id}})
 const v={records:[a,m],assets:[],version:4}
 const full=merge(v,a.id,[...v.records,b],[])
 assert.deepEqual(project(full,b.id).records,[{...b,campaignId:b.id}])
 const n={...entry('Notes','Secret'),imageId:'im'}
 const both=merge(full,b.id,[b,n],[{id:'im',blob:new Blob(['demo'],{type:'image/png'})}])
 assert.equal(project(both,a.id).assets.length,0)
 const copy=await importPack(await exportPack(both))
 assert.deepEqual(project(copy,a.id).records[1].fields,m.fields)
 assert.equal(project(copy,b.id).assets.length,1)
 assert.throws(()=>merge(both,a.id,[a,m,n],[]))
})
