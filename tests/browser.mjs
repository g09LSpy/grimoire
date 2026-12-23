import {chromium} from 'playwright'
import {preview} from 'vite'
import assert from 'node:assert/strict'
import fs from 'node:fs'
const port=Number(process.env.GRIMOIRE_TEST_PORT)||4173

const server=await preview({preview:{host:'127.0.0.1',port:port,strictPort:true}})
const browser=await chromium.launch({executablePath:process.env.CHROMIUM || undefined})
const context=await browser.newContext({viewport:{width:1366,height:920}})
const p=await context.newPage()
const errors=[]
p.on('pageerror',err=>errors.push(err.message))
p.setDefaultTimeout(7500)
const click=(action,id)=>p.locator('[data-action="'+action+'"]'+(id?'[data-id="'+id+'"]':'')).first().click()
const save=()=>p.locator('dialog button[type=submit]').click()
const fill=(id,value)=>p.locator('#'+id).fill(value)
const snap=async name=>{
  await p.evaluate(()=>document.fonts.ready)
  await p.screenshot({path:'screenshots/'+name+'.png'})
  // Small review copies for clients that can read CI logs but cannot fetch artifact ZIPs.
  if(process.env.GRIMOIRE_REVIEW==='synthetic'&&name!=='failure'){
    const data=(await p.screenshot({type:'jpeg',quality:68})).toString('base64')
    console.log('::group::Synthetic '+name+' preview')
    for(let i=0;i<data.length;i+=3200)console.log('preview-'+name+' '+data.slice(i,i+3200))
    console.log('::endgroup::')
  }
}
fs.mkdirSync('screenshots',{recursive:true})
try {
  await p.goto('http://127.0.0.1:'+port+'/')
  await click('import')
  await fill('name','Orchard of the Silent Bell')
  await fill('paste','Session 1: The tolling tree\nAt dusk, a bell rang beneath the orchard. The party chose to follow the roots beyond the abbey.\nNPC: Warden Elian\nKeeps the keys.\nLocation: Gloam Abbey\nQuest: Find the missing bell')
  await save()
  await p.getByText('Review 5 entries').waitFor()
  await save()
  await p.getByRole('heading',{name:'Orchard of the Silent Bell'}).waitFor()
  await click('edit')
  for(const [i,v] of ['The Hollow Harvest','The tolling tree','Gloam Abbey','14 Harvestfall'].entries())await fill('field'+i,v)
  await save()
  for(const [kind,title] of [['Characters','Mira Thorne'],['Characters','Edric Vale'],['Prep','Prepare the abbey entrance'],['Prep','Write the warden’s secret']]){
    await click('new',kind)
    await fill('title',title)
    await save()
    await p.getByText(title,{exact:true}).first().waitFor()
  }
  await p.locator('#notice').filter({hasText:'Added'}).waitFor({state:'hidden'})
  await snap('desktop')
  await p.setViewportSize({width:390,height:844})
  await click('theme')
  await snap('phone')
  assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
  await p.setViewportSize({width:1280,height:850})
  await click('go','NPCs');await p.locator('[data-npc=view]').first().click();await p.locator('.page-end [data-action=open]').click()
  await fill('append','**Key** [[Gloam Abbey]]');await save()
  await p.locator('#modal [data-link]').waitFor()
  await click('close')
  await click('go','Rules');await click('rules','spells');await p.getByText('Acid Arrow',{exact:true}).first().waitFor()
  await click('go','Vault');await click('restore');await save()
  await p.locator('dialog').waitFor({state:'hidden'})
  await click('go','NPCs');await p.locator('[data-npc=view]').first().click();await p.locator('.page-end [data-action=open]').click()
  assert.equal(await p.locator('[data-link]').count(),0)
  await click('close')
  await p.waitForFunction(()=>navigator.serviceWorker.controller)
  await context.setOffline(true);await p.reload()
  await p.getByRole('heading',{name:'NPCs',level:1}).waitFor()
  await click('go','Campaign')
  await p.getByRole('heading',{name:'Orchard of the Silent Bell'}).waitFor()
  await click('go','Rules');await click('rules','spells');await p.getByText('Acid Arrow',{exact:true}).first().waitFor()
  assert.deepEqual(errors,[])
  console.log('Import, notes, restore, mobile sizing, offline restart and rules passed.')
} catch(error){
  console.error(errors,(await p.locator('body').innerText()).slice(-400))
  await snap('failure')
  throw error
} finally {
  await browser.close()
  server.httpServer.close()
}
