import {unfold} from './unfold.mjs'
import {chromium} from 'playwright'
import {preview} from 'vite'
import {readFile} from 'node:fs/promises'
import assert from 'node:assert/strict'
const port=Number(process.env.GRIMOIRE_TEST_PORT)||4789

const browser=await chromium.launch({executablePath:process.env.CHROMIUM||undefined})
const server=await preview({preview:{host:'127.0.0.1',port:port,strictPort:true}})
const p=await browser.newPage({viewport:{width:1920,height:1080},reducedMotion:'reduce'})
p.setDefaultTimeout(7500)
await unfold(p)
const errors=[]
p.on('pageerror',err=>errors.push(err.message))
const click=async name=>{
  const button=p.locator('[data-map="'+name+'"]').first()
  if(await p.locator('.studio-more:not([open]) [data-map="'+name+'"]').count())await p.locator('.studio-more>summary').click()
  await button.click()
}
const ready=()=>p.waitForSelector('.atlas-stage canvas[data-ready=true]')
const overlay=p.locator('.atlas-stage svg.atlas-overlay')
async function draw(tool){
  await p.selectOption('#tool',tool)
  // The part of the canvas that the map covers.
  const {x,y,width,height}=await overlay.evaluate(s=>{
    const v=s.viewBox.baseVal,b=s.getBoundingClientRect(),k=b.width/v.width
    return {x:b.x-v.x*k,y:b.y-v.y*k,width:36*k,height:48*k}
  })
  await p.mouse.move(x+width*.24,y+height*.31)
  await p.mouse.down()
  await p.mouse.move(x+width*.6,y+height*.56,{steps:10})
  await p.mouse.up()
  await ready()
}
const count=async()=>{await ready();return +(await p.locator('.atlas-stage canvas').getAttribute('data-count'))}
try{
  await p.goto('http://127.0.0.1:'+port+'/')
  await p.locator('nav [data-id=Maps]').click()
  await click('wizard')
  await p.selectOption('#sceneStart','blank')
  await p.selectOption('#sceneRatio','4:3')
  await p.selectOption('#sceneOrientation','Portrait')
  await p.selectOption('#sceneGrid','hex')
  await p.locator('#sceneName').fill('Paint study')
  await p.locator('#mapWizard button[type=submit]').click()
  await p.waitForFunction(()=>document.querySelector('#mapTitle')?.value==='Paint study')
  assert.equal(await p.locator('#cols').inputValue(),'36')
  assert.equal(await p.locator('#rows').inputValue(),'48')
  await p.locator('.atlas-tools summary',{hasText:'Brush finish'}).click()
  await p.locator('#squareBrush').check()
  await draw('paint')
  assert.equal(await count(),1)
  await p.locator('#sheets > summary').click()
  await click('newLayer')
  await p.locator('#soloLayer').check()
  assert.equal(await count(),0)
  for(const [i,t] of ['rectangle','ellipse','circle'].entries()){
    await draw(t)
    assert.equal(await count(),i+1)
  }
  await p.locator('#soloLayer').uncheck()
  assert.equal(await count(),4)
  await p.locator('.atlas-tools summary',{hasText:'Export'}).click()
  await p.locator('#omitGrid').check()
  await p.locator('#alphaPaper').check()
  await p.locator('#pixelWidth').fill('600')
  const [file]=await Promise.all([p.waitForEvent('download'),click('export')])
  const png=await readFile(await file.path())
  assert.equal(png.readUInt32BE(16),600)
  assert.equal(png.readUInt32BE(20),800)
  const alpha=await p.evaluate(async data=>{
    const img=new Image()
    img.src='data:image/png;base64,'+data
    await img.decode()
    const c=document.createElement('canvas')
    c.width=600;c.height=800
    const ctx=c.getContext('2d')
    ctx.drawImage(img,0,0)
    return [ctx.getImageData(0,0,1,1).data[3],ctx.getImageData(240,360,1,1).data[3]]
  },png.toString('base64'))
  assert.equal(alpha[0],0);assert.ok(alpha[1]>0)
  await click('save')
  await p.waitForFunction(()=>!document.querySelector('#atlas').inert)
  assert.equal(await count(),4)
  assert.deepEqual(errors,[])
  console.log('Portrait setup, layer solo, filled shapes, brush and alpha export passed')
}catch(e){
  console.log(errors)
  await p.screenshot({path:'screenshots/edits-error.png'})
  throw e
}finally{
  await browser.close()
  server.httpServer.close()
}
