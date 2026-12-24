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
  const saved=()=>p.evaluate(async()=>{
    const db=await new Promise(done=>{const r=indexedDB.open('grimoire-dm');r.onsuccess=()=>done(r.result)})
    const rows=await new Promise(done=>{const r=db.transaction('records').objectStore('records').getAll();r.onsuccess=()=>done(r.result)})
    db.close()
    return rows.find(r=>r.title==='Testford').fields.chart
  })
  const save=async done=>{
    await p.locator('[data-map=save]').first().click()
    for(let i=0;i<50&&!done(await saved());i++)await p.waitForTimeout(100)
    await title('Testford')
    return saved()
  }
  const chart=await save(c=>c.shapes.some(s=>s.kind==='well'))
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

  // Zoomed in, the map fills all of its room. A click lands under the pointer up to the corners.
  const stage=p.locator('.atlas-stage'),bitmap=p.locator('.atlas-stage canvas')
  const ready=()=>p.waitForSelector('.atlas-stage canvas[data-ready=true]')
  const count=async()=>{await ready();return Number(await bitmap.getAttribute('data-count'))}
  const zoom=async(x,y,times)=>{
    await p.mouse.move(...await at(x,y))
    for(let i=0;i<times;i++)await p.mouse.wheel(0,-200)
    await p.waitForTimeout(300);await ready()
  }
  const filled=async name=>{
    const room=await stage.boundingBox(),view=await overlay.boundingBox(),picture=await bitmap.boundingBox()
    for(const b of [view,picture])for(const side of ['x','y','width','height'])
      assert.ok(Math.abs(b[side]-room[side])<1.5,name+': '+side+' '+b[side]+' of '+room[side])
    // No bare paper in the corners, only map.
    const [w,h]=(await box()).slice(2)
    assert.ok(Math.abs(w/h-room.width/room.height)<.01,name)
    return room
  }
  const opaque=()=>bitmap.evaluate(c=>[[.02,.02],[.98,.02],[.02,.98],[.98,.98]].map(([x,y])=>c.getContext('2d').getImageData(c.width*x,c.height*y,1,1).data[3]))
  await filled('whole map')
  const whole=await box()
  assert.ok(whole[0]<=0&&whole[1]<=0&&whole[0]+whole[2]>=40-1e-9&&whole[1]+whole[3]>=24-1e-9,'all of the map is in view: '+whole)
  const before=await count()
  // Beside the map nothing is drawn.
  await p.selectOption('#tool','camp')
  const edge=await stage.boundingBox()
  assert.ok(whole[1]<-.5,'there is room above this map')
  await p.mouse.click(edge.x+edge.width/2,edge.y+5)
  assert.equal(await count(),before)
  await zoom(20,12,4)
  const room=await filled('zoomed in')
  assert.deepEqual(await opaque(),[255,255,255,255])
  await shot('zoomed')
  const placed=[]
  for(const [fx,fy] of [[.03,.04],[.97,.96],[.5,.03]]){
    const [l,t,w,h]=await box(),x=room.x+room.width*fx,y=room.y+room.height*fy,place=[l+w*fx,t+h*fy]
    await p.mouse.move(x,y)
    const [X,Y]=(await readout.textContent()).match(/-?[\d.]+/g).map(Number)
    assert.ok(Math.hypot(X-place[0],Y-place[1])<.05,'the readout says '+[X,Y]+' at '+place)
    await p.mouse.click(x,y)
    placed.push(place)
  }
  const camps=(await save(c=>c.shapes.some(s=>s.kind==='camp'))).shapes.filter(s=>s.kind==='camp').map(s=>s.points[0])
  assert.equal(camps.length,3)
  camps.forEach(([x,y],i)=>assert.ok(Math.hypot(x-placed[i][0],y-placed[i][1])<.05,'placed at '+[x,y]+' for '+placed[i]))
  await ready()
  // The place in the middle stays there when the panels change the room.
  const [l,t,w,h]=await box()
  await p.getByRole('button',{name:'Properties',exact:true}).click()
  await p.waitForFunction(wide=>document.querySelector('.atlas-stage').clientWidth>wide+50,room.width)
  await p.waitForTimeout(200);await ready();await filled('wider room')
  const [l2,t2,w2,h2]=await box()
  assert.ok(Math.hypot(l+w/2-l2-w2/2,t+h/2-t2-h2/2)<.05)
  await p.getByRole('button',{name:'Properties',exact:true}).click()
  await p.waitForTimeout(200);await ready()

  // A small stamp on a linked building does not block the way in. A bare roof, a barrel on it, and one far too big for that.
  await p.selectOption('#tool','select')
  await p.locator('[data-map=fit]').first().evaluate(b=>b.click());await ready()
  const cursor=async(x,y)=>{
    await p.mouse.move(...await at(x,y));await p.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done))))
    return overlay.evaluate(s=>getComputedStyle(s).cursor)
  }
  const chosen=()=>p.locator('#selection').textContent()
  const nothing=()=>p.locator('.atlas-stage').press('Escape')
  const back=async()=>{await p.locator('[data-chart]').filter({hasText:'Testford'}).first().evaluate(b=>b.click());await title('Testford')}
  await nothing()
  assert.equal(await cursor(18,10.6),'pointer','over a linked building')
  assert.equal(await cursor(18.6,12.6),'pointer','over a barrel on it')
  assert.equal(await cursor(8,12),'crosshair','over a building without a map')
  assert.equal(await cursor(30,20),'crosshair','over the ground')
  await shot('cue')
  for(const place of [[18,10.6],[18.6,12.6]]){
    await click(...place);await title('The Test Goose');await back();await nothing()
  }
  // A barrel with a note is there to be read.
  assert.equal(await cursor(21.4,12.6),'crosshair')
  await click(21.4,12.6)
  assert.match(await chosen(),/barrel/)
  assert.equal(await p.locator('#annotation').inputValue(),'A coded message')
  await nothing()
  // The plain barrel can still be selected, moved and changed: Shift, a right click, a drag.
  await p.keyboard.down('Shift');assert.equal(await cursor(18.7,12.7),'crosshair');await click(18.6,12.6);await p.keyboard.up('Shift')
  assert.match(await chosen(),/barrel/)
  await nothing()
  await click(18.6,12.6,{button:'right'})
  assert.match(await chosen(),/barrel/)
  await p.keyboard.press('Escape')
  await nothing()
  const [from,to]=[await at(18.6,12.6),await at(19.6,13.6)]
  await p.mouse.move(...from);await p.mouse.down();await p.mouse.move(...to,{steps:5});await p.mouse.up()
  const keg=(await save(c=>c.shapes.some(s=>s.kind==='barrel'&&s.points[0][0]>19&&s.points[0][0]<20))).shapes.find(s=>s.kind==='barrel'&&!s.note)
  assert.ok(Math.hypot(keg.points[0][0]-19.6,keg.points[0][1]-13.6)<.1,'moved to '+keg.points[0])
  assert.equal(await p.locator('#mapTitle').inputValue(),'Testford')

  assert.deepEqual(errors,[])
}finally{await browser.close();await server.close()}
