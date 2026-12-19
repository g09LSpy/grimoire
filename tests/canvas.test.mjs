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

test('camera caches completed tiles, draws at device scale and rejects outdated decodes',async t=>{
  // Only the asynchronous paint protocol is simulated here. Pixel fidelity
  // is exercised separately in the browser fixture.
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
  const a=surface(stage)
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
