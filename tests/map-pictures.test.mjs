import {childFromSelection} from '../src/features/maps/detail.ts'
import {pack,unpack} from '../src/features/maps/bundle.ts'
import {legendArt} from '../src/features/maps/table.ts'
import test from 'node:test'
import assert from 'node:assert/strict'
import {blank,migrateChart,serializeChart} from '../src/features/maps/model.ts'
import {dress,familyOf,isGround,keep,picture,ready,withPictures} from '../src/features/maps/pictures.ts'
import {grounds,painted} from '../src/features/maps/painted.ts'
import {catalogue} from '../src/features/maps/catalogue.ts'
import {textures,brush} from '../src/features/maps/terrain.ts'
import {tipFor,tips} from '../src/features/maps/tips.ts'
import {render} from '../src/features/maps/render.ts'
import {bounds} from '../src/features/maps/geometry.ts'

const dot='data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRZkAAAAASUVORK5CYII='
const stroke=(extra={})=>({id:'a',kind:'paint',points:[[3,3],[6,4],[9,3]],weight:2,color:'#7f9a4b',...extra})

test('painted stamps and grounds are saved next to something every earlier version can draw',()=>{
  const known=new Set(catalogue.filter(c=>!c.id.startsWith('art-')).map(c=>c.id))
  for(const p of painted){
    assert.ok(known.has(p.engraving),p.name)
    const s=dress({id:'m',kind:'motif',points:[[1,1]],asset:'art-'+p.name+'-1'})
    assert.deepEqual([s.asset,s.art],[p.engraving,p.name+'-1'])
  }
  for(const [id,g] of Object.entries(grounds)){
    assert.ok(textures.includes(g.texture),id)
    const s=dress(stroke({texture:'art-'+id}))
    assert.deepEqual([s.texture,s.skin],[g.texture,id])
  }
  assert.equal(familyOf('oak-9'),undefined)
  assert.equal(familyOf('__proto__-1'),undefined)
  assert.equal(isGround('constructor'),false)
  const plain=stroke()
  assert.equal(dress(plain),plain)
})

test('a map carries exactly the own pictures that it uses and reads them back',()=>{
  const id=keep(dot)
  assert.equal(keep(dot),id)
  assert.equal(picture(id),dot)
  assert.throws(()=>keep('https://example.invalid/a.png'))
  assert.throws(()=>keep('data:image/svg+xml;base64,PHN2Zy8+'))
  const chart=withPictures({...blank(),shapes:[{id:'s',kind:'custom',points:[[2,2]],art:id},stroke({skin:id})]})
  assert.deepEqual(chart.pictures,{[id]:dot})
  assert.equal(withPictures(chart),chart)
  assert.equal(withPictures({...chart,shapes:[]}).pictures,undefined)
  const back=migrateChart(JSON.parse(serializeChart(chart)))
  assert.deepEqual(back.pictures,chart.pictures)
  const svg=render(back)
  // Once for each use as a stamp or ground, never as a link to a file or a site.
  assert.ok(svg.includes(dot))
  assert.doesNotMatch(svg,/href="(?!data:|#)/)
})

test('a map with a picture that is not a picture is refused',()=>{
  const chart={...blank(),shapes:[]}
  for(const pictures of [{'own-1':'https://example.invalid/a.png'},{'own-1':'data:image/svg+xml;base64,PHN2Zy8+'},{'a"b':dot},[dot],'x',null])
    assert.throws(()=>migrateChart({...chart,pictures}),JSON.stringify(pictures))
  for(const extra of [{skin:'../x'},{art:'"><script>'},{tip:4}])assert.throws(()=>migrateChart({...chart,shapes:[stroke(extra)]}))
})

test('an unknown tip or picture from a later version still draws',()=>{
  const chart=migrateChart({...blank(),shapes:[stroke({tip:'stardust',skin:'moon'}),{id:'m',kind:'motif',points:[[1,1]],asset:painted[0].engraving,art:'griffin-1'}]})
  assert.equal(ready(chart.shapes),undefined)
  assert.match(render(chart),/<path/)
})

test('every tip draws lines and taps inside its box, the same way each time',()=>{
  for(const {id} of tips)for(const points of [stroke().points,[[5,5]]]){
    const s=stroke({tip:id,points}),defs=new Map(),art=brush(s,defs,false)
    assert.ok(art.length>20,id)
    assert.doesNotMatch(art+[...defs.values()].join(''),/NaN|undefined|Infinity/,id)
    assert.equal(brush(s,new Map(),false),art)
    const [l,t,r,b]=bounds(s)
    for(const [,x,y] of art.matchAll(/[ML](-?[\d.]+)[ ,](-?[\d.]+)/g))assert.ok(+x>=l&&+x<=r&&+y>=t&&+y<=b,`${id} leaves its box at ${x} ${y}`)
  }
  assert.equal(tipFor('leaves','coast'),undefined)
  assert.equal(tipFor('wash','erase'),undefined)
  assert.equal(tipFor('rough','cutout'),'rough')
  assert.equal(tipFor('nonsense','paint'),undefined)
})

test('a child map and an archive take the own pictures along',async()=>{
  const id=keep(dot),shapes=[{id:'b',kind:'biome',points:[[1,1],[20,1],[20,20],[1,20]],texture:'Plain',skin:id}]
  const parent=withPictures({...blank(),shapes})
  const child=childFromSelection(parent,[parent.shapes[0]],'Continent','p')
  assert.deepEqual(child.pictures,{[id]:dot})
  // A map that lost its copy gets it back from what is known while the app runs.
  assert.deepEqual((await unpack(await pack({...blank(),shapes}))).pictures,{[id]:dot})
})
test('a map cannot replace the art of the app or a picture that is in use',()=>{
  const id=keep(dot),other=dot.replace('AAAAC0','AAAAD0')
  migrateChart({...blank(),pictures:{[id]:other,'oak-1':dot}})
  assert.equal(picture(id),dot)
  assert.equal(picture('oak-1'),undefined)
})
test('the key names painted stamps by kind and keeps names given before',()=>{
  const shapes=[1,2].map(n=>({id:'o'+n,kind:'motif',asset:'plate-old-oak',art:'oak-'+n,points:[[n*4,4]]}))
  const text=svg=>[...svg.matchAll(/<text[^>]*>([^<]*)/g)].map(m=>m[1])
  assert.ok(text(legendArt({...blank(),legend:true,shapes})).filter(t=>t==='Oak').length===1)
  assert.ok(text(legendArt({...blank(),legend:true,shapes,legendNames:{'plate-old-oak':'Old forest'}})).includes('Old forest'))
})
test('hundreds of heavy strokes stay light',()=>{
  const line=Array.from({length:20},(_,i)=>[1+i,5+Math.sin(i)])
  for(const tip of ['spray','leaves','pebbles','bristle','nib']){
    const s=stroke({tip,points:line}),first=brush(s,new Map(),false)
    assert.ok(first.length<60_000,tip+' '+first.length)
    const start=performance.now()
    for(let i=0;i<2000;i++)brush(s,new Map(),false)
    assert.ok(performance.now()-start<200,tip)
  }
})
