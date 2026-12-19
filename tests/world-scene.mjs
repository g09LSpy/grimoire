// node tests/world-scene.mjs [output.svg]
import assert from 'node:assert/strict'
import {writeFileSync} from 'node:fs'
import {blank,chartOf} from '../src/features/maps/model.ts'
import {render} from '../src/features/maps/render.ts'
import {frames} from '../src/features/maps/linework.ts'
import {world} from '../src/features/maps/world.ts'

const settings={land:43,sea:50,continents:3,roughness:62,temperature:55,rain:65}
export function atlas(seed='Tideglass'){
  const chart={...blank('World'),cols:60,rows:40,compass:true,rose:11,scaleBar:true,
    mapHeading:'The Tideglass Atlas',frame:frames[12],ocean:true,background:'#86bcb9',styleId:'watercolour'}
  const {shapes,elevation}=world(chart,seed,settings)
  assert.ok(elevation.length>0&&elevation.every(Number.isFinite))
  assert.ok(shapes.length>25)
  assert.equal(new Set(shapes.map(s=>s.id)).size,shapes.length)
  return chartOf({fields:{chart:{...chart,shapes,elevation}}},[])
}

const map=atlas()
const svg=render(map,false)
assert.equal(svg,render(atlas(),false))
assert.notDeepEqual(map.elevation,atlas('Northwind').elevation)
assert.doesNotMatch(svg,/data-id=|NaN|undefined/)
assert.match(svg,/The Tideglass Atlas/)
if(process.argv[2])writeFileSync(process.argv[2],svg)
