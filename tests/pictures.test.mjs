// The DM's own pictures: which entry holds one, what it replaces, and that packs and older versions keep it.
import 'fake-indexeddb/auto'
import test from 'node:test'
import assert from 'node:assert/strict'
import {entry} from '../src/core/journal.ts'
import {exportPack,importPack} from '../src/packs/pack.ts'
import {headerFor,forCreature,forItem,portraits,classPortrait,plates,setInstead,isReplaced,original,emptyFor,plate} from '../src/ui/art.ts'
import {pageHeader,plateFigure} from '../src/ui/components.ts'
import {artKey,chosenPictures,cut,faceIn,findPlates,fitted,giveFace,groupOf,groups,ownFace,pictureChanges,plateName,replacements,shapeOf,shapes} from '../src/features/pictures/own.ts'

const png=()=>new Blob([Uint8Array.from([137,80,78,71,13,10,26,10,0,0,0,13])],{type:'image/png'})
const held=id=>({id,blob:png()})
test.afterEach(()=>setInstead(new Map()))

test('an own picture stands wherever the app shows that painting, and goes back',()=>{
  const was=headerFor('Maps'),asset=held('a1')
  const [row]=pictureChanges([],artKey(was.id),'Maps',ownFace(asset.id))
  setInstead(replacements([row],[asset]))
  assert.match(headerFor('Maps').file,/^blob:/)
  assert.equal(headerFor('Maps').id,was.id)
  assert.ok(isReplaced(was.id))
  assert.equal(original(was.id),was)
  // Nobody else's name stands under the DM's picture.
  assert.doesNotMatch(pageHeader({title:'Maps',plate:headerFor('Maps')}),new RegExp(was.artist))
  assert.doesNotMatch(plateFigure(headerFor('Maps')),/credit/)
  const [gone]=pictureChanges([row],artKey(was.id),'Maps','')
  assert.equal(gone.id,row.id)
  setInstead(replacements([gone],[asset]))
  assert.equal(headerFor('Maps'),was)
})
test('every place that takes a painting takes the one put in its place',()=>{
  const ids=[forCreature('Hydra').id,forItem('Flame Tongue').id,classPortrait('Wizard').id,emptyFor('Campaign').id]
  const asset=held('a1'),rows=ids.flatMap(id=>pictureChanges([],artKey(id),id,ownFace('a1')))
  setInstead(replacements(rows,[asset]))
  for(const p of [forCreature('Hydra'),forItem('Flame Tongue'),classPortrait('Wizard'),emptyFor('Campaign'),portraits('wizard').find(p=>p.id===ids[2]),plate(ids[0])])assert.ok(p.own,p.id)
  assert.ok(plates.every(p=>!p.own),'the credits still name every painter')
})
test('another painting of the app keeps its own painter',()=>{
  const was=headerFor('Maps'),other=headerFor('Combat')
  setInstead(replacements(pictureChanges([],artKey(was.id),'Maps',other.id),[]))
  const now=headerFor('Maps')
  assert.deepEqual([now.file,now.artist,now.licence,now.id],[other.file,other.artist,other.licence,was.id])
})
test('a picture that is missing, or for a painting that no longer exists, changes nothing',()=>{
  const was=headerFor('Maps')
  const rows=[...pictureChanges([],artKey(was.id),'Maps',ownFace('lost')),...pictureChanges([],'art/gone','Gone','own:a1')]
  assert.equal(replacements(rows,[held('a1')]).size,0)
})
test('an entry of the vault holds its picture itself, and a sheet shows the new one',()=>{
  const row=entry('Characters','Bram','',{hero:{levels:['Wizard'],portrait:'data:image/jpeg;base64,AA=='},face:{plate:'portrait-wizard'}})
  const [next]=pictureChanges([row],row.id,row.title,ownFace('p1'))
  assert.deepEqual([next.imageId,next.fields.face,next.fields.hero.portrait,next.fields.hero.levels],['p1',undefined,'',['Wizard']])
  assert.equal(faceIn(next),'own:p1')
  assert.equal(faceIn(giveFace(next,'portrait-bard')),'portrait-bard')
  assert.equal(faceIn(giveFace(next,'')),'')
  assert.throws(()=>pictureChanges([],row.id,'x','own:p1'),/no longer there/)
})
test('the list of own pictures leaves out maps and what was taken back',()=>{
  const place={...entry('Places','Inn'),imageId:'p1'},map={...entry('Atlas','Old map'),imageId:'p2'}
  const [hydra]=pictureChanges([],'monsters/hydra','Hydra','own:p3'),[off]=pictureChanges(pictureChanges([],'monsters/ogre','Ogre','own:p4'),'monsters/ogre','Ogre','')
  assert.deepEqual(chosenPictures([place,map,hydra,off,entry('Notes','Plain')]).map(k=>[k.key,k.title]).sort(),[['monsters/hydra','Hydra'],[place.id,'Inn']].sort())
})
test('a pack carries replaced paintings, also into a vault beside others',async()=>{
  const camp=entry('Campaign','Salt'),id=crypto.randomUUID(),key=artKey(headerFor('Maps').id)
  camp.campaignId=camp.id
  const row={...pictureChanges([],key,'Maps',ownFace(id))[0],campaignId:camp.id}
  const back=await importPack(await exportPack({records:[camp,row],assets:[held(id)],version:1},true))
  assert.equal(replacements(back.records,back.assets).size,1)
})
test('every painting of the app has a name, a group and a shape',()=>{
  const names=new Set(groups.map(([id])=>id))
  for(const p of plates){
    assert.ok(plateName(p).length>1&&names.has(groupOf(p))&&shapes[shapeOf(p)],p.id)
  }
  assert.equal(groups.reduce((n,[id])=>n+findPlates(id,'').length,0),plates.length)
  assert.ok(findPlates('creatures','hydra').length)
  assert.deepEqual(findPlates('','dwarf-smith'),findPlates('','dwarf smith'))
  assert.ok(findPlates('','dwarf-smith').length)
  assert.deepEqual(findPlates('','no such thing at all'),[])
})
test('a cut keeps its shape and stays within the picture',()=>{
  for(const [w,h] of [[4000,3000],[300,2000],[1,1]])for(const {ratio} of Object.values(shapes))for(const zoom of [1,2.5,5])for(const at of [-1,0,.5,1,2]){
    const c=cut(w,h,{ratio,zoom,x:at,y:at})
    assert.ok(c.x>=0&&c.y>=0&&c.x+c.w<=w+1e-6&&c.y+c.h<=h+1e-6,[w,h,ratio,zoom,at].join())
    assert.ok(Math.abs(c.w/c.h-(ratio??w/h))<1e-6)
  }
  assert.deepEqual(cut(200,100,{zoom:1,x:.5,y:.5}),{x:0,y:0,w:200,h:100})
  assert.deepEqual([fitted(4000,2000,1920),fitted(10,20,1400),fitted(9000,1,100)],[[1920,960],[10,20],[100,1]])
})
