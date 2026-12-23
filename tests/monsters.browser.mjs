// The bestiary as a DM uses it, at a desk and on a phone: gallery and folio, dice, pictures, paste, balance and fights.
// GRIMOIRE_MONSTERS=10000 changes how many extra creatures the speed check adds.
import {chromium} from 'playwright'
import {preview} from 'vite'
import assert from 'node:assert/strict'
import {mkdirSync,writeFileSync} from 'node:fs'
import {entry} from '../src/core/journal.ts'
import {store} from '../src/homebrew/convert.ts'
import {exportPack} from '../src/packs/pack.ts'
import {samples} from './homebrew-samples.mjs'

const port=Number(process.env.GRIMOIRE_TEST_PORT)||4199
const output=process.env.GRIMOIRE_SCREENSHOTS||'screenshots'
const many=Number(process.env.GRIMOIRE_MONSTERS)||10000
mkdirSync(output,{recursive:true})
const server=await preview({preview:{host:'127.0.0.1',port,strictPort:true}})
const browser=await chromium.launch({executablePath:process.env.CHROMIUM||undefined})
const errors=[],own=samples.monster.title
let p

async function open(phone){
  const context=await browser.newContext({viewport:phone?{width:390,height:844}:{width:1440,height:900},hasTouch:phone,reducedMotion:'reduce',acceptDownloads:true})
  p=await context.newPage()
  p.on('pageerror',err=>errors.push(err.message))
  p.setDefaultTimeout(8000)
  await p.goto('http://127.0.0.1:'+port+'/')
}
const go=async tab=>{
  await p.evaluate(hash=>{location.hash=hash},'#/'+tab.toLowerCase())
  await p.locator('body[data-tab='+tab.toLowerCase()+']').waitFor()
}
const at=(op,key)=>p.locator('[data-lib="'+op+'"]'+(key===undefined?'':'[data-key="'+key+'"]')).first()
const lib=(op,key)=>at(op,key).click()
const told=text=>p.locator('#notice').filter({hasText:text}).waitFor()
const reading=title=>p.locator('.reading h2').filter({hasText:title}).first().waitFor()
const pick=(name,value)=>p.locator('.filters select[name='+name+']').selectOption(value)
const cards=()=>p.locator('#matches>.beasts .beast .name').allTextContents()
const count=async()=>Number((await p.locator('#count').innerText()).replace(/\D/g,''))
const total=()=>p.locator('#tray .total').innerText()
const shot=async name=>{await p.evaluate(()=>document.fonts.ready);await p.screenshot({path:output+'/monsters-'+name+'.png'})}
const fits=async where=>assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),where+' overflows sideways')
/** On a phone everything a finger has to hit is large enough. A desk with a mouse is denser on purpose. */
async function touchable(where){
  if(p.viewportSize().width>700)return
  const small=await p.evaluate(()=>[...document.querySelectorAll('.library button:not(.roll),.library select,.library summary,.library .file-button')]
    .filter(el=>el.checkVisibility()).map(el=>[el.textContent.trim().slice(0,30),el.getBoundingClientRect()])
    .filter(([,r])=>r.height&&r.height<43.5).map(([text,r])=>text+' '+Math.round(r.height)))
  assert.deepEqual(small,[],where+' has targets that are too small')
}
/** On a phone the filters are folded behind one button. */
async function filters(){
  const fold=p.locator('.filters details:not([open])>summary')
  if(await fold.count()&&await fold.first().isVisible())await fold.first().click()
}
const rows=()=>p.evaluate(()=>new Promise((resolve,reject)=>{
  const db=indexedDB.open('grimoire-dm')
  db.onerror=()=>reject(db.error)
  db.onsuccess=()=>{
    const read=db.result.transaction('records').objectStore('records').getAll()
    read.onsuccess=()=>resolve(read.result)
    read.onerror=()=>reject(read.error)
    db.result.close()
  }
}))
const encounters=async()=>(await rows()).filter(r=>r.kind==='Prep')

function seed(){
  const {title,brew}=samples.monster,saved=store(undefined,title,brew)
  return [entry('Campaign','The Salt Road'),entry('Prep','Under the pier'),{...entry(saved.kind,title,saved.body,saved.fields),tags:['Canon']}]
    .map((row,i,all)=>({...row,campaignId:all[0].id}))
}
// Taking in 10,000 entries keeps the page busy, and on a slow machine a click only returns when that is over.
async function restore(file){
  await p.locator('[data-action=import]').first().click()
  await p.locator('#source').setInputFiles(file)
  await p.locator('#modal [type=submit]').click({timeout:60000})
  await p.locator('.review').first().waitFor()
  await p.locator('#modal [type=submit]').click({timeout:60000})
  await p.locator('#modal').waitFor({state:'hidden'})
}

async function gallery(where){
  await go('Monsters')
  await p.locator('.library[data-view=gallery] .beast').first().waitFor()
  const all=await count()
  assert.ok(all>300)
  assert.equal(await p.locator('#matches>.beasts .beast').count(),60)
  await fits('gallery');await touchable('gallery')
  await shot('gallery-'+where)
  // Scrolling to the button already adds cards, so it is pressed from where it is.
  await at('more-cards').evaluate(b=>b.click())
  await p.waitForFunction(()=>document.querySelectorAll('#matches>.beasts .beast').length>=120)

  // Kinds count what the other filters leave, and pressing one again lets go.
  assert.equal(await p.locator('.kinds button').count(),14)
  const dragons=Number(await at('kind','dragon').locator('small').innerText())
  await lib('kind','dragon')
  assert.equal(await count(),dragons)
  assert.equal(await at('kind','dragon').getAttribute('aria-pressed'),'true')
  await filters()
  await pick('crFrom','10')
  await pick('crTo','13')
  await pick('sort','falling')
  const ratings=(await p.locator('#matches>.beasts .cr-seal').allTextContents()).map(t=>Number(t.replace(/\D/g,'')))
  assert.ok(ratings.length>2&&ratings.every(n=>n>=10&&n<=13),'CR range: '+ratings)
  assert.deepEqual(ratings,[...ratings].sort((a,b)=>b-a))
  await pick('sort','rising')
  assert.equal(await p.locator('#matches>.beasts .cr-seal').first().textContent().then(t=>t.replace(/\D/g,'')),'10')
  await lib('kind','dragon')
  assert.ok(await count()>ratings.length)
  await lib('clear')
  assert.equal(await count(),all)
  await p.locator('#filter').fill('zzzz')
  await p.getByText('No such creature').waitFor()
  await lib('clear')

  // The star keeps the place, and the short shelf shows it first.
  await p.locator('#filter').fill('owlbear')
  await lib('star','monsters/owlbear')
  await told('Owlbear is now a favourite')
  assert.equal(await p.locator('#filter').inputValue(),'owlbear')
  await lib('clear')
  await p.locator('.short-shelf').filter({hasText:'Favourites'}).locator('.name').filter({hasText:'Owlbear'}).waitFor()

  // The chosen view is there after a reload.
  await lib('show-as','folio')
  await p.locator('.library[data-view=folio] .entry').first().waitFor()
  await p.reload()
  await go('Monsters')
  await p.locator('.library[data-view=folio] .entry').first().waitFor()
  await fits('folio');await touchable('folio')
  await lib('show-as','gallery')
  await p.reload()
  await go('Monsters')
  await p.locator('.library[data-view=gallery] .beast').first().waitFor()
}

async function openCard(title,id){
  await go('Monsters')
  // After a reload the address is there before the page is. Only then can it be seen what is open.
  await p.locator('.library[data-page=monsters]').waitFor()
  if(await p.locator('.gallery').count()===0){if(await at('back').isVisible())await lib('back');else await lib('show-as','gallery')}
  await p.locator('#filter').fill(title)
  await p.locator('#matches .beast-open'+(id?'[data-key="'+id+'"]':'')).first().click()
  await reading(title)
}

async function dice(where){
  await openCard('Adult Black Dragon','monsters/adult-black-dragon')
  const stored=await p.locator('.reading .creature').innerText()
  for(const text of ['+11','13 (2d6 + 6)','Recharge 5'])assert.ok(stored.includes(text),'the stat block lost '+text)
  const roll=name=>p.locator('.reading .roll[title^="Roll '+name+'"]').first()
  await roll('Rend to hit').click()
  let n=Number(await total())
  assert.ok(n>=12&&n<=31)
  await lib('dice-mode','advantage')
  await roll('Str save').click()
  await p.locator('#tray').filter({hasText:/d20 \[\d+, \d+\].*advantage/}).waitFor()
  await lib('dice-mode','disadvantage')
  await roll('Dex check').click()
  await p.locator('#tray').filter({hasText:/d20 \[\d+, \d+\].*disadvantage/}).waitFor()
  await lib('dice-mode','normal')
  if(await at('dice-critical').getAttribute('aria-pressed')==='false')await lib('dice-critical')
  await roll('Rend, slashing').click()
  await p.locator('#tray').filter({hasText:'4d6'}).filter({hasText:'dice doubled'}).waitFor()
  await lib('dice-critical')
  await roll('Initiative').click()
  await roll('Perception').click()
  await roll('Acid Breath: 1d6').click()
  await p.locator('#tray em').filter({hasText:/It recharges|Not yet/}).waitFor()
  // From the keyboard, and the focus stays where it was.
  await roll('Stealth').focus()
  await p.keyboard.press('Enter')
  await p.locator('#tray strong').filter({hasText:'Stealth'}).waitFor()
  assert.match(await p.evaluate(()=>document.activeElement.title),/Stealth/)
  await fits('stat block');await touchable('stat block')
  // A narrow window keeps the words of the tray on lines of their own width.
  if(where==='desk'){
    for(const width of [830,1024]){
      await p.setViewportSize({width,height:900})
      assert.ok(await p.locator('#tray .tray-last').evaluate(el=>el.getBoundingClientRect().width>200&&el.getBoundingClientRect().height<90),'the tray is squeezed at '+width)
      await fits('stat block at '+width)
    }
    await p.setViewportSize({width:1440,height:900})
  }
  await shot('dice-'+where)
  await p.locator('.tray-log summary').click()
  await roll('Stealth').click()
  assert.notEqual(await p.locator('.tray-log').getAttribute('open'),null,'the earlier rolls closed')
  assert.equal(await p.locator('.tray-log li').count(),7)
  // The breath is a saving throw, and a critical hit does not follow the DM to another creature.
  await lib('dice-critical')
  await roll('Acid Breath, acid').click()
  await p.locator('#tray').filter({hasText:'Not doubled'}).waitFor()
  await lib('dice-clear')
  await p.locator('#tray .hint').waitFor()
  // A copy of the page still has the numbers.
  const copied=await p.evaluate(()=>{
    const range=document.createRange();range.selectNodeContents(document.querySelector('.reading .creature'))
    const s=getSelection();s.removeAllRanges();s.addRange(range);const text=s.toString();s.removeAllRanges();return text
  })
  assert.match(copied,/Attack Roll: \+11, reach 10 ft\. Hit: 13 \(2d6 \+ 6\) Slashing damage/)
}

async function fights(where){
  const names=async()=>(await p.locator('.foes strong').allInnerTexts())
  await openCard('Goblin Warrior')
  await p.locator('.reading [name=count]').fill('0')
  await lib('fight')
  await told('Choose between 1 and 100')
  await p.locator('.reading [name=prep]').selectOption('')
  await p.locator('.reading [name=count]').fill('3')
  await lib('fight')
  await p.locator('.war[data-view=setup]').waitFor()
  assert.deepEqual(await names(),['Goblin Warrior'])
  assert.equal(await p.locator('.foes .stepper b').innerText(),'3')
  const made=(await encounters()).find(r=>r.title==='Goblin Warrior encounter')
  assert.deepEqual([made.fields.foes.length,made.fields.foes[0].count],[1,3])
  assert.equal(made.fields.fight.units.every(u=>u.placed||u.initiative),true)
  // The fight itself is tested in combat.browser.mjs. Here somebody is wounded, so that the next creature can join.
  await p.locator('[data-fold=guest] summary').click()
  await p.locator('form[data-form=guest] [name=name]').fill('Watchman')
  await p.locator('form[data-form=guest] [name=hp]').fill('20')
  await p.locator('form[data-form=guest] button').click()
  await p.locator('[data-war=begin]').click()
  await p.locator('.war[data-view=fight]').waitFor()
  await p.locator('.fighter').filter({hasText:'Goblin Warrior 1'}).click()
  await p.locator('.hit [name=points]').fill('6')
  await p.locator('.hit [value=hurt]').click()
  await go('Monsters')

  // One tap on a card joins the fight that is running and leaves the wounded wounded.
  const before=(await encounters()).find(r=>r.id===made.id).fields.fight
  await go('Monsters')
  if(await at('back').isVisible().catch(()=>false))await lib('back')
  await p.locator('#filter').fill('ogre')
  await lib('quick-fight','monsters/ogre')
  await p.locator('.war[data-view=fight]').waitFor()
  await p.locator('.fighter').filter({hasText:'Ogre'}).waitFor()
  const after=(await encounters()).find(r=>r.id===made.id)
  assert.equal(after.fields.fight.units.length,5)
  for(const u of before.units)assert.deepEqual(after.fields.fight.units.find(x=>x.key===u.key),u)

  // Adding only prepares: another encounter, no tracker.
  await openCard('Ogre','monsters/ogre')
  await p.locator('.reading [name=prep]').selectOption({label:'Under the pier'})
  await p.locator('.reading [name=count]').fill('2')
  await lib('add')
  await told('added to Under the pier')
  await reading('Ogre')
  const pier=(await encounters()).find(r=>r.title==='Under the pier')
  assert.deepEqual([pier.fields.foes[0].count,pier.fields.fight],[2,undefined])
  // The same encounter is ready for the next creature.
  assert.equal(await p.locator('.reading [name=prep]').inputValue(),pier.id)
  await p.locator('.reading [name=count]').fill('7')

  // Another theme keeps the creature and what was filled in.
  await p.evaluate(()=>document.querySelector('[data-action=theme]').click())
  await reading('Ogre')
  await p.waitForFunction(()=>document.querySelector('.reading [name=count]')?.value==='7')
  assert.equal(await p.locator('.reading [name=prep]').inputValue(),pier.id)
  await p.evaluate(()=>document.querySelector('[data-action=theme]').click())
  await reading('Ogre')

  // Back closes the creature, Forward opens it again, and only then does Back leave the chapter.
  await p.goBack()
  await p.locator('.gallery').waitFor()
  await p.goForward()
  await reading('Ogre')
  await lib('fight')
  await p.locator('.war[data-view=setup]').waitFor()
  await p.goBack()
  await p.locator('.war[data-view=fights]').waitFor()
  await p.goBack()
  await reading('Ogre')
  await p.goBack()
  await p.locator('.gallery').waitFor()
}

const picture=async(color,width=2400,height=1600)=>Buffer.from(await p.evaluate(async([color,width,height])=>{
  const c=Object.assign(document.createElement('canvas'),{width,height}),x=c.getContext('2d')
  x.fillStyle=color;x.fillRect(0,0,width,height)
  return [...new Uint8Array(await (await new Promise(done=>c.toBlob(done,'image/png'))).arrayBuffer())]
},[color,width,height]))
const shown=()=>p.waitForFunction(()=>document.querySelector('.beside img[src^="blob:"]')?.naturalWidth>0)
const color=()=>p.locator('.beside img').evaluate(img=>{
  const c=document.createElement('canvas');c.width=c.height=1;const x=c.getContext('2d');x.drawImage(img,0,0,1,1);return [...x.getImageData(0,0,1,1).data].slice(0,3)
})
async function pictures(where){
  const upload=async(hue)=>p.locator('.reading input[name=picture]').setInputFiles({name:'x.png',mimeType:'image/png',buffer:await picture(hue)})
  await openCard('Owlbear','monsters/owlbear')
  await upload('#c01010')
  await told('Your picture of Owlbear is saved')
  await shown()
  assert.deepEqual(await p.locator('.beside img').evaluate(i=>[i.naturalWidth,i.naturalHeight]),[1400,933])
  await upload('#1010c0')
  await p.waitForFunction(()=>true)
  await p.waitForTimeout(400)
  await shown()
  assert.ok((await color())[2]>150,'the picture was not replaced')
  assert.equal((await rows()).filter(r=>r.fields.pictureOf).length,1)
  await openCard(own)
  await upload('#10a010')
  await told('Your picture of '+own+' is saved')
  await shown()
  await shot('picture-'+where)
  assert.ok((await rows()).find(r=>r.title===own).imageId)
  await p.reload()
  await openCard('Owlbear','monsters/owlbear')
  await shown()

  // A picture that is still being read does not close a form that was opened in the meantime.
  const before=(await rows()).length
  await p.evaluate(()=>{const real=createImageBitmap;window.createImageBitmap=async(...a)=>{await new Promise(done=>setTimeout(done,700));window.createImageBitmap=real;return real(...a)}})
  await upload('#101010')
  await lib('copy')
  await p.locator('#feature form [name=title]').fill('Unsaved owl')
  await told('was not saved')
  assert.equal(await p.locator('#feature form [name=title]').inputValue(),'Unsaved owl')
  assert.equal((await rows()).length,before)
  p.once('dialog',d=>d.accept())
  await lib('back')
  await reading('Owlbear')

  // The record behind the picture is not a rule and not a search result.
  await go('Rules')
  await p.locator('#filter').fill('Picture of')
  await p.locator('#count').filter({hasText:/^0|No/}).waitFor()
  await p.locator('[data-action=search]').first().click()
  await p.locator('#query').fill('Picture of Owlbear')
  await p.waitForTimeout(500)
  assert.equal(await p.locator('#modal .row').filter({hasText:'Picture of'}).count(),0)
  await p.keyboard.press('Escape')
}
/** Carries the vault to a clean browser. */
async function carried(){
  await go('Vault')
  const [pack]=await Promise.all([p.waitForEvent('download'),p.locator('[data-action=export]').first().click()])
  const file=output+'/monsters.grimoirepack'
  await pack.saveAs(file)
  await p.context().close()
  await open(false)
  await restore(file)
  for(const title of ['Owlbear',own]){await openCard(title);await shown()}
  assert.ok((await color())[1]>100)
  await openCard('Owlbear','monsters/owlbear')
  assert.ok((await color())[2]>150)
  await lib('unpicture')
  await told('The picture of Owlbear is removed')
  await p.waitForFunction(()=>!document.querySelector('.beside img[src^="blob:"]'))
  await openCard(own)
  await lib('unpicture')
  await told('is removed')
}

const hound='Bog Hound\nMedium Beast, Unaligned\nAC 13\nHP 22 (4d8 + 4)\nSpeed 40 ft., Swim 30 ft.\nSTR 14 +2 +2 DEX 15 +2 +2 CON 12 +1 +1 INT 3 −4 −4 WIS 12 +1 +1 CHA 7 −2 −2\n'+
  'Skills Perception +3\nSenses Darkvision 60 ft.; Passive Perception 13\nLanguages None\nCR 1/2 (XP 100; PB +2)\nTraits\nPack Tactics. The hound has Advantage on attack rolls if an ally is within 5 feet of the target.\n'+
  'Actions\nBite. Melee Attack Roll: +4, reach 5 ft. Hit: 7 (2d4 + 2) Piercing damage.'
async function pasted(where){
  await go('Monsters')
  if(await at('back').isVisible().catch(()=>false))await lib('back')
  await lib('paste')
  await p.locator('[name=block]').fill('Not a creature')
  await p.locator('.paste button.primary').click()
  await p.waitForFunction(()=>document.querySelector('#paste-error').textContent.length>10)
  await fits('paste')
  await p.locator('[name=block]').fill(hound)
  await p.locator('.paste button.primary').click()
  const field=name=>p.locator('#feature form [name="'+name+'"]')
  assert.deepEqual([await field('title').inputValue(),await field('ac').inputValue(),await field('hp').inputValue(),await field('actions[0].attack.bonus').inputValue()],
    ['Bog Hound','13','22','4'])
  // The balance check follows the form.
  const verdict=p.locator('#brew-check .verdict')
  const first=await verdict.innerText()
  await field('hp').fill('300')
  await p.waitForFunction(old=>document.querySelector('#brew-check .verdict').innerText!==old,first)
  const cr=await at('use-cr').getAttribute('data-key')
  await fits('monster form')
  await p.locator('#brew-check').scrollIntoViewIfNeeded()
  await shot('estimate-'+where)
  await lib('use-cr')
  assert.equal(await field('cr').inputValue(),cr)
  await verdict.filter({hasText:'matches'}).waitFor()
  await p.locator('#feature form button.primary').click()
  await reading('Bog Hound')
  const saved=(await rows()).find(r=>r.title==='Bog Hound').fields.brew
  assert.deepEqual([saved.hp,saved.cr],[300,cr])
  const check=p.locator('.reading .estimate')
  assert.equal(await check.locator('details').getAttribute('open'),null)
  await check.locator('summary').click()
  await check.locator('h4').filter({hasText:'Defence'}).waitFor()
  await fits('sums')
}

async function keyboard(){
  await go('Monsters')
  await lib('show-as','gallery')
  await p.locator('.beast').first().waitFor()
  await p.locator('body').press('/')
  assert.equal(await p.evaluate(()=>document.activeElement.id),'filter')
  await p.keyboard.type('f/f')
  assert.equal(await p.locator('#filter').inputValue(),'f/f')
  await p.locator('#filter').fill('giant')
  await p.keyboard.press('ArrowDown')
  const key=()=>p.evaluate(()=>document.activeElement.dataset.key)
  const list=await p.locator('#matches>.beasts .beast-open').evaluateAll(all=>all.map(x=>x.dataset.key))
  assert.equal(await key(),list[0])
  await p.keyboard.press('ArrowRight')
  assert.equal(await key(),list[1])
  await p.keyboard.press('ArrowDown')
  assert.ok(list.indexOf(await key())>2)
  await p.keyboard.press('ArrowUp')
  assert.equal(await key(),list[1])
  await p.keyboard.press('f')
  await told('is now a favourite')
  assert.equal(await key(),list[1])
  await p.keyboard.press('Enter')
  await p.locator('.library[data-view=folio] .reading h2').waitFor()
  await p.waitForFunction(()=>document.activeElement.matches('.entry[aria-current]'))
  const before=await p.locator('.reading h2').first().innerText()
  await p.keyboard.press('ArrowDown')
  await p.waitForFunction(old=>document.querySelector('.reading h2').innerText!==old,before)
  await p.keyboard.press('Escape')
  await p.locator('.gallery').waitFor()
  assert.ok(await p.evaluate(()=>document.activeElement.matches('.beast-open')),'the focus is lost')
}

/** Fills the vault with invented creatures and measures the work of a key press, and the time until it is on the screen. */
async function speed(){
  const all=seed(),[campaign,,model]=all,file=output+'/monsters-many.grimoirepack'
  for(let i=0;i<many;i++)all.push({...model,id:crypto.randomUUID(),campaignId:campaign.id,title:['Reed','Salt','Ash','Gloam'][i%4]+' creature '+i})
  writeFileSync(file,Buffer.from(await (await exportPack({records:all,assets:[],version:1},true)).arrayBuffer()))
  await p.context().close()
  await open(false)
  p.setDefaultTimeout(60000)
  await restore(file)
  await p.reload()
  await go('Monsters')
  await p.waitForFunction(n=>Number(document.querySelector('#count')?.textContent.replace(/\D/g,''))>=n,many,{timeout:30000})
  // Other tests may run beside this one, so each search is made three times and the fastest counts.
  const times=await p.evaluate(async()=>{
    const box=document.querySelector('#filter'),out=[]
    for(const word of ['s','sa','salt','salt c','dragon','ash creature 77','']){
      const works=[],paints=[]
      for(let i=0;i<3;i++){
        box.value=word
        const from=performance.now()
        box.dispatchEvent(new Event('input',{bubbles:true}))
        document.body.getBoundingClientRect()
        works.push(performance.now()-from)
        await new Promise(done=>requestAnimationFrame(()=>setTimeout(done)))
        paints.push(performance.now()-from)
      }
      out.push([word,Math.round(Math.min(...works)),Math.round(Math.min(...paints))])
    }
    return out
  })
  console.log(many+' creatures, [search, ms of work, ms until painted]: '+JSON.stringify(times))
  assert.ok(times.every(([,work])=>work<100),'a search takes 100 ms or more')
  assert.ok(await p.locator('.beast').count()<200,'the gallery draws too many cards at once')
}

try{
  const file=output+'/monsters-seed.grimoirepack'
  writeFileSync(file,Buffer.from(await (await exportPack({records:seed(),assets:[],version:1},true)).arrayBuffer()))
  for(const phone of [false,true]){
    const where=phone?'phone':'desk'
    await open(phone)
    await restore(file)
    await gallery(where)
    await dice(where)
    await fights(where)
    await pasted(where)
    await pictures(where)
    console.log('Gallery, dice, fights, paste, balance and pictures work: '+where)
    if(phone)await p.context().close()
    else{await carried();await keyboard();console.log('Pictures survive export and import, and the keyboard works');await speed();await p.context().close()}
  }
  assert.deepEqual(errors,[])
}catch(error){
  console.error(errors,(await p.locator('body').innerText().catch(()=>'')).slice(-700))
  await p.screenshot({path:output+'/monsters-failure.png'}).catch(()=>{})
  throw error
}finally{
  await browser.close()
  server.httpServer.close()
}
