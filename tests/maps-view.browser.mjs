// The map while it is looked at and worked on: panning, its room, the layer it opens on and what a click reaches.
import {chromium} from 'playwright'
import {preview} from 'vite'
import assert from 'node:assert/strict'
import {mkdirSync} from 'node:fs'
import {packSet} from '../src/features/maps/bundle.ts'
import {blank} from '../src/features/maps/model.ts'
import {unfold} from './unfold.mjs'

const layers=names=>names.map(name=>({id:'l-'+name.toLowerCase().replace(' ','-'),name}))
const town={...blank('City'),grid:false,sheets:layers(['Ground','Houses','Clutter']),shapes:[
  {id:'green',kind:'biome',points:[[0,0],[40,0],[40,24],[0,24]],color:'#9aa865',texture:'Meadow',layer:'l-ground'},
  {id:'inn',kind:'roof',points:[[20,12]],size:6,link:'i',layer:'l-houses'},
  {id:'shed',kind:'roof',points:[[8,12]],size:4,layer:'l-houses'},
  {id:'keg',kind:'barrel',points:[[18.6,12.6]],size:.8,layer:'l-clutter'},
  {id:'sign',kind:'barrel',points:[[21.4,12.6]],size:.8,note:'A coded message',layer:'l-clutter'}]}
const maps=[{id:'t',title:'Testford',chart:town},{id:'i',title:'The Test Goose',chart:{...blank('Building interior','t'),shapes:[
  {id:'hall',kind:'room',points:[[8,4],[32,20]]}]}}]

const port=Number(process.env.GRIMOIRE_TEST_PORT)||4764,errors=[],shots=process.env.GRIMOIRE_SHOTS
const browser=await chromium.launch({executablePath:process.env.CHROMIUM||undefined})
const server=await preview({preview:{host:'127.0.0.1',port,strictPort:true}})
try{
  const context=await browser.newContext({viewport:{width:1440,height:1000},reducedMotion:'reduce'})
  await unfold(context)
  const p=await context.newPage()
  p.setDefaultTimeout(15000)
  p.on('pageerror',e=>errors.push(e.message))
  p.on('dialog',d=>d.accept())
  const shot=async name=>{if(shots){mkdirSync(shots,{recursive:true});await p.screenshot({path:shots+'/view-'+name+'.png'})}}
  const open=async()=>{
    await p.locator('nav [data-id=Maps]').waitFor({state:'attached'})
    await p.evaluate(()=>document.querySelector('nav [data-id=Maps]').click())
    await p.waitForSelector('.atlas-stage canvas[data-ready=true]')
  }
  const title=name=>p.waitForFunction(name=>document.querySelector('#mapTitle')?.value===name&&document.querySelector('.atlas-stage canvas')?.dataset.ready==='true',name)
  await p.goto('http://127.0.0.1:'+port+'/')
  await open()
  await p.locator('#bundleFile').setInputFiles({name:'invented.grimoiremaps',mimeType:'application/zip',buffer:Buffer.from(await(await packSet(maps)).arrayBuffer())})
  await title('Testford')
  const overlay=p.locator('.atlas-stage .atlas-overlay')
  const box=()=>overlay.evaluate(s=>{const b=s.viewBox.baseVal;return [b.x,b.y,b.width,b.height]})
  // Where a place on the map is on the screen, from the view box alone.
  const at=async(x,y)=>{const [l,t,w,h]=await box(),b=await overlay.boundingBox();return [b.x+(x-l)/w*b.width,b.y+(y-t)/h*b.height]}

  // The readout under the map follows the pointer, and does not have the browser look at the style of the whole page again.
  const readout=p.locator('.studio-coords')
  await p.mouse.move(...await at(10,6))
  assert.match(await readout.textContent(),/^X (9\.9|10\.0)\d +Y (5\.9|6\.0)\d$/)
  await browser.startTracing(p,{categories:['devtools.timeline']})
  await p.evaluate(async()=>{
    const svg=document.querySelector('.atlas-overlay'),b=svg.getBoundingClientRect()
    for(let i=0;i<20;i++){
      svg.dispatchEvent(new PointerEvent('pointermove',{pointerId:1,pointerType:'mouse',clientX:b.x+100+i,clientY:b.y+100,bubbles:true}))
      await new Promise(requestAnimationFrame)
    }
  })
  const {traceEvents}=JSON.parse(await browser.stopTracing())
  const styled=traceEvents.filter(e=>e.name==='UpdateLayoutTree').map(e=>e.args.elementCount??0)
  assert.ok(styled.filter(n=>n>20).length<3,'20 moves of the pointer restyle these numbers of elements: '+styled)

  // A map opens on its top layer that can be seen and changed, so that a new stamp lies on the ground and not under it.
  const layer=()=>p.locator('#sheet').evaluate(s=>s.selectedOptions[0].textContent)
  const click=async(x,y,options)=>p.mouse.click(...await at(x,y),options)
  assert.equal(await layer(),'Clutter')
  await p.selectOption('#tool','well')
  await click(30,6)
  await p.waitForFunction(()=>document.querySelector('.atlas-stage canvas').dataset.kinds.includes('well'))
  await p.locator('[data-map=save]').first().click()
  await title('Testford')
  const saved=()=>p.evaluate(async()=>{
    const db=await new Promise(done=>{const r=indexedDB.open('grimoire-dm');r.onsuccess=()=>done(r.result)})
    const rows=await new Promise(done=>{const r=db.transaction('records').objectStore('records').getAll();r.onsuccess=()=>done(r.result)})
    db.close()
    return rows.find(r=>r.title==='Testford').fields.chart
  })
  for(let i=0;i<50&&!(await saved()).shapes.some(s=>s.kind==='well');i++)await p.waitForTimeout(100)
  const chart=await saved()
  assert.equal(chart.shapes.find(s=>s.kind==='well').layer,chart.sheets.find(l=>l.name==='Clutter').id)
  // Which layer was in use is not a part of the map.
  assert.deepEqual(chart.sheets.map(({id,...rest})=>rest),town.sheets.map(({id,...rest})=>rest))
  assert.deepEqual(Object.keys(chart).filter(k=>!(k in town)&&!['campaignId','parent'].includes(k)),[])
  const reopen=async()=>{await p.reload();await open();await title('Testford')}
  // The last used one comes back after a restart, also when it is the base map.
  for(const name of ['Ground','Base map','Houses']){
    await p.selectOption('#sheet',{label:name});await reopen()
    assert.equal(await layer(),name)
  }
  // One that is gone, or a damaged note of it, does no harm.
  for(const note of ['gone','{']){
    await p.evaluate(note=>{
      const key='grimoire.maps.layers.1',all=JSON.parse(localStorage[key])
      localStorage[key]=note==='{'?note:JSON.stringify(Object.fromEntries(Object.keys(all).map(id=>[id,note])))
    },note)
    await reopen()
    assert.equal(await layer(),'Clutter')
    if(note==='gone')await p.selectOption('#sheet',{label:'Clutter'})
  }

  assert.deepEqual(errors,[])
}finally{await browser.close();await server.close()}
