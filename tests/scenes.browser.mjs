import {chromium} from 'playwright'
import {preview} from 'vite'
import {mkdir} from 'node:fs/promises'
import assert from 'node:assert/strict'
import {blueprints} from '../src/features/maps/scenes.ts'
const port=Number(process.env.GRIMOIRE_TEST_PORT)||4739

const browser=await chromium.launch({executablePath:process.env.CHROMIUM||undefined})
const server=await preview({preview:{host:'127.0.0.1',port:port,strictPort:true}})
const p=await browser.newPage({viewport:{width:1920,height:1080},reducedMotion:'reduce'})
p.setDefaultTimeout(15000)
const errors=[]
p.on('pageerror',err=>errors.push(err.message))
const maps=()=>p.locator('nav [data-id="Maps"]').click()
const wizard=p.locator('#mapWizard')
const expectTitle=title=>p.waitForFunction(t=>document.querySelector('#mapTitle')?.value===t,title)
const canvas=p.locator('.atlas-stage canvas').first()
const ready=()=>p.waitForSelector('.atlas-stage canvas[data-ready="true"]')
async function capture(slug){
  await p.mouse.move(5,5)
  await p.evaluate(async()=>{
    await document.fonts.ready
    await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)))
  })
  await ready()
  const n=+(await canvas.getAttribute('data-count'))
  assert.ok(n>10,slug+' had only '+n+' marks')
  assert.equal(await p.locator('.atlas-studio').count(),1)
  await p.screenshot({path:'screenshots/scene-'+slug+'.png'})
  console.log(slug,n)
  return n
}
try{
  await mkdir('screenshots',{recursive:true})
  await p.goto('http://127.0.0.1:'+port+'/')
  await maps()
  let initial=0
  for(const [i,[name,title]] of blueprints.slice(0,10).entries()){
    await p.locator('[data-map="wizard"]').click()
    await wizard.locator('#sceneType').selectOption(String(i))
    await wizard.locator('#sceneStart').selectOption('example')
    await wizard.locator('button[type="submit"]').click()
    await expectTitle(title)
    await ready()
    if(!await p.locator('.atlas-wide').count())await p.locator('[data-map="expand"]').click()
    const n=await capture(name.toLowerCase().replaceAll(' ','-'))
    if(i===0)initial=n
    if(name==='Castle'){
      assert.deepEqual(await p.locator('#floor option').allTextContents(),['0','1','2'])
      assert.match(await canvas.getAttribute('data-kinds'),/stairs/)
    }
  }
  await p.waitForFunction(()=>navigator.serviceWorker.controller)
  await p.context().setOffline(true)
  await p.reload()
  await maps()
  await expectTitle(blueprints[0][1])
  await ready()
  assert.equal(+(await canvas.getAttribute('data-count')),initial)
  const stage=p.locator('.atlas-stage')
  await stage.focus()
  await p.keyboard.press('o')
  await stage.locator('svg.atlas-overlay').click()
  await ready()
  assert.equal(+(await canvas.getAttribute('data-count')),initial+1)
  await p.keyboard.press('Control+z')
  await ready()
  assert.equal(+(await canvas.getAttribute('data-count')),initial)
  assert.deepEqual(errors,[])
  console.log('Ten editable scenes and offline reload passed')
}catch(error){
  console.error(errors)
  await p.screenshot({path:'screenshots/scene-error.png'})
  throw error
}finally{
  await browser.close()
  server.httpServer.close()
}
