import {plate} from './styles-scene.mjs'
import {render} from '../src/features/maps/render.ts'
import {tableView} from '../src/features/maps/table.ts'
import {writeFileSync} from 'node:fs'
import assert from 'node:assert/strict'
const chart=plate('watercolour',0)
chart.shapes.push({kind:'pin',id:'secret',points:[[5,4]],dm:true,label:'Hidden gate'},
 {kind:'fog',points:[[0,0],[4,2]],id:'haze'},
 {kind:'token',id:'scout',points:[[7,5]],size:1})
const preview=tableView(chart)
const svg=render(preview,true)
assert.match(svg,/mask="url\(#veil\)" opacity="1"/)
assert.doesNotMatch(svg,/Hidden gate|NaN|undefined/)
assert.ok(preview.shapes.some(s=>s.kind==='fog'))
if(process.argv[2])writeFileSync(process.argv[2],svg.replace('width="512" height="320"','width="1024" height="640"'))
