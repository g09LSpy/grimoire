import test from 'node:test'
import assert from 'node:assert/strict'
import {timeline} from '../src/features/maps/timeline.ts'
import {toolRegistry} from '../src/features/maps/tools.ts'
import {blank,serializeChart,deserializeChart,kinds} from '../src/features/maps/model.ts'
test('undo 200 edits, restore a checkpoint and discard a redo branch',()=>{
 const history=timeline(blank())
 for(let i=1;i<=200;i++)history.apply({scale:i},'Set scale')
 assert.equal(history.go(0).scale,100)
 const scene=serializeChart(history.go(42))
 assert.equal(history.go(200).scale,200)
 history.go(5)
 history.apply(deserializeChart(scene),'Restore checkpoint')
 assert.equal(history.value.scale,42)
 assert.equal(history.labels().length,7)
 assert.equal(history.go(200).scale,42)
 assert.equal(history.go(5).scale,5)
})
test('every mark has a registered tool and duplicate IDs are rejected',()=>{
 const tools=toolRegistry()
 for(const kind of kinds)assert.ok(tools.get(kind))
 assert.throws(()=>tools.register(tools.get('river')))
})
test('looking at another floor is no step, and keeps what can be undone and redone',()=>{
 const history=timeline({...blank(),floors:[0,1]})
 history.apply({scale:5},'Set scale')
 assert.equal(history.visit(1).floor,1)
 assert.equal(history.cursor,1);assert.equal(history.labels().length,2)
 assert.deepEqual([history.go(0).scale,history.value.floor],[100,1])
 history.visit(0)
 assert.deepEqual([history.go(1).scale,history.value.floor],[5,0])
})
