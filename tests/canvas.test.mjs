import {test} from 'node:test'
import assert from 'node:assert/strict'
import {surface,hitShape} from '../src/features/maps/canvas.ts'
import {blank} from '../src/features/maps/model.ts'
import {settlement} from '../src/data/settlement.ts'

const tower={kind:'tower',id:'t',points:[[20,12]]}

test('map picking respects local stamp size, rotation, polygon bounds and stroke distance',()=>{
  assert(hitShape(tower,[20,12]))
  assert(!hitShape(tower,[21,11]))
  assert(hitShape({...tower,detail:.01},[20.005,12]))
  assert(!hitShape({...tower,detail:.01},[20.01,12]))
  const room={kind:'room',points:[[1,1],[4,2]],angle:90}
  assert(hitShape(room,[0.5,2]))
  assert(!hitShape(room,[2,1.5]))
  const road={kind:'road',points:[[1,1],[8,1]]}
  assert(hitShape(road,[2,1.1]))
  assert(!hitShape(road,[2,3]))
  const land={kind:'land',points:[[1,1],[8,1],[8,6]]}
  assert(hitShape(land,[7,3]))
  assert(!hitShape(land,[2,5]))
  assert(hitShape({...road,kind:'paint',weight:6},[3,3.8]))
})

test('a line that runs round a house does not catch the click on that house',()=>{
  for(const kind of ['border','wall','river','road','rampart']){
    const ring={kind,id:'ring',points:[[1,1],[9,1],[9,9],[1,9],[1,1]]}
    assert(!hitShape(ring,[5,5]),kind+' is not filled')
    assert(hitShape(ring,[5,1]),kind+' is hit on its line')
  }
})

// Only the asynchronous paint protocol is simulated here. Pixel fidelity
// is exercised separately in the browser fixture.
function fakePage(t){
  const pending=[],surfaces=[]
  function substitute(key,value){
    const old=Object.getOwnPropertyDescriptor(globalThis,key)
    Object.defineProperty(globalThis,key,{configurable:true,value})
    t.after(()=>{if(old)Object.defineProperty(globalThis,key,old);else delete globalThis[key]})
  }
  substitute('document',{createElement(){
    const log=[]
    const ctx=new Proxy({drawImage:(...args)=>log.push(args)},{get:(obj,key)=>obj[key]||(()=>{})})
    const canvas={getContext:()=>ctx,style:{},dataset:{},setAttribute(){},log}
    surfaces.push(canvas)
    return canvas
  }})
  substitute('ResizeObserver',class{observe(){}})
  substitute('window',{devicePixelRatio:2})
  substitute('Image',class{decode(){return new Promise(resolve=>pending.push(resolve))}})
  const stage={prepend(c){this.canvas=c},querySelector(){return null},clientWidth:960,clientHeight:576}
  return {pending,stage}
}

test('camera caches completed tiles, draws at device scale and rejects outdated decodes',async t=>{
  const {pending,stage}=fakePage(t),a=surface(stage)
  const city={...blank(),shapes:settlement('Briar','Citadel')}
  a.draw(city,[-20,-12,20,12],'#ffffff',1,'a')
  const {dataset,log}=stage.canvas
  assert.equal(dataset.center,'tower')
  assert(Number(dataset.count)>300)
  const stale=pending.splice(0)
  assert(stale.length>0)
  const chart={...blank(),shapes:[tower,{...tower,id:'r',kind:'roof',layer:'upper'}],sheets:[{id:'upper',name:'Upper'}]}
  const redraw=()=>a.draw(chart,[0,0,40,24],'#ffffff',1,'b')
  redraw()
  assert.equal(a.pick([20,12],()=>false),'')
  assert.equal(a.pick([20,12],s=>s.layer!=='upper'),'t')
  assert.equal(a.pick([20,12],()=>true),'r')
  assert.equal(dataset.ready,'false')
  pending.splice(0).forEach(f=>f())
  await new Promise(r=>setImmediate(r))
  assert.equal(dataset.ready,'true')
  assert.equal(stage.canvas.width,1920)
  a.highlight(new Set(['t']))
  const paints=log.length
  assert(paints>0)
  stale.forEach(f=>f())
  await new Promise(r=>setImmediate(r))
  assert.equal(log.length,paints)
  assert.equal(dataset.count,'2')
  redraw()
  assert.equal(pending.length,0)
  await new Promise(r=>setImmediate(r))
  assert.equal(dataset.ready,'true')
  assert(log.length>paints)
})

test('a zoom draws its tiles together, keeps a picture on screen and never piles up work',async t=>{
  const {pending,stage}=fakePage(t),a=surface(stage),{dataset,log}=stage.canvas
  const chart={...blank(),shapes:settlement('Briar','Citadel')},turn=()=>new Promise(done=>setImmediate(done))
  const at=(zoom,look='same')=>a.draw(chart,[20-20/zoom,12-12/zoom,20+20/zoom,12+12/zoom],'#ffffff',1,'zoom '+zoom+look,true,false,look)
  at(1)
  assert.equal(pending.length,1,'one drawing for every tile in view')
  assert(Number(dataset.rasters)>1)
  pending.shift()();await turn()
  assert.equal(dataset.ready,'true')
  let zoom=1
  for(let i=0;i<40;i++){
    const before=log.length
    at(zoom*=1.1)
    assert(log.length>before,'something is shown at every step')
    assert(pending.length<=1,'one drawing at a time while the zoom moves')
  }
  while(dataset.ready!=='true'){pending.splice(0).forEach(done=>done());await new Promise(done=>setTimeout(done,10))}
  assert(Number(dataset.rasters)<60,'sizes that only pass by are skipped')
  // Begun while zoomed in, with no picture of the whole map to fall back on.
  at(zoom,'edited');pending.splice(0).forEach(done=>done());await turn()
  assert.equal(dataset.ready,'true')
  for(let i=0,z=zoom;i<14;i++){
    const before=log.length
    at(z/=1.1,'edited')
    assert(log.length>before,'the last sharp tiles stay until there are new ones')
    if(i%4===3){pending.splice(0).forEach(done=>done());await turn()}
  }
  while(dataset.ready!=='true'){pending.splice(0).forEach(done=>done());await new Promise(done=>setTimeout(done,10))}
  at(zoom,'edited')
  while(dataset.ready!=='true'){pending.splice(0).forEach(done=>done());await new Promise(done=>setTimeout(done,10))}
  const shown=log.length
  at(zoom,'a layer is hidden now')
  assert.equal(dataset.ready,'true','tiles with the same marks stay')
  at(zoom*3,'another look')
  assert.equal(log.length-shown>0,true)
  const stale=log.length
  assert.equal(dataset.ready,'false')
  at(zoom*3,'yet another look')
  assert.equal(log.length,stale,'nothing from before a change of layers stands in')
  pending.splice(0).forEach(done=>done())
})
