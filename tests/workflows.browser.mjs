import {chromium} from 'playwright'
import {preview} from 'vite'
import assert from 'node:assert/strict'
import {mkdirSync} from 'node:fs'
const port=Number(process.env.GRIMOIRE_TEST_PORT)||4191

const output=process.env.GRIMOIRE_SCREENSHOTS||'screenshots'
mkdirSync(output,{recursive:true})
const server=await preview({preview:{host:'127.0.0.1',port:port}})
const browser=await chromium.launch({executablePath:process.env.CHROMIUM || undefined})
const p=await browser.newPage({viewport:{width:1366,height:920}})
const errors=[]
p.on('pageerror',err=>errors.push(err.message))
p.setDefaultTimeout(5000)
const click=(action,id)=>p.locator('[data-action="'+action+'"]'+(id?'[data-id="'+id+'"]':'')).first().click()
// On a phone the chapters are behind the All button of the dock.
const go=async id=>{
  const all=p.locator('.dock [data-shell=drawer]')
  if(await all.isVisible())await all.click()
  await p.locator('nav [data-action=go][data-id="'+id+'"]').click()
}
const fill=(id,value)=>p.locator('#'+id).fill(value)
const button=name=>p.getByRole('button',{name,exact:true}).first().click()
const title=name=>p.getByText(name,{exact:true}).first()
const dialog=p.locator('#modal')
const save=async()=>{
  await dialog.locator('[type=submit]').click()
  await dialog.waitFor({state:'hidden'})
}
async function create(tab,kind,name,body=''){
  await go(tab)
  await click('new',kind)
  await fill('title',name)
  if(body)await fill('body',body)
}
async function shot(name){
  await p.evaluate(()=>document.fonts.ready)
  await p.screenshot({path:output+'/'+name+'.png'})
}
function rows(){
  return p.evaluate(()=>new Promise((resolve,reject)=>{
    const db=indexedDB.open('grimoire-dm')
    db.onerror=()=>reject(db.error)
    db.onsuccess=()=>{
      const read=db.result.transaction('records').objectStore('records').getAll()
      read.onsuccess=()=>resolve(read.result)
      read.onerror=()=>reject(read.error)
      db.result.close()
    }
  }))
}
try {
  await p.goto(server.resolvedUrls.local[0])
  await click('start')
  await fill('title','The Salt Road')
  for(const [i,v] of ['The Last Lighthouse','Under the pier','Saltwatch','13 Frostfall'].entries())await fill('field'+i,v)
  await save()
  const barBox=await p.locator('.bar').boundingBox()
  assert.ok(barBox.y===0&&barBox.x===0&&barBox.width>1000&&barBox.height<110)
  await go('Characters')
  await p.locator('[data-hero=quick]').first().click()
  await p.locator('[data-h=name]').fill('Mara Reed')
  await p.locator('[data-hero=save]').first().click()
  await p.locator('.hero-page').waitFor()
  await create('World','Places','Saltwatch','A harbour sheltered by cliffs.')
  await save()
  await create('NPCs','NPCs','Warden Ada','Keeper of the lantern.')
  await save()
  await create('Story','Quests','Recover the storm glass')
  await p.locator('summary').filter({hasText:'Relationships'}).click()
  await p.locator('#relation-target').selectOption({label:'NPCs · Warden Ada'})
  await p.locator('#link-record').click()
  await save()
  const records=await rows()
  assert.equal(records.find(x=>x.kind==='Quests').fields.relations[0].id,records.find(x=>x.kind==='NPCs').id)
  console.log('A passed')
  await go('Monsters')
  await fill('filter','White Dragon Wyrmling')
  await title('White Dragon Wyrmling').click()
  await p.locator('#notice').waitFor({state:'hidden',timeout:8000})
  await shot('creature')
  await button('Add to encounter')
  await p.locator('[data-lib=view]').first().waitFor()
  await go('Prep')
  const foe=(await rows()).find(r=>r.kind==='Prep'&&r.fields.foes?.length)
  assert.equal(foe.fields.foes[0].xp,450)
  await title(foe.title).click()
  await dialog.locator('[data-action=edit]').click()
  await p.locator('#xp-guidance').filter({hasText:'450'}).waitFor()
  await fill('body','The wyrmling fled.')
  await p.locator('#done').check()
  await save()
  assert.equal((await rows()).find(x=>x.id===foe.id).fields.done,true)
  console.log('B passed')
  await go('Gear')
  await button('New item')
  await p.locator('input[name=title]').fill('Glass compass')
  await button('Save homebrew')
  await title('Glass compass').click()
  await button('Create recipe')
  await button('Save recipe')
  await button('Recipes')
  await p.getByText(/Glass compass/).first().click()
  p.once('dialog',d=>d.accept())
  await p.locator('[name=hero]').selectOption({index:1})
  await button('Complete & deliver')
  await p.waitForFunction(()=>!document.body.innerText.includes('Complete & deliver'))
  assert.equal((await rows()).find(x=>x.kind==='Characters').fields.pack.find(x=>x.title==='Glass compass').qty,1)
  assert.ok((await rows()).some(x=>x.kind==='Gear'&&x.title==='Glass compass'))
  console.log('C passed')
  await create('Sessions','Sessions','The watchtower')
  const events=['Ada lit the lantern.','Mara found the storm glass.']
  for(const line of events){
    await fill('log-line',line)
    await p.locator('#log-event').click()
  }
  await p.locator('#make-recap').click()
  assert.equal(await p.locator('#body').inputValue(),events.map(s=>'• '+s).join('\n'))
  await save()
  await go('Story')
  await title('Recover the storm glass').click()
  await dialog.locator('[data-action=edit]').click()
  await p.locator('#done').check()
  await save()
  await create('Notes','Notes','Lantern inscription','[[Warden Ada]] found a brass key.')
  await save()
  await p.waitForFunction(()=>navigator.serviceWorker.controller)
  await p.context().setOffline(true)
  await p.reload()
  // A reload stays in the chapter that the address names.
  await title('Lantern inscription').waitFor()
  await go('Campaign')
  await title('The Salt Road').waitFor()
  assert.ok((await rows()).find(r=>r.kind==='Quests').fields.done)
  await shot('campaign')
  await p.setViewportSize({width:390,height:844})
  await click('theme')
  await p.locator('.dock [aria-current][data-id=Campaign]').waitFor()
  await shot('phone')
  for(const tab of ['Campaign','NPCs','World','Story','Sessions','Prep','Gear','Monsters','Rules','Notes','Vault']){
    await go(tab)
    await p.locator('body[data-tab='+tab.toLowerCase()+']').waitFor()
    assert.equal(await p.locator('nav [data-action=go][aria-current]').getAttribute('data-id'),tab)
    if(['Gear','Monsters','Rules'].includes(tab))await p.locator('#filter').waitFor()
    assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),tab)
    assert.ok(await p.locator('.dock').evaluate(el=>{
      const {left,right,bottom}=el.getBoundingClientRect()
      return left>=0&&right<=innerWidth&&Math.abs(bottom-innerHeight)<=1
    }),tab+' dock out of view')
  }
  await click('integrity')
  await p.locator('#notice').filter({hasText:'Verified'}).waitFor()
  console.log('D, offline, integrity and mobile layout passed')
  await go('Campaign')
  await button('New campaign')
  await fill('title','Second journey')
  await save()
  await click('search')
  await fill('query','Lantern inscription')
  assert.equal(await dialog.getByText('Lantern inscription',{exact:true}).count(),0)
  await click('close')
  await p.locator('#campaign-switch').selectOption({label:'1 · The Salt Road'})
  await click('search')
  await fill('query','Lantern inscription')
  await dialog.getByText('Lantern inscription',{exact:true}).first().waitFor()
  assert.deepEqual(errors,[])
  console.log('Isolation and switch passed')
} catch(error){
  console.error(errors,(await p.locator('body').innerText()).slice(-800))
  await shot('workflow-failure')
  throw error
} finally {
  await browser.close()
  server.httpServer.close()
}
