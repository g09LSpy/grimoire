// The coast brush: adding and cutting land, one coastline, sharp at any zoom, and the switch for all land of a map.
import {chromium} from 'playwright'
import {preview} from 'vite'
import assert from 'node:assert/strict'
import {mkdir} from 'node:fs/promises'
const port=Number(process.env.GRIMOIRE_TEST_PORT)||4752
const browser=await chromium.launch({executablePath:process.env.CHROMIUM||undefined})
const server=await preview({preview:{host:'127.0.0.1',port,strictPort:true}})
const errors=[]
try{
  await mkdir('screenshots',{recursive:true})
  const p=await (await browser.newContext({reducedMotion:'reduce',viewport:{width:1500,height:950}})).newPage()
  p.setDefaultTimeout(9000)
  p.on('pageerror',e=>errors.push(e.message))
  p.on('console',m=>{if(m.type()==='error')errors.push(m.text())})
  p.on('dialog',d=>d.accept())
  await p.goto('http://127.0.0.1:'+port+'/')
  await p.locator('nav [data-id=Maps]').waitFor({state:'attached'})
  await p.evaluate(()=>document.querySelector('nav [data-id=Maps]').click())
  const canvas=p.locator('.atlas-stage canvas[data-ready=true]').first()
  await canvas.waitFor()
  const settle=async n=>p.waitForFunction(n=>{
    const c=document.querySelector('.atlas-stage canvas[data-ready=true]')
    return c&&(n===undefined||c.dataset.count===String(n))
  },n)
  // The part of the canvas that the map covers, while all of it is in view.
  const box=()=>p.locator('.atlas-overlay').evaluate(s=>{
    const v=s.viewBox.baseVal,b=s.getBoundingClientRect(),k=b.width/v.width
    return {x:b.x-v.x*k,y:b.y-v.y*k,width:40*k,height:24*k}
  })
  // The colour on the map at a place given in cells of the 40 by 24 map, while all of it is in view.
  const colour=(x,y)=>p.evaluate(([x,y])=>{
    const c=document.querySelector('.atlas-stage canvas'),v=document.querySelector('.atlas-overlay').viewBox.baseVal
    return [...c.getContext('2d').getImageData(Math.round((x-v.x)/v.width*c.width),Math.round((y-v.y)/v.height*c.height),1,1).data]
  },[x,y])
  const isLand=([r,,b])=>r>b+15
  async function drag(points){
    const b=await box(),at=([x,y])=>[b.x+b.width*x/40,b.y+b.height*y/24]
    await p.mouse.move(...at(points[0]));await p.mouse.down()
    for(const point of points.slice(1))await p.mouse.move(...at(point),{steps:6})
    assert.ok((await p.locator('.atlas-stage #trace').innerHTML()).includes('<path'),'the stroke shows while it is drawn')
    await p.mouse.up()
  }
  const set=(id,value)=>p.locator('#'+id).evaluate((e,v)=>{e.value=v;e.dispatchEvent(new Event('input',{bubbles:true}));e.dispatchEvent(new Event('change',{bubbles:true}))},String(value))

  await p.locator('[data-studio-tool=coast]').click()
  assert.deepEqual(await p.evaluate(()=>['tip','texture','diameter'].map(id=>document.querySelector('#'+id).value)),['shore','art-heath','3'])
  assert.ok(await p.locator('#coastRough').isVisible()&&await p.locator('#diameterSlide').isVisible())
  // The slider and the number are one size.
  await set('diameterSlide',50)
  assert.equal(await p.locator('#diameter').inputValue(),'7.6')
  await set('diameter',8)
  await drag([[8,6],[13,7],[20,8],[26,8]])
  await settle(1)
  await drag([[13,17],[13,9]])
  await settle(2)
  await set('diameter',4)
  await drag([[27,9],[30,13],[27,14]])
  await set('diameter',1.6)
  await drag([[30,12],[35,14]])
  await drag([[34,5],[35.4,5.6]])
  await settle(5)
  assert.ok(isLand(await colour(13,11))&&isLand(await colour(20,8)),'land where it was drawn')
  assert.ok(!isLand(await colour(38,20)),'sea elsewhere')
  // Remove land: a bay and a lake.
  await p.keyboard.press('x')
  assert.equal(await p.locator('#tool').inputValue(),'cutout')
  assert.equal(await p.locator('#tip').inputValue(),'shore')
  await set('diameter',1.4)
  await drag([[21,7],[22,7.6]])
  await drag([[4,9],[7.5,8.4]])
  await settle(7)
  assert.ok(!isLand(await colour(21.5,7.3)),'water where land was removed')
  await p.locator('[data-studio-tool=select]').click()
  await p.keyboard.press('Escape')
  await p.screenshot({path:'screenshots/coast.png'})
  // Enlarge a spot on the coast. The line is as sharp as on the whole map.
  let x=39
  while(!isLand(await colour(x,14)))x-=.05
  const light=await colour(x+.7,14),open=await colour(38,21.5)
  assert.ok(light[0]>open[0]+8&&light[1]>open[1]+8,'light around the coast: '+light+' and '+open)
  const b=await box()
  await p.mouse.move(b.x+b.width*x/40,b.y+b.height*14/24)
  for(let i=0;i<6;i++)await p.mouse.wheel(0,-240)
  await p.waitForTimeout(200);await settle()
  await p.screenshot({path:'screenshots/coast-near.png'})
  const change=await canvas.evaluate((c,at)=>{
    const row=c.getContext('2d').getImageData(0,Math.round(c.height*at),c.width,1).data
    const land=i=>row[4*i]>row[4*i+2]+15,first=Array.from({length:c.width},(_,i)=>i).find(i=>land(i)&&!land(i+3))
    return first
  },await canvas.boundingBox().then(c=>(b.y+b.height*14/24-c.y)/c.height))
  assert.ok(change>=0,'land turns into sea within three pixels')
  // In a corner far from any land the sea is still the painted one. The paper colour is #98b6b0.
  await p.locator('[data-map=fit]').click();await settle()
  await p.mouse.move(b.x+4,b.y+b.height-4)
  for(let i=0;i<7;i++)await p.mouse.wheel(0,-240)
  await p.waitForTimeout(200);await settle()
  assert.equal(await canvas.getAttribute('data-count'),'0')
  const middle=await p.locator('.atlas-overlay').evaluate(s=>{const v=s.viewBox.baseVal;return [v.x+v.width/2,v.y+v.height/2]})
  const corner=await colour(...middle)
  assert.ok(corner[0]<125&&corner[2]>corner[0]+15,'sea far from land: '+corner)
  // Save, and open the map again.
  await p.locator('[data-map=fit]').click()
  await p.evaluate(()=>[...document.querySelectorAll('button')].find(b=>b.textContent.trim()==='Save map').click())
  await p.waitForFunction(()=>!document.querySelector('.atlas-status')?.textContent.includes('Unsaved'))
  await p.reload()
  await p.locator('nav [data-id=Maps]').waitFor({state:'attached'})
  await p.evaluate(()=>document.querySelector('nav [data-id=Maps]').click())
  await settle(7)
  assert.ok(isLand(await colour(13,11))&&!isLand(await colour(21.5,7.3)),'the coast comes back')

  // A map with land of another kind: the switch gives it the painted coast, and takes it away again.
  await p.evaluate(()=>{
    const e=id=>document.querySelector('#'+id)
    e('seed').value='Tern'
    document.querySelector('[data-map=generate]').click()
  })
  await p.waitForFunction(()=>+document.querySelector('.atlas-stage canvas[data-ready=true]')?.dataset.count>7)
  const picture=()=>canvas.evaluate(c=>c.toDataURL())
  const flip=async()=>{await p.locator('#coastline').evaluate(e=>e.click());await p.waitForTimeout(100);await settle();return picture()}
  const plain=await picture(),painted=await flip()
  await p.screenshot({path:'screenshots/coast-switch.png'})
  assert.notEqual(plain,painted)
  assert.equal(await flip(),plain,'the map looks as before with the switch off')
  assert.deepEqual(errors,[])
}finally{await browser.close();await new Promise(r=>server.httpServer.close(r))}
