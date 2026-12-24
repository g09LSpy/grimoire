// Brush tips, painted grounds and stamps, pictures of the DM's own, and the canvas-first layout on desktop and phone.
import {chromium} from 'playwright'
import {preview} from 'vite'
import assert from 'node:assert/strict'
import {mkdir} from 'node:fs/promises'
const port=Number(process.env.GRIMOIRE_TEST_PORT)||4751
const browser=await chromium.launch({executablePath:process.env.CHROMIUM||undefined})
const server=await preview({preview:{host:'127.0.0.1',port,strictPort:true}})
const errors=[]
async function open(options){
  const context=await browser.newContext({reducedMotion:'reduce',...options}),p=await context.newPage()
  p.setDefaultTimeout(7500)
  p.on('pageerror',e=>errors.push(e.message))
  p.on('console',m=>{if(m.type()==='error')errors.push(m.text())})
  p.on('dialog',d=>d.accept())
  await maps(p)
  return p
}
async function maps(p){
  await p.goto('http://127.0.0.1:'+port+'/')
  await p.locator('nav [data-id=Maps]').waitFor({state:'attached'})
  await p.evaluate(()=>document.querySelector('nav [data-id=Maps]').click())
  await ready(p)
}
const canvasOf=p=>p.locator('.atlas-stage canvas[data-ready=true]').first()
const ready=p=>canvasOf(p).waitFor()
const count=async(p,n)=>p.waitForFunction(n=>document.querySelector('.atlas-stage canvas[data-ready=true]')?.dataset.count===String(n),n)
async function drag(p,x,y,u,v){
  const box=await p.locator('.atlas-stage').boundingBox(),at=(a,b)=>[box.x+box.width*a,box.y+box.height*b]
  await p.mouse.move(...at(x,y));await p.mouse.down()
  for(let i=1;i<=6;i++)await p.mouse.move(...at(x+(u-x)*i/6,y+(v-y)*i/6))
  const live=await p.locator('.atlas-stage #trace').evaluate(e=>e.tagName)
  await p.mouse.up()
  return live
}
// What the map stores in the browser, read back through the page.
const saved=p=>p.evaluate(()=>new Promise((done,fail)=>{
  const open=indexedDB.open('grimoire-dm');open.onerror=()=>fail(open.error)
  open.onsuccess=()=>{
    const db=open.result,names=[...db.objectStoreNames],all=[],tx=db.transaction(names)
    for(const n of names)tx.objectStore(n).getAll().onsuccess=e=>all.push(...e.target.result)
    tx.oncomplete=()=>{db.close();done(JSON.stringify(all))}
  }
}))
// A picture that no file in the repository has: red with a see-through corner.
const png=p=>p.evaluate(()=>{
  const c=document.createElement('canvas');c.width=90;c.height=60
  const g=c.getContext('2d');g.fillStyle='#d01c2c';g.fillRect(20,0,70,60)
  return c.toDataURL('image/png').split(',')[1]
})
const red=p=>canvasOf(p).evaluate(c=>{
  const {data}=c.getContext('2d').getImageData(0,0,c.width,c.height)
  let n=0
  for(let i=0;i<data.length;i+=4)if(data[i]>170&&data[i+1]<60&&data[i+2]<80)n++
  return n*4/data.length
})
try{
  await mkdir('screenshots',{recursive:true})
  const p=await open({viewport:{width:1440,height:900}})
  // The whole editor fits between the chapters and the bar at the bottom.
  const stage=await p.locator('.atlas-stage').boundingBox(),now=await p.locator('.now').boundingBox()
  assert.ok(stage.height>560&&stage.y<180,'the map gets the room: '+JSON.stringify(stage))
  assert.ok((await p.locator('.studio-footer').boundingBox()).y+20<now.y)
  assert.equal(await p.locator('h1').count(),1)
  // Every tip leaves a mark (coast.browser.mjs has the one for coasts), shown in its own shape while it is drawn.
  const tips=await p.locator('.brush-shelf button').evaluateAll(l=>l.map(b=>b.dataset.tip).filter(t=>t!=='shore'))
  assert.ok(tips.length>=12)
  await p.locator('.studio-swatches [data-texture=art-grass]').click()
  for(const [i,tip] of tips.entries()){
    await p.locator(`.brush-shelf [data-tip=${tip}]`).click()
    assert.equal(await p.locator('#tool').inputValue(),'paint')
    const y=.2+Math.floor(i/2)*.11,x=i%2?.55:.05
    assert.equal(await drag(p,x,y,x+.4,y),'g')
    await count(p,i+1)
  }
  await p.locator('[data-studio-tool=coast]').click()
  assert.ok(await p.locator('.brush-shelf [data-tip=leaves]').isDisabled())
  await p.screenshot({path:'screenshots/brushes.png'})
  // A painted stamp.
  await p.locator('[data-studio-tool=stamps]').click()
  await p.locator('#stampShelf input[type=search]').fill('oak')
  await p.locator('[data-stamp=art-oak-1]').click()
  await p.mouse.click(stage.x+stage.width*.5,stage.y+stage.height*.86)
  await count(p,13)
  // A picture of the DM's own, first as ground and then as stamp.
  const file={name:'banner.png',mimeType:'image/png',buffer:Buffer.from(await png(p),'base64')}
  await p.locator('[data-studio-tool=paint]').click()
  await p.locator('.own-ground input').setInputFiles(file)
  await p.locator('.picture-window [data-frame=keep]').click()
  await p.waitForFunction(()=>document.querySelector('#texture').value.startsWith('art-own-'))
  await p.locator('.brush-shelf [data-tip=round]').click()
  await p.locator('#diameter').fill('4')
  await drag(p,.2,.5,.8,.5)
  await count(p,14)
  assert.ok(await red(p)>.03,'the own picture is on the map')
  // The same picture as a stamp, by the button in the stamp library.
  await p.locator('[data-studio-tool=stamps]').click()
  await p.locator('#symbol').setInputFiles(file)
  await p.locator('.picture-window [data-frame=keep]').click()
  await p.waitForFunction(()=>document.querySelector('#tool').value==='custom')
  await p.mouse.click(stage.x+stage.width*.8,stage.y+stage.height*.86)
  await count(p,15)
  await p.locator('[data-map=save]').click()
  await p.locator('#notice').filter({hasText:'Atlas saved'}).waitFor()
  const text=await saved(p)
  assert.match(text,/own-[0-9a-f]+/)
  assert.match(text,/oak-1/)
  // After a restart the map and the picture are still there.
  await maps(p);await count(p,15)
  assert.ok(await red(p)>.03,'the own picture is still on the map')
  assert.ok(await p.locator('#ownGrounds option').count()===1)
  await p.locator('.studio-textures select').first().selectOption('My pictures')
  await p.locator('.studio-swatches button').click()
  await p.locator('.studio-textures').getByRole('button',{name:'Remove this picture'}).click()
  await p.waitForFunction(()=>!document.querySelectorAll('#ownGrounds option').length)
  await count(p,15)
  // The menu, by mouse and by keyboard.
  const more=p.locator('.studio-more>summary')
  await more.click();await p.getByRole('button',{name:'Contrast'}).click()
  assert.equal(await p.locator('.studio-more[open]').count(),0)
  await more.focus();await p.keyboard.press('Enter');await p.keyboard.press('Escape')
  assert.equal(await p.locator('.studio-more[open]').count(),0)

  // Phone: the map comes first, tools open under it, and nothing is wider than the screen.
  const m=await open({viewport:{width:390,height:844},hasTouch:true,isMobile:true})
  const view=await m.locator('.atlas-stage').boundingBox()
  assert.ok(view.y<230&&view.height>380,'the map is in view: '+JSON.stringify(view))
  assert.equal(await m.evaluate(()=>document.documentElement.scrollWidth),390)
  await m.locator('.atlas-docks').getByRole('button',{name:'Tools'}).click()
  await m.locator('.brush-shelf [data-tip=chalk]').click()
  assert.equal(await m.locator('#tool').inputValue(),'paint')
  await drag(m,.2,.5,.7,.55)
  await count(m,1)
  await m.locator('.studio-more>summary').click()
  for(const id of ['wizard','child','notes','present','discard','focus','expand'])assert.ok(await m.locator('.studio-menu [data-map='+id+']').isVisible(),id)
  await m.screenshot({path:'screenshots/brushes-phone.png'})
  assert.deepEqual(errors,[])
  console.log('Brushes, painted art, own pictures and layout passed')
}finally{
  await browser.close()
  await new Promise(done=>server.httpServer.close(done))
}
