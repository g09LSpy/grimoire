// A drawn town: it opens, zooms without going blank, and gets sharp soon.
import {chromium} from 'playwright'
import {preview} from 'vite'
import assert from 'node:assert/strict'
import {packSet} from '../src/features/maps/bundle.ts'
import {blank} from '../src/features/maps/model.ts'
import {emptyPlan} from '../src/features/maps/city/plan.ts'

// Invented: rows of houses, 5,000 of them, and a river.
const houses=[]
for(let y=0;y<50;y++)for(let x=0;x<100;x++)houses.push({id:'h'+houses.length,d:'plain',b:[[1.2+x*.6,1.2+y*.6+(y%2)*.1,.34,.42,(x*37+y*11)%90,24+(x+y)%12,x%5===0?1:0]]})
const plan={...emptyPlan(),houses,names:[{id:'t',t:'Rowton',k:'city',p:[[32,16]]}],
  roads:[{id:'r',k:'main',p:[[0,16.05],[64,16.05]],w:.3}],trees:Array.from({length:8000},(_,i)=>i%4===0?i%61+1:i%4===1?i%29+1:i%4===2?.25:0)}
houses[2450]={...houses[2450],name:'The Loud Goose',info:'Good soup',note:'The host is a wizard',link:'inn'}
const set=[{id:'t',title:'Rowton',chart:{...blank('City'),cols:64,rows:34,unit:'ft',scale:75,grid:false,city:plan,shapes:[{id:'gate',kind:'roof',points:[[62.5,3]],size:2,link:'inn'}]}},{id:'inn',title:'Goose, ground floor',chart:{...blank('Building interior'),parent:'t'}}]
set.push({id:'veiled',title:'Veiled',chart:{...set[0].chart,parent:'t',shapes:[{id:'f',kind:'fog',points:[[0,0],[64,34]],dm:true}]}})
const port=Number(process.env.GRIMOIRE_TEST_PORT)||4790,errors=[]
const browser=await chromium.launch({executablePath:process.env.CHROMIUM||undefined}),server=await preview({preview:{host:'127.0.0.1',port,strictPort:true}})
try{
  const page=await browser.newPage({viewport:{width:1400,height:900}})
  page.setDefaultTimeout(20000)
  page.on('pageerror',e=>errors.push(e.message))
  await page.goto('http://127.0.0.1:'+port+'/')
  await page.locator('nav [data-id=Maps]').click()
  await page.locator('input[type=file][accept*=grimoiremap]').first().setInputFiles({name:'x.grimoiremaps',mimeType:'application/zip',buffer:Buffer.from(await (await packSet(set)).arrayBuffer())})
  const sharp=()=>page.locator('canvas.city-ground[data-ready=true]').waitFor({state:'attached'})
  await sharp()
  const stage=await page.locator('.atlas-stage').boundingBox(),x=stage.x+stage.width/2,y=stage.y+stage.height/2
  // The part of the canvas that shows nothing. The view can be larger than the map, so only the middle counts.
  const blankPart=()=>page.locator('canvas.city-ground').evaluate(c=>{
    const {data}=c.getContext('2d').getImageData(c.width*.2|0,c.height*.3|0,c.width*.6|0,c.height*.4|0);let n=0
    for(let i=3;i<data.length;i+=404)if(data[i]<250)n++
    return n/(data.length/404)
  })
  assert.ok(await blankPart()<.02,'the town fills the view')
  await page.mouse.move(x,y)
  for(const way of [-1,1])for(let i=0;i<14;i++){
    await page.mouse.wheel(0,way*120);await page.waitForTimeout(40)
    assert.ok(await blankPart()<.02,'zooming never shows bare canvas')
  }
  for(let i=0;i<8;i++)await page.mouse.wheel(0,-120)
  await page.waitForTimeout(500)
  const from=Date.now()
  await sharp()
  assert.ok(Date.now()-from<4000,'sharp soon after the zoom')
  // Back to the whole town, then click one house. It opens, can be named, and leads inside.
  await page.locator('[data-map=fit]').first().evaluate(b=>b.click())
  await sharp()
  const at=async(u,v)=>{const o=page.locator('.atlas-overlay'),b=await o.boundingBox(),[l,t,w,h]=await o.evaluate(s=>{const q=s.viewBox.baseVal;return [q.x,q.y,q.width,q.height]});return [b.x+(u-l)/w*b.width,b.y+(v-t)/h*b.height]}
  const click=async n=>{const [u,v]=houses[n].b[0];await page.mouse.click(...await at(u,v))}
  const card=page.locator('.town-card')
  await click(2450)
  await card.waitFor()
  assert.match(await card.textContent(),/The Loud Goose.*Good soup.*The host is a wizard/s)
  // With Select, the hand stays over a mark that opens a map and over a house, and is gone over bare ground.
  await page.selectOption('#tool','select')
  const cursor=async(u,v)=>{
    const [a,b]=await at(u,v)
    for(const step of [0,1,2]){await page.mouse.move(a+step,b);await page.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done))))}
    return page.locator('.atlas-overlay').evaluate(s=>getComputedStyle(s).cursor)
  }
  assert.equal(await cursor(62.5,3),'pointer')
  assert.equal(await cursor(62.5,20),'crosshair')
  assert.equal(await cursor(...houses[700].b[0]),'pointer')
  await click(2450)
  assert.match(await card.textContent(),/The Loud Goose/)
  await page.selectOption('#tool','pan')
  assert.equal(await cursor(62.5,20),'grab')
  await click(700)
  assert.match(await card.textContent(),/Nobody has written/)
  await card.locator('[data-town=edit]').click()
  await card.locator('[data-f=name]').fill('Widow Tam')
  await card.locator('[data-f=note]').fill('Knows the way down')
  await card.locator('[data-town=done]').click()
  assert.match(await card.textContent(),/Widow Tam.*Knows the way down/s)
  // Text that is still in a field is kept by Save, and undo changes the card with it.
  await card.locator('[data-town=edit]').click()
  await card.locator('[data-f=info]').fill('Sells candles')
  // Saving opens the map anew. Only the new one counts.
  await page.evaluate(()=>{document.querySelector('.atlas-stage').dataset.before='yes'})
  await page.locator('[data-map=save]').first().click()
  await page.waitForFunction(()=>document.querySelector('.atlas-stage')&&!document.querySelector('[data-before]')&&!document.querySelector('#atlas')?.inert)
  await sharp();await page.waitForTimeout(400)
  await click(700)
  assert.match(await card.textContent(),/Sells candles/)
  await card.locator('[data-town=edit]').click()
  await card.locator('[data-f=name]').fill('Somebody else')
  await card.locator('[data-town=done]').click()
  await page.locator('[data-map=undo]').first().click()
  await page.waitForFunction(()=>/Widow Tam/.test(document.querySelector('.town-card').textContent))
  await page.mouse.click(...await at(.3,33.6))
  await card.waitFor({state:'hidden'})
  // The window changes, and a click still finds the house.
  await page.setViewportSize({width:1500,height:700});await page.waitForTimeout(300);await sharp()
  await click(2450)
  assert.match(await card.textContent(),/The Loud Goose/)
  await page.setViewportSize({width:1400,height:900});await page.waitForTimeout(300)
  // Players zoom through the same town without the notes.
  await page.locator('[data-map=present]').first().evaluate(b=>b.click())
  const table=page.locator('dialog.map-table')
  await table.locator('canvas.city-ground[data-ready=true]').waitFor({state:'attached'})
  assert.equal(await table.locator('.town-card').count(),0)
  await table.locator('[data-view=close]').click()
  await click(700)
  await card.locator('[data-town=inside]').click()
  await page.waitForFunction(()=>document.querySelector('#mapTitle')?.value==='Widow Tam')
  // What is under fog cannot be read in player view: no name, and no moment without fog.
  const phone=await (await browser.newContext({viewport:{width:400,height:800},isMobile:true,hasTouch:true,serviceWorkers:'block',userAgent:'Mozilla/5.0 (Linux; Android 16; SM-S938B) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/141.0 Mobile Safari/537.36'})).newPage()
  phone.setDefaultTimeout(20000)
  await phone.goto('http://127.0.0.1:'+port+'/')
  await phone.locator('nav [data-id=Maps]').waitFor({state:'attached'})
  await phone.evaluate(()=>document.querySelector('nav [data-id=Maps]').click())
  const veiled=[{...set.at(-1),chart:{...set.at(-1).chart,parent:undefined}}]
  await phone.locator('[data-open]').setInputFiles({name:'v.grimoiremaps',mimeType:'application/zip',buffer:Buffer.from(await (await packSet(veiled)).arrayBuffer())})
  await phone.locator('#atlas canvas.city-ground[data-ready=true]').waitFor({state:'attached'})
  const bright=await phone.evaluate(async()=>{
    document.querySelector('[data-view=table]').click()
    let most=0
    for(let i=0;i<30;i++){
      await new Promise(requestAnimationFrame)
      const ground=document.querySelector('dialog canvas.city-ground'),names=document.querySelector('dialog canvas.city-names')
      if(!ground?.width)continue
      const c=document.createElement('canvas'),x=c.getContext('2d');c.width=200;c.height=400
      x.drawImage(ground,0,0,200,400);x.drawImage(names,0,0,200,400)
      const {data}=x.getImageData(0,0,200,400)
      for(let k=0;k<data.length;k+=4)most=Math.max(most,data[k+3]?data[k+1]:0)
    }
    return most
  })
  assert.ok(bright<70,'the fog hides the town and its names in every frame: '+bright)
  assert.deepEqual(errors,[])
  console.log('drawn town passed')
}finally{await browser.close();await server.close()}
