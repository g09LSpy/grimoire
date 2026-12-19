import test from 'node:test'
import assert from 'node:assert/strict'
import {themes,furnish,props,propArt} from '../src/features/maps/furnish.ts'
const room={id:'a',kind:'room',points:[[10,8],[4,2]],dm:true,floor:3,layer:'up',detail:.25,reveal:2}
const layout=items=>items.map(({id,...s})=>s)
test('all twelve themes include light, distinctive props and stable, editable layouts',()=>{
  assert.equal(themes.length,12)
  const sets=new Set()
  for(const name of themes){
    const items=furnish(room,name,'forest')
    assert.ok(items.some(s=>s.kind==='light'))
    assert.ok(items.every(s=>s.site==='a'&&s.dm&&s.furnished&&s.layer==='up'&&s.floor===3&&s.detail===.25&&s.reveal===2))
    assert.ok(items.every(({points:[[x,y]]})=>x>4&&x<10&&y>2&&y<8))
    assert.equal(new Set(items.map(s=>s.id)).size,items.length)
    sets.add([...new Set(items.map(s=>s.kind))].sort().join(','))
    assert.deepEqual(layout(items),layout(furnish(room,name,'forest')))
    assert.notDeepEqual(layout(items),layout(furnish(room,name,'harbour')))
  }
  assert.equal(sets.size,12)
  assert.ok(props.every(k=>propArt(k).startsWith('<g')))
  assert.equal(propArt('__proto__'),'')
})
test('room transforms and collapsed outlines are handled',()=>{
  const items=furnish({...room,angle:90,size:2},'crypt','door')
  assert.ok(items.every(({points:[[x,y]]})=>x>10&&x<22&&y>-4&&y<8))
  assert.deepEqual(furnish({...room,points:[[3,3],[3,7]]},'crypt','door'),[])
  assert.deepEqual(furnish(room,'unknown','door'),[])
})
