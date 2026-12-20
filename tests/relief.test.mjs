import test from 'node:test'
import assert from 'node:assert/strict'
import {catalogue,reliefFamilies} from '../src/features/maps/catalogue.ts'
import {searchStamps} from '../src/features/maps/palette.ts'
import {distribute,scatter,swath,stackRelief} from '../src/features/maps/studio.ts'
import {natureBrushes} from '../src/features/maps/nature.ts'
import {render} from '../src/features/maps/render.ts'
import {blank,deserializeChart,serializeChart} from '../src/features/maps/model.ts'
import {compose,preset} from '../src/features/maps/scenes.ts'

test('relief families have eight individually searchable variants',()=>{
  assert.equal(reliefFamilies.length,30)
  for(const name of reliefFamilies){
    const members=catalogue.filter(c=>c.category==='Relief'&&c.family===name)
    assert.equal(members.length,8)
    for(const c of members)assert.equal(searchStamps(c.id,'Relief')[0].id,c.id)
  }
  assert.ok(searchStamps('mountains','Relief').some(c=>c.family==='granite'))
})
test('diagonals, subcell spacing and stroke sampling are stable',()=>{
  const ends=[[0,0],[3,4]]
  assert.deepEqual(distribute(ends,'Line',.5),distribute([ends[0],[1,8],ends[1]],'Line',.5))
  const a=distribute(ends,'Trail',.25)
  const b=distribute([[0,0],[0,0],[.6,.8],[1.8,2.4],[3,4]],'Trail',.25)
  assert.equal(a.length,21)
  assert.ok(a.every(([x,y],j)=>Math.hypot(x-b[j][0],y-b[j][1])<1e-8))
  const mark={kind:'motif',id:'',asset:'relief-taiga-01',points:[],angle:4}
  const stamps=scatter(mark,a,.5,'row',()=>'',{upright:true,variants:['a','b','c'],sizeJitter:.23})
  assert.ok(stamps.every((s,i)=>s.angle===4&&s.size>=.77&&s.size<=1.23&&(!i||s.asset!==stamps[i-1].asset)))
  assert.deepEqual(scatter(mark,[[1.5,.4]],1,'row',()=>'',{spread:4})[0].points,[[1.5,.4]])
})
test('a broad brush tapers at the edges without duplicating a retraced row',()=>{
  const {points,scales}=swath([[0,0],[5,4],[0,0]],.43,1.8)
  assert.equal(points.length,new Set(points.map(String)).size)
  assert.ok(points.length>90&&scales.some(s=>s<.7)&&scales.some(s=>s===1))
  assert.ok(swath([[0,0],[200,100]],.1,5).points.length<=500)
  assert.ok(swath([[1,1]],.4,1).points.length>6)
})
test('adjacent relief strokes interleave by foot without crossing layers or other art',()=>{
  const tree=(y,layer='1')=>({kind:'motif',id:String(y),asset:'relief-taiga-02',points:[[0,y]],layer})
  const a=tree(5),b=tree(2),c=tree(3),other=tree(0,'2')
  assert.deepEqual(stackRelief([a,b],[c]),[a,b,c])
  assert.deepEqual(stackRelief([a],[b,c]),[b,c,a])
  assert.deepEqual(stackRelief([a],[other]),[a,other])
})
test('nature brush plates and soft edges survive roundtrip and private-free SVG export',()=>{
  const names=Object.keys(natureBrushes)
  assert.equal(names.length,12)
  const chart={...blank(),shapes:names.map((texture,i)=>({kind:'paint',id:'p'+i,texture,weight:1.2,
    points:[[1,i],[3.1,i+1]],hardness:0,textureAngle:30,textureScale:2,gradient:'#674921'}))}
  const svg=render(chart,false)
  assert.doesNotMatch(svg,/NaN|undefined|stroke-width="-|href="#@/)
  assert.equal(render(deserializeChart(serializeChart(chart)),false),svg)
  for(const name of names)assert.ok(svg.includes('tile-'+name.replaceAll(' ','')))
})
test('valley relief remains editable at different map dimensions',()=>{
  for(const [cols,rows] of [[16,16],[32,48],[128,64]]){
    const chart=compose({...preset(24),cols,rows},24,true)
    assert.ok(chart.shapes.some(s=>s.kind==='paint')&&chart.shapes.some(s=>s.asset?.startsWith('relief-')))
    assert.equal(new Set(chart.shapes.map(s=>s.id)).size,chart.shapes.length)
  }
})
