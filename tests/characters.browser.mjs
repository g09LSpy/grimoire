// The Characters chapter used like a DM does: by clicking and typing, with a mouse at a desk and a finger on a phone.
import {chromium} from 'playwright'
import {preview} from 'vite'
import assert from 'node:assert/strict'
import {mkdirSync} from 'node:fs'
const port=Number(process.env.GRIMOIRE_TEST_PORT)||4173

mkdirSync('screenshots',{recursive:true})
const server=await preview({preview:{host:'127.0.0.1',port,strictPort:true}})
const browser=await chromium.launch({executablePath:process.env.CHROMIUM||undefined})
const errors=[]
let p
const button=key=>p.locator(`[data-hero="${key}"]`).first()
const starting=key=>p.locator(`[data-hero^="${key}"]`).first()
const hero=key=>button(key).click()
const characters=()=>p.locator('[data-action="go"][data-id="Characters"]:visible').first().click()
const page=()=>p.locator('.hero-page').waitFor()
const party=()=>p.locator('.banners').waitFor()
const card=name=>p.locator('.hero-banner-card').filter({hasText:name})
const fits=async what=>assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=document.documentElement.clientWidth),what+' scrolls sideways')
const heroes=()=>p.evaluate(()=>new Promise((resolve,reject)=>{
  const open=indexedDB.open('grimoire-dm')
  open.onerror=()=>reject(open.error)
  open.onsuccess=()=>{const all=open.result.transaction('records').objectStore('records').getAll();all.onsuccess=()=>resolve(all.result.filter(r=>r.fields.hero));open.result.close()}
}))
const stored=async name=>(await heroes()).find(r=>r.title===name)
async function snapshot(file){
  await p.evaluate(()=>document.fonts.ready)
  await p.screenshot({path:'screenshots/'+file+'.png'})
}

async function create(name){
  await hero('quick')
  await p.locator('[data-h="name"]').fill('')
  await p.locator('[data-h="name"]').pressSequentially(name)
  await hero('save');await page()
  assert.equal(await p.locator('.hero-page h2').textContent(),name)
}

/** A Fighter built step by step, so that every number is known. */
async function guided(name){
  await hero('guided')
  await p.locator('[data-h="name"]').pressSequentially(name)
  await p.locator('[data-h="class"]').selectOption('Fighter')
  await p.locator('[data-h="player"]').pressSequentially('Sam')
  await hero('tab:1')
  await p.locator('[data-h="species"]').selectOption('Orc');await p.locator('[data-h="background"]').selectOption('Soldier')
  await hero('tab:2')
  await p.locator('[data-h="method"]').selectOption('Manual')
  for(const [i,n] of [15,13,14,8,12,10].entries())await p.locator(`[data-h="score:${i}"]`).fill(String(n))
  await hero('tab:6')
  assert.ok(await p.locator('.open-choice').count()>=3,'the choices of level 1 stand open')
  // One of a short list by hand, and the rest by the app.
  await p.locator('.open-choice .option').filter({hasText:'Defense'}).click()
  await p.locator('.choice').filter({hasText:'Fighting Style'}).filter({hasText:'Defense'}).waitFor()
  await hero('fill')
  await p.getByText('Every choice is made').waitFor()
  await hero('save');await page()
}

async function levelling(name){
  await starting('level-up:').click();await p.locator('.rise').waitFor()
  await hero('rise-hp:Typed')
  await p.locator('[data-rise=typed]').pressSequentially('99')
  await p.locator('#gain').filter({hasText:'from 1 to 10'}).waitFor()
  await p.locator('[data-rise=typed]').press('Backspace')
  assert.match(await p.locator('#gain').innerText(),/^\+1[01]/)
  await hero('rise-hp:Roll');await hero('rise-hp:Average')
  // A look at another class leaves nothing behind.
  await p.locator('.other-class summary').click()
  await p.locator('[data-rise=klass]').selectOption('Wizard')
  await p.getByText('The rules ask for this').waitFor()
  await starting('rise-class:Fighter').click()
  await p.locator('.eyebrow').filter({hasText:'Fighter 2'}).waitFor()
  await hero('rise-save');await page()
  for(const n of [3,4]){
    await starting('level-up:').click();await p.locator('.rise').waitFor()
    if(n===3){
      await p.locator('.option').filter({hasText:'Champion'}).click()
      await p.locator('.choice').filter({hasText:'Champion'}).waitFor()
      await snapshot('characters-level')
    }else{
      await p.locator('.option').filter({hasText:'Ability Score Improvement'}).click()
      const raise=p.locator('.open-choice .chip').filter({hasText:'Strength'})
      await raise.click();await p.locator('.chip,.choice .said').filter({hasText:'Strength'}).first().waitFor()
      const again=p.locator('.open-choice .chip').filter({hasText:'Strength'})
      if(await again.count())await again.click()
    }
    const rest=button('fill')
    if(await rest.count())await rest.click()
    await hero('rise-save');await page()
  }
  const h=(await stored(name)).fields.hero
  assert.deepEqual([h.levels.length,h.paths.Fighter],[4,'Champion'])
  await p.locator('.picked').filter({hasText:/STR \+[12]/}).waitFor()
  // Nothing was touched, so nothing is asked. Cancelling keeps the level as it was.
  await starting('level-up:').click();await p.locator('.rise').waitFor()
  await hero('rise-cancel');await page()
  assert.equal((await stored(name)).fields.hero.levels.length,4)
}

async function onePage(){
  const line=p.locator('#numbers .health strong'),full=Number(await line.textContent())
  await hero('track:hp:-5')
  assert.equal(Number(await line.textContent()),full-5,'the numbers above follow the table')
  await p.locator('.trackers [data-hero^="track:use:"]').first().click()
  const rule=p.locator('details.rule').first()
  await rule.locator('summary').click();assert.ok(await rule.locator('.writing').isVisible())
  await starting('company:').click();await p.locator('[data-hero^="company:"][aria-pressed=false]').waitFor()
  await starting('company:').click();await p.locator('[data-hero^="company:"][aria-pressed=true]').waitFor()
  await hero('face');await p.locator('#faces .faces button').nth(3).click()
  await p.locator('#faces').waitFor({state:'detached'}).catch(()=>{});await page()
  const [file]=await Promise.all([p.waitForEvent('download'),hero('export')])
  assert.equal(file.suggestedFilename(),'Grimoire-character.json')
  // The printed sheet is the only thing on paper.
  await p.emulateMedia({media:'print'})
  assert.ok(await p.locator('.hero-sheet').isVisible());assert.ok(!await p.locator('.trackers').isVisible())
  await p.emulateMedia({media:'screen'})
  assert.ok(!await p.locator('.hero-sheet').isVisible())
  return full
}

async function together(name,full){
  await hero('back');await party()
  await card(name).locator('.health strong').filter({hasText:String(full-5)}).waitFor()
  await hero('party-short')
  const mine=p.locator('.gathering li').filter({hasText:name})
  await mine.locator('[data-rest]').fill('1')
  await hero('party-apply');await p.locator('#notice').filter({hasText:'Roll the Hit Dice'}).waitFor()
  await hero('party-roll')
  await mine.locator('.what').filter({hasText:'Hit Points'}).waitFor()
  await hero('party-apply')
  await hero('party-undo')
  await card(name).locator('.health strong').filter({hasText:String(full-5)}).waitFor()
  await hero('party-long');await hero('party-cancel')
  await hero('party-long');await hero('party-apply')
  await card(name).locator('.health strong').filter({hasText:String(full)}).waitFor()
  await hero('party-xp')
  await p.locator('#xp-amount').pressSequentially('6500');await hero('party-each')
  await card(name).getByText('Ready for level 5').waitFor()
  await hero('party-xp');await p.locator('#xp-amount').fill('20');await hero('party-share')
  await p.locator('.gathering').waitFor({state:'detached'})
  assert.match((await stored(name)).fields.hero.progress,/^9210 XP/)
}

async function hooks(name){
  await hero('view:hooks')
  const line=p.locator('.threads>li').filter({hasText:name})
  await line.locator('[data-hero^="hooks:"]').click()
  await p.locator('.hook-form textarea[name=hooks]').pressSequentially('A sister who <b>never</b> wrote back.')
  await p.locator('.hook-form textarea[name=secrets]').pressSequentially('She serves the drowned king.')
  await p.getByRole('button',{name:'Keep these'}).click()
  await line.getByText('A sister who <b>never</b> wrote back.').waitFor()
  await line.locator('[data-hero^="light:"]').click()
  await line.getByText('Had the spotlight today').waitFor()
  // Typed text survives a tap elsewhere, another chapter and a reload.
  await line.locator('[data-hero^="hooks:"]').click()
  await p.locator('.hook-form textarea[name=goals]').pressSequentially('Find her.')
  await p.locator('.threads>li').filter({hasNotText:name}).locator('[data-hero^="light:"]').first().click()
  await p.locator('[data-action=theme]:visible').first().click()
  await p.reload();await hero('view:hooks')
  assert.equal(await p.locator('.hook-form textarea[name=goals]').inputValue(),'Find her.')
  p.once('dialog',d=>d.accept());await starting('hook-cancel:').click()
  await p.locator('.hook-form').waitFor({state:'detached'})
  await line.locator('[data-hero^="open:"]').click();await page()
  await p.getByText('She serves the drowned king.').waitFor()
}

/** Typing on without waiting, the way quick fingers do. */
async function quickFingers(){
  await hero('view:party');await hero('guided')
  await p.locator('[data-h="name"]').pressSequentially('Tarn Reed')
  await p.locator('[data-h="class"]').focus();await Promise.all(['W','i','z'].map(k=>p.keyboard.press(k)))
  await p.locator('[data-h="player"]').focus();await p.keyboard.type('Samuel',{delay:40})
  assert.equal(await p.locator('[data-h="player"]').inputValue(),'Samuel')
  assert.equal(await p.locator('[data-h="class"]').inputValue(),'Wizard')
  await p.locator('[data-h="class"]').selectOption('Fighter')
  await hero('tab:6')
  const name=p.locator('[data-pick]:visible').first(),id=await name.getAttribute('data-pick')
  const [one,two]=await name.evaluate(el=>[...el.list.options].slice(2,4).map(o=>o.value))
  const kept=text=>p.locator(`[data-hero^="pick:"]`).filter({hasText:text}).first().waitFor()
  await name.click();await p.keyboard.type(one);await p.keyboard.press('Tab')
  await kept(one)
  assert.notEqual(await p.evaluate(()=>document.activeElement.tagName),'BODY','Tab keeps its place')
  // One press on Save is enough, with a name still in the field.
  await p.locator(`[data-pick="${id}"]`).click();await p.keyboard.type(two)
  const save=p.locator('[data-hero="save"]').last()
  await save.scrollIntoViewIfNeeded()
  const box=await save.boundingBox()
  await p.mouse.move(box.x+box.width/2,box.y+box.height/2);await p.mouse.down();await p.waitForTimeout(80);await p.mouse.up()
  await page()
  const saved=(await stored('Tarn Reed')).fields.hero
  assert.ok(saved.mastery.includes(one)&&saved.mastery.includes(two),saved.mastery)
  // An old draft of the hooks leaves alone what was written elsewhere since.
  const line=p.locator('.threads>li').filter({hasText:'Tarn Reed'})
  await hero('back');await hero('view:hooks')
  await line.locator('[data-hero^="hooks:"]').click()
  await p.locator('.hook-form textarea[name=goals]').pressSequentially('Win the cup.')
  await line.locator('[data-hero^="open:"]').click();await page()
  await starting('edit:').click();await hero('tab:0')
  for(const i of [0,1,2,3,4,5,6,7,8]){
    await hero('tab:'+i)
    if(await p.locator('[data-h="secrets"]').count())break
  }
  await p.locator('[data-h="secrets"]').pressSequentially('Owes the guild.')
  await hero('save');await page();await hero('back')
  if(!await p.locator('.hook-form').count())await hero('view:hooks')
  await p.getByRole('button',{name:'Keep these'}).click()
  await line.getByText('Win the cup.').waitFor()
  assert.equal((await stored('Tarn Reed')).fields.hero.secrets,'Owes the guild.')
}

/** Two picks from two lists straight after the app opened. */
async function atOnce(){
  await p.reload();await hero('guided')
  await p.locator('[data-h="class"]').selectOption('Wizard');await p.locator('[data-h="startLevel"]').selectOption('4')
  assert.equal(await p.locator('[data-h="class"]').inputValue(),'Wizard');assert.equal(await p.locator('[data-h="startLevel"]').inputValue(),'4')
  p.once('dialog',d=>d.accept());await hero('back')
}

async function address(){
  await p.reload();await page()
  await p.goBack();await p.locator('.company-tabs').waitFor()
  await p.goForward();await page()
  await characters();await p.locator('.company-tabs').waitFor()
}

async function spells(){
  await hero('guided')
  // The whole word counts, not its first letter. The keys go together, or a slow test machine makes a pause of its own.
  await p.locator('[data-h="class"]').focus();await Promise.all(['W','i','z'].map(k=>p.keyboard.press(k)))
  await p.getByText('Wizard · Reference').first().waitFor()
  await hero('tab:5')
  const book=p.locator('#spellbook')
  await book.locator('input[type=search]').fill('Fireball')
  assert.equal(await book.getByLabel('Select Fireball',{exact:true}).count(),0,'a level 3 spell does not fit yet')
  await book.getByRole('button',{name:'Clear filters'}).click()
  assert.equal(await book.getByLabel('Only what fits').isChecked(),false,'every filter is off')
  await book.locator('input[type=search]').fill('Fireball')
  await book.getByLabel('Select Fireball',{exact:true}).check()
  await book.getByLabel('Selected only').check()
  assert.equal(await book.locator('.hero-spells .row').count(),1)
  await fits('The spell list')
  await snapshot('characters-spells')
  p.once('dialog',d=>d.dismiss());await hero('back')
  assert.ok(await book.isVisible(),'unsaved work stays when the DM says no')
  p.once('dialog',d=>d.accept());await hero('back')
  await p.locator('.company-tabs').waitFor()
}

try{
  for(const [size,options] of Object.entries({desk:{viewport:{width:1366,height:920}},phone:{viewport:{width:390,height:844},hasTouch:true,isMobile:true}})){
    const context=await browser.newContext(options)
    p=await context.newPage()
    p.setDefaultTimeout(9000)
    p.on('pageerror',err=>errors.push(err.message))
    await p.goto('http://127.0.0.1:'+port+'/#/characters')
    await p.getByText('Nobody has set out yet').waitFor()
    await create('Mira Thornwick');await hero('back');await party()
    await guided('Doran Ashvale');await fits('The page');await snapshot('characters-page-'+size)
    await levelling('Doran Ashvale')
    const full=await onePage()
    await together('Doran Ashvale',full);await fits('The party');await snapshot('characters-party-'+size)
    await hooks('Doran Ashvale');await fits('The page with hooks')
    await address()
    await quickFingers()
    await atOnce()
    await hero('view:ledger')
    assert.equal(await p.locator('.hero-card').count(),3)
    await fits('The ledger')
    await spells()
    await context.close()
    console.log('Characters used on a '+size)
  }
  assert.deepEqual(errors,[])
}catch(err){
  await snapshot('characters-failure')
  console.error((await p.locator('body').innerText()).slice(0,1600),errors)
  throw err
}finally{
  await browser.close()
  server.httpServer.close()
}
