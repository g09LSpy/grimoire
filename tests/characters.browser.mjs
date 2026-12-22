import {chromium} from 'playwright'
import {preview} from 'vite'
import assert from 'node:assert/strict'
import {mkdirSync} from 'node:fs'
const port=Number(process.env.GRIMOIRE_TEST_PORT)||4173

mkdirSync('screenshots',{recursive:true})
const server=await preview({preview:{host:'127.0.0.1',port:port,strictPort:true}})
const browser=await chromium.launch({executablePath:process.env.CHROMIUM || undefined})
const p=await browser.newPage({viewport:{width:1366,height:920}})
const errors=[]
p.on('pageerror',err=>errors.push(err.message))
p.setDefaultTimeout(9000)
const hero=action=>p.locator('[data-hero="'+action+'"]').first().click()
const characters=()=>p.locator('[data-action="go"][data-id="Characters"]').first().click()
const open=p.locator('[data-hero^="open:"]').first()
const name='Mira Thornwick'
async function snapshot(file){
  await p.evaluate(()=>document.fonts.ready)
  await p.screenshot({path:'screenshots/'+file+'.png'})
}
try {
  await p.goto('http://127.0.0.1:'+port+'/')
  await characters()
  await hero('quick')
  await p.locator('[data-h="name"]').fill(name)
  await hero('save')
  await open.waitFor()
  await p.reload()
  await characters()
  await p.getByText(name,{exact:false}).first().waitFor()
  await open.click()
  await p.locator('.hero-sheet').first().waitFor()
  await hero('tab:6')
  await hero('level')
  await hero('save')
  await open.waitFor()
  await p.reload()
  await characters()
  await open.waitFor()
  assert.equal(await p.locator('.hero-card .hero-stats strong').first().textContent(),'2')
  assert.equal(await p.locator('[data-hero^="open:"]').count(),1)
  await open.click()
  await p.locator('.hero-sheet').first().waitFor()
  await snapshot('characters')
  await p.reload()
  await characters()
  await hero('guided')
  await hero('tab:5')
  const book=p.locator('#spellbook')
  await book.locator('input[type=search]').fill('Fireball')
  await book.locator('select').first().selectOption('Wizard')
  await book.locator('select').nth(1).selectOption('3')
  await book.getByLabel('Select Fireball',{exact:true}).check()
  await book.getByLabel('Selected only').check()
  await book.getByText('Fireball',{exact:true}).waitFor()
  assert.equal(await book.locator('.hero-spells .row').count(),1)
  await p.setViewportSize({width:390,height:844})
  await book.locator('input[type=search]').scrollIntoViewIfNeeded()
  await snapshot('characters-phone')
  assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
  assert.deepEqual(errors,[])
  console.log('Quick creation, persisted level-up, guided spell filters and mobile layout passed')
} catch(err){
  await snapshot('characters-failure')
  console.error((await p.locator('body').innerText()).slice(0,1600),errors)
  throw err
} finally {
  await browser.close()
  server.httpServer.close()
}
