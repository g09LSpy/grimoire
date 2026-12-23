// The frame around the pages: address, focus, drawer, switches, and pictures offline.
import {chromium} from 'playwright'
import {preview} from 'vite'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
const port=Number(process.env.GRIMOIRE_TEST_PORT)||4840

const server=await preview({preview:{host:'127.0.0.1',port,strictPort:true}})
const browser=await chromium.launch({executablePath:process.env.CHROMIUM||undefined})
const context=await browser.newContext({viewport:{width:1366,height:768}})
// A busy machine hands over several reports of one element at once. The newest is the last.
await context.addInitScript(()=>{
  const Real=IntersectionObserver
  window.IntersectionObserver=class{
    constructor(told){
      this.late=[]
      this.real=new Real(list=>{this.late.push(...list);clearTimeout(this.timer);this.timer=setTimeout(()=>told(this.late.splice(0),this),300)})
    }
    observe(el){this.real.observe(el)}
    disconnect(){clearTimeout(this.timer);this.late=[];this.real.disconnect()}
  }
})
const p=await context.newPage()
const errors=[]
p.on('pageerror',err=>errors.push(err.message))
p.setDefaultTimeout(7500)
const tab=()=>p.evaluate(()=>document.body.dataset.tab)
const at=name=>p.locator('body[data-tab='+name+']').waitFor()
const go=id=>p.locator('nav [data-id="'+id+'"]').click()
const theme=()=>p.evaluate(()=>document.body.dataset.theme)
try{
  await p.goto('http://127.0.0.1:'+port+'/')
  await p.locator('[data-action=start]').first().click()
  await p.locator('#title').fill('The Salt Road')
  await p.locator('#modal [type=submit]').click()
  await p.locator('#modal').waitFor({state:'hidden'})

  // Address, Back, Forward and reload
  await go('World')
  await at('world')
  assert.equal(await p.evaluate(()=>document.activeElement.id),'chapter-title')
  await go('Notes')
  await at('notes')
  await p.goBack()
  await at('world')
  await p.goForward()
  await at('notes')
  await p.reload()
  await at('notes')
  assert.match(await p.title(),/^Notes/)

  // Back must not throw away what is being written.
  await p.locator('.tools [data-action=new]').click()
  await p.locator('#title').fill('Half a thought')
  await p.goBack()
  await p.waitForTimeout(200)
  assert.equal(await tab(),'notes')
  assert.equal(await p.locator('#title').inputValue(),'Half a thought')
  await p.locator('#modal [data-action=close]').click()
  await p.locator('#discard [value=discard]').click()
  await p.locator('#modal').waitFor({state:'hidden'})

  // Skip link
  await p.reload()
  await at('notes')
  await p.keyboard.press('Tab')
  const [focused,html]=await p.evaluate(()=>[document.activeElement.className,document.activeElement.outerHTML.slice(0,200)])
  assert.equal(focused,'skip','Tab went to '+html)
  await p.keyboard.press('Enter')
  assert.equal(await p.evaluate(()=>document.activeElement.id),'page')
  assert.equal(await tab(),'notes')

  // Both switches are kept. Embers exist only in the campaign picture.
  assert.equal(await p.locator('.embers').count(),0)
  await go('Campaign')
  assert.ok(await p.locator('.embers').isVisible())
  const before=await theme()
  await p.locator('.tools [data-action=theme]').click()
  await p.locator('.tools [data-shell=motion]').click()
  assert.ok(!await p.locator('.embers').isVisible())
  await p.reload()
  await at('campaign')
  assert.notEqual(await theme(),before)
  assert.ok(!await p.locator('.embers').isVisible())
  await go('Vault')
  await p.locator('#motion').check()
  await go('Campaign')
  assert.ok(await p.locator('.embers').isVisible())
  await p.emulateMedia({reducedMotion:'reduce'})
  assert.ok(!await p.locator('.embers').isVisible())
  await p.emulateMedia({reducedMotion:null})
  await p.evaluate(()=>scrollTo(0,document.body.scrollHeight))
  await p.setViewportSize({width:1366,height:400})
  await p.evaluate(()=>scrollTo(0,document.body.scrollHeight))
  await p.locator('.embers[data-still]').waitFor({state:'attached'})

  // Phone: four chapters in the dock, the rest behind All
  await p.setViewportSize({width:390,height:844})
  assert.equal(await p.locator('.dock button').count(),5)
  assert.ok(!await p.locator('#chapters').isVisible())
  await p.locator('.dock [data-shell=drawer]').click()
  assert.equal(await p.locator('#chapters button:visible').count(),15)
  await p.keyboard.press('Escape')
  assert.ok(!await p.locator('#chapters').isVisible())
  await p.locator('.dock [data-shell=drawer]').click()
  await go('Gear')
  await at('gear')
  assert.ok(!await p.locator('#chapters').isVisible())
  assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))

  // Every picture is stored by the time the line is cut, also those never shown.
  await p.waitForFunction(()=>navigator.serviceWorker.controller)
  const all=JSON.parse(readFileSync('dist/sw.js','utf8').match(/files=(\[.*?\]), version/)[1]).filter(f=>f.startsWith('/art/'))
  await p.waitForFunction(async all=>{
    const name=(await caches.keys()).find(k=>k.startsWith('grimoire-'))
    const kept=new Set((await (await caches.open(name)).keys()).map(r=>new URL(r.url).pathname))
    return all.every(f=>kept.has(f))
  },all,{timeout:30000,polling:500})
  await context.setOffline(true)
  await p.reload()
  await at('gear')
  assert.ok(await p.evaluate(async()=>{
    const picture=new Image()
    picture.src='/art/creature-hydra.webp'
    await picture.decode()
    return picture.naturalWidth>100
  }))
  assert.deepEqual(errors,[])
  console.log('Address, focus, switches, dock and offline pictures passed.')
}catch(error){
  console.error(errors,await tab())
  throw error
}finally{
  await browser.close()
  server.httpServer.close()
}
