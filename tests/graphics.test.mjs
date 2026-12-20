import test from 'node:test'
import assert from 'node:assert/strict'
import {printGlyph,editions} from '../src/features/maps/plates.ts'
import {catalogue,engraving} from '../src/features/maps/catalogue.ts'
import {hitShape} from '../src/features/maps/canvas.ts'
import {simplifyView} from '../src/features/maps/detail.ts'
import {bounds} from '../src/features/maps/geometry.ts'
import {blank,migrateChart} from '../src/features/maps/model.ts'
import {render} from '../src/features/maps/render.ts'

test('illustrated editions change silhouettes and keep every plate selectable',()=>{
  const geometry=svg=>svg.replace(/#[a-f0-9]{6}/gi,'')
  const plates=catalogue.filter(a=>a.category==='Illustrations')
  assert.equal(plates.length,18)
  assert.equal(new Set(plates.map(a=>geometry(engraving(a.id)))).size,18)
  const scene={...blank(),shapes:plates.map(a=>({id:a.id,kind:'motif',points:[[12,10]],asset:a.id}))}
  const before=JSON.stringify(scene)
  for(const styleId of editions){
    const svg=render(migrateChart({...scene,styleId}),false)
    for(const a of plates)assert.ok(svg.includes('glyph-'+a.id))
    assert.doesNotMatch(svg,/NaN|undefined|Infinity/)
  }
  assert.notEqual(geometry(printGlyph('castle','village')),geometry(printGlyph('castle','regional')))
  assert.notEqual(geometry(printGlyph('mountain','regional')),geometry(printGlyph('mountain','world')))
  assert.equal(before,JSON.stringify(scene))
})
test('low zoom keeps ships, original plates and private marks intact',()=>{
  const shapes=['caravel-01','plate-high-pass','hazard-01','fir-01'].map(asset=>({kind:'motif',id:asset,asset,points:[[3,5]],dm:true}))
  const a=simplifyView(shapes,8),b=simplifyView(shapes,8)
  assert.deepEqual(a.map(s=>s.kind),['ship','motif','motif','tree'])
  assert.ok(a.every((s,i)=>s.dm&&s===b[i]))
})
test('image size follows rotation, detail, hit geometry, save and export',()=>{
  const image={id:'i',kind:'custom',image:'data:image/png;base64,QQ==',points:[[10,10]],angle:90,imageWidth:16,imageHeight:6,detail:.5}
  assert.ok(hitShape(image,[11,13.8]))
  assert.ok(!hitShape(image,[12,12]))
  const [l,t,r,b]=bounds(image)
  assert.ok(l<=8.5&&r>=11.5&&t<=6&&b>=14)
  const chart=migrateChart({...blank(),shapes:[image]})
  assert.match(render(chart,false),/x="-8" y="-3" width="16" height="6"/)
  assert.throws(()=>migrateChart({...chart,shapes:[{...image,imageHeight:-1}]}))
})
test('label treatments, clipping-safe colour filters and validation',()=>{
  const label={id:'t',kind:'label',points:[[8,10]],label:'Isles',bold:true,italic:true,halo:true,align:'end'}
  const ship={id:'x',kind:'ship',points:[[1,3]],hue:30,saturation:1.2,brightness:.5,contrast:1.6,flipY:true}
  const scene=migrateChart({...blank(),shapes:[label,ship,{...ship,id:'y'}]})
  const svg=render(scene,false)
  for(const a of ['font-weight="bold"','font-style="italic"','text-anchor="end"','feDropShadow','hueRotate','saturate','slope="0.8"','scale(1 -1)'])assert.ok(svg.includes(a))
  assert.equal(svg.match(/hueRotate/g).length,1)
  assert.ok(hitShape(label,[6.7,10]))
  assert.ok(!hitShape(label,[8.6,10]))
  for(const patch of [{align:'centre'},{contrast:20},{brightness:-1},{saturation:4},{hue:360}])
    assert.throws(()=>migrateChart({...scene,shapes:[{...ship,...patch}]}))
})
