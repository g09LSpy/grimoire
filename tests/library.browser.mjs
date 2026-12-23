// The Monsters, Gear and Rules chapters as a DM uses them: lists with pictures, filters, notices, and a phone.
import {chromium} from 'playwright'
import {preview} from 'vite'
import assert from 'node:assert/strict'
import {mkdirSync,writeFileSync} from 'node:fs'
import {entry} from '../src/core/journal.ts'
import {store} from '../src/homebrew/convert.ts'
import {exportPack} from '../src/packs/pack.ts'
import {samples} from './homebrew-samples.mjs'

const port=Number(process.env.GRIMOIRE_TEST_PORT)||4197
const output=process.env.GRIMOIRE_SCREENSHOTS||'screenshots'
mkdirSync(output,{recursive:true})
const server=await preview({preview:{host:'127.0.0.1',port,strictPort:true}})
const browser=await chromium.launch({executablePath:process.env.CHROMIUM||undefined})
const errors=[]
const p=await browser.newPage({viewport:{width:1440,height:900},reducedMotion:'reduce'})
p.on('pageerror',err=>errors.push(err.message))
p.setDefaultTimeout(6000)

const click=(action,id)=>p.locator('[data-action="'+action+'"]'+(id?'[data-id="'+id+'"]':'')).first().click()
const go=async tab=>{
  await p.evaluate(hash=>{location.hash=hash},'#/'+tab.toLowerCase())
  await p.locator('body[data-tab='+tab.toLowerCase()+']').waitFor()
}
const lib=(op,key)=>p.locator('[data-lib="'+op+'"]'+(key===undefined?'':'[data-key="'+key+'"]')).first().click()
const told=text=>p.locator('#notice').filter({hasText:text}).waitFor()
const reading=title=>p.locator('.reading h2').filter({hasText:title}).waitFor()
const names=()=>p.locator('.library .entry .name').allTextContents()
const fits=async where=>assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),where+' overflows sideways')
/** Rows that a phone shows whole, above the bars at the bottom. */
const wholeRows=()=>p.evaluate(()=>{
  const end=document.querySelector('.now, .dock').getBoundingClientRect().top
  return [...document.querySelectorAll('.library .entry')].map(r=>r.getBoundingClientRect()).filter(r=>r.height&&r.top>=0&&r.bottom<=end).length
})

function seed(){
  const {title,brew}=samples.monster,saved=store(undefined,title,brew)
  return [
    entry('Campaign','The Salt Road'),entry('Characters','Mira Thorne','',{purse:1000}),entry('Prep','Under the pier'),
    {...entry(saved.kind,title,saved.body,saved.fields),tags:['Canon']},
    {...entry('Monsters','Mudmaw','Older text.',{type:'Ooze',CR:'2'}),tags:['Proposal']}
  ].map((row,i,all)=>({...row,campaignId:all[0].id}))
}
async function restore(){
  const file=output+'/library.grimoirepack'
  writeFileSync(file,Buffer.from(await (await exportPack({records:seed(),assets:[],version:1},true)).arrayBuffer()))
  await click('import')
  await p.locator('#source').setInputFiles(file)
  await p.locator('#modal [type=submit]').click()
  await p.locator('.review').first().waitFor()
  await p.locator('#modal [type=submit]').click()
  await p.locator('#modal').waitFor({state:'hidden'})
}

async function monsters(){
  await go('Monsters')
  // The chapter opens as a gallery, which monsters.browser.mjs covers. The list and the stat block are the folio.
  await lib('show-as','folio')
  await p.locator('#filter').fill('hydra')
  await lib('view','monsters/hydra')
  await reading('Hydra')
  await p.waitForFunction(()=>['.entry img','.beside img'].every(s=>document.querySelector(s)?.naturalWidth>0))
  await lib('add')
  await told('Hydra added to')
  // The place in the list survives the save, and so does the open entry.
  await reading('Hydra')
  await lib('star')
  await told('Hydra is now a favourite')
  assert.equal(await p.locator('#filter').inputValue(),'hydra')
  await lib('clear')
  const ratings=await p.locator('select[name=crFrom] option').allTextContents()
  assert.deepEqual(ratings.slice(0,6),['CR from','CR from 0','CR from 1/8','CR from 1/4','CR from 1/2','CR from 1'])
  await p.locator('select[name=status]').selectOption('Canon')
  assert.deepEqual(await names(),[samples.monster.title])
  await lib('clear')
  await p.locator('#filter').fill('gelatinous cube')
  await p.locator('.entry .symbol, .entry svg').first().waitFor()
  assert.equal(await p.locator('.entry img').count(),0)
  await lib('clear')
}
async function gear(){
  await go('Gear')
  await p.locator('#filter').fill('handaxe')
  await lib('view','equipment/handaxe')
  await reading('Handaxe')
  assert.equal(await p.locator('[name=amount]').inputValue(),'5 gp')
  await p.locator('[name=hero]').selectOption({label:'Mira Thorne'})
  await lib('buy')
  await told('Mira Thorne: Handaxe bought. 5 gp left')
  await p.locator('[name=hero]').selectOption({label:'Mira Thorne'})
  await lib('give')
  await told('Handaxe given to Mira Thorne')
  await lib('clear')
  await p.locator('[data-lib=part][data-key=stash]').click()
  await p.locator('.stash [data-action=ledger]').click()
  await p.locator('#gear-totals').filter({hasText:'Mira Thorne'}).waitFor()
  await click('close')
}
async function search(){
  const {title}=samples.monster
  await click('search')
  await p.locator('#query').fill(title)
  await p.locator('#references .row').filter({hasText:title}).first().click()
  await p.locator('body[data-tab=monsters]').waitFor()
  await reading(title)
  await p.locator('.entry[aria-current]').filter({hasText:title}).waitFor()
}
async function phone(){
  await p.setViewportSize({width:390,height:844})
  const least={Monsters:5,Gear:6,Rules:6}
  for(const [tab,rows] of Object.entries(least)){
    await go(tab)
    if(tab==='Gear'){await p.locator('[data-gear=part][data-key=wares]').click();await p.locator('[data-lib=show-as][data-key=folio]').click()}
    await p.locator('.library .entry').first().waitFor()
    if(await p.locator('.return').isVisible())await lib('back')
    await p.evaluate(()=>scrollTo(0,0))
    const seen=await wholeRows()
    console.log(tab+': '+seen+' rows whole on a phone')
    assert.ok(seen>=rows,tab+' shows only '+seen+' rows on the first screen')
    await fits(tab)
    await p.screenshot({path:output+'/library-'+tab.toLowerCase()+'-phone.png'})
    await p.locator('.library .entry').nth(1).click()
    await p.locator('.reading h2').waitFor()
    assert.equal(await p.locator('.index').isVisible(),false)
    await fits(tab+' entry')
    await lib('back')
    await p.locator('.index').waitFor()
  }
}
async function oldJournal(){
  await go('Vault')
  assert.equal(await p.getByRole('button',{name:'Import the old journal'}).count(),0)
  await p.evaluate(()=>localStorage.setItem('grimoire01','[]'))
  await go('Notes')
  await go('Vault')
  await p.getByRole('button',{name:'Import the old journal'}).waitFor()
}

try{
  await p.goto('http://127.0.0.1:'+port+'/')
  await restore()
  await monsters()
  await gear()
  await search()
  console.log('Pictures, filters, notices and search work')
  await phone()
  await oldJournal()
  assert.deepEqual(errors,[])
}catch(error){
  console.error(errors,(await p.locator('body').innerText().catch(()=>'')).slice(-1200))
  await p.screenshot({path:output+'/library-failure.png'}).catch(()=>{})
  throw error
}finally{
  await browser.close()
  server.httpServer.close()
}
