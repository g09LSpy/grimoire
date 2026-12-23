// One evening from the first idea to the recap, at a desk and on a phone, with real typing and clicks.
// GRIMOIRE_RECORDS=10000 changes how many extra entries the speed check adds.
import {chromium} from 'playwright'
import {preview} from 'vite'
import assert from 'node:assert/strict'
import {mkdirSync,readFileSync,writeFileSync} from 'node:fs'
import {entry} from '../src/core/journal.ts'
import {blank} from '../src/features/characters/draft.ts'
import {foe,hydrate} from '../src/features/library/data.ts'
import {exportPack} from '../src/packs/pack.ts'

const port=Number(process.env.GRIMOIRE_TEST_PORT)||4197
const output=process.env.GRIMOIRE_SCREENSHOTS||'screenshots'
const many=Number(process.env.GRIMOIRE_RECORDS)||10000
mkdirSync(output,{recursive:true})
const server=await preview({preview:{host:'127.0.0.1',port,strictPort:true}})
const browser=await chromium.launch({executablePath:process.env.CHROMIUM||undefined})
const errors=[]
let p,context
const url='http://127.0.0.1:'+port+'/'
async function open(phone){
  context=await browser.newContext({viewport:phone?{width:390,height:844}:{width:1440,height:900},hasTouch:phone,reducedMotion:'reduce',deviceScaleFactor:Number(process.env.GRIMOIRE_SCALE)||1})
  p=await context.newPage()
  p.on('pageerror',err=>errors.push(err.message))
  p.setDefaultTimeout(8000)
  await p.goto(url)
}
const go=async tab=>{
  await p.evaluate(hash=>{location.hash=hash},'#/'+tab.toLowerCase())
  await p.locator('body[data-tab='+tab.toLowerCase()+']').waitFor()
}
const at=(op,key)=>p.locator('[data-eve="'+op+'"]'+(key===undefined?'':'[data-key="'+key+'"]')).filter({visible:true}).first()
const eve=(op,key)=>at(op,key).click()
const told=text=>p.locator('#notice').filter({hasText:text}).waitFor()
const saved=()=>p.locator('.saving').filter({hasText:'Saved'}).waitFor()
const field=name=>p.locator('[data-field="'+name+'"]')
const secret=n=>p.locator('.secrets textarea').nth(n),event=n=>p.locator('.log-edit textarea').nth(n)
const adder=group=>p.locator('form[data-form=add][data-key='+group+']')
const part=id=>p.locator('[data-part='+id+']').first()
/** Types and presses Enter, as a person does. */
async function add(group,...titles){
  for(const title of titles){
    await adder(group).locator('input').click()
    await p.keyboard.type(title)
    await p.keyboard.press('Enter')
    await part(group).getByText(title).first().waitFor()
  }
}
const shot=async name=>{await p.evaluate(()=>document.fonts.ready);await p.waitForTimeout(250);await p.screenshot({path:output+'/session-'+name+'.png',fullPage:!!process.env.GRIMOIRE_FULL})}
const fits=async where=>assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),where+' overflows sideways')
const isPhone=()=>p.viewportSize().width<700
async function touchable(where){
  await fits(where)
  if(!isPhone())return
  const small=await p.evaluate(()=>[...document.querySelectorAll('.evening :is(button:not(.inline-link),select,summary,textarea,input:not([type=checkbox]),label:has([type=checkbox])),.tables-page :is(button,input)')]
    .filter(el=>el.checkVisibility()).map(el=>[(el.getAttribute('aria-label')||el.textContent).trim().slice(0,30),el.getBoundingClientRect()])
    .filter(([,r])=>r.height&&r.height<43.5).map(([text,r])=>text+' '+Math.round(r.height)))
  assert.deepEqual(small,[],where+' has targets that are too small')
}
// Taking in 10,000 entries keeps the page busy, and on a slow machine a click only returns when that is over.
async function restore(rows){
  const file=output+'/session.grimoirepack'
  writeFileSync(file,Buffer.from(await (await exportPack({records:rows.map((r,_,all)=>({...r,campaignId:all[0].id})),assets:[]})).arrayBuffer()))
  await p.locator('[data-action=import]').first().click()
  await p.locator('#source').setInputFiles(file)
  await p.locator('#modal [type=submit]').click({timeout:60000})
  await p.locator('.review').first().waitFor({timeout:60000})
  await p.locator('#modal [type=submit]').click({timeout:60000})
  await p.locator('#modal').waitFor({state:'hidden',timeout:60000})
}
const bestiary=JSON.parse(readFileSync('src/data/rules/monsters.json','utf8')).map(hydrate)
const beast=(title,count)=>({...foe(bestiary.find(x=>x.title===title)),count})
const sheet=(name,calling,level)=>entry('Characters',name,'',{hero:{...blank(),levels:Array(level).fill(calling),species:'Human',method:'Manual',scores:[14,12,14,10,12,10],bonus:Array(6).fill(0)}})
const people=()=>[sheet('Mira Vane','Cleric',3),sheet('Tobin Ash','Fighter',3),sheet('Sable','Rogue',3),sheet('Old Fen','Wizard',3)]
const vault=(extra=[])=>[entry('Campaign','The Salt Road','',{Arc:'Follow the drowned bell',Location:'Harbour of Vell'}),...people(),
  entry('NPCs','Oda Brand','Keeps the ferry and every secret on it.'),entry('Places','The salt chapel','A chapel cut from one white block.'),
  entry('Quests','Who paid the grave digger?'),entry('Tables','Harbour smells','Tar\nFish, {1d6} days old\nThe perfume of [[Person]]'),
  entry('Prep','Ogres at the ford','',{foes:[beast('Ogre',2),beast('Goblin Warrior',8)]}),
  entry('Sessions','Session 6: The empty grave','The company opened the grave and found a bell rope.',{dossier:{Stage:'Finished','Secrets and clues':'- [x] The grave is empty\n- [ ] The bell was cast from a sword','Next steps':'Ask the ferryman'}}),...extra]

async function nothing(){
  await p.locator('[data-action=start]').first().click()
  await p.locator('#title').fill('The Salt Road')
  await p.locator('#modal [type=submit]').click()
  await p.locator('.callout').waitFor()
  await touchable('Campaign without a session')
  await go('Sessions')
  await p.getByText('No session yet').waitFor()
  await touchable('Sessions without a session')
  await eve('new')
  await p.locator('.titles').waitFor()
  assert.equal(await field('*title').inputValue(),'Session 1')
  await go('Campaign')
  await at('begin').waitFor()
}

async function prepare(where){
  await go('Campaign')
  await eve('new')
  await p.locator('.titles').waitFor()
  assert.equal(await field('*title').inputValue(),'Session 7')
  // A secret nobody found came along.
  await p.locator('.secrets textarea').first().waitFor()
  assert.equal(await secret(0).inputValue(),'The bell was cast from a sword')
  await part('start').locator('textarea').click()
  await p.keyboard.type('The ferry burns, and someone aboard is ringing a bell.')
  // The click right after typing may not get lost, and neither may the text.
  await eve('roll-start')
  await p.waitForFunction(()=>document.querySelector('[data-field="Strong start"]').value.includes('\n\n'))
  assert.match(await field('Strong start').inputValue(),/^The ferry burns, and someone aboard is ringing a bell\.\n\n\S/)
  await field('Strong start').fill('The ferry burns, and someone aboard is ringing a bell.')
  await add('scenes','The burning ferry','The toll at the drowned gate','Dinner with a dead man')
  await eve('up',await at('up').getAttribute('data-key'))
  await p.waitForFunction(()=>document.querySelector('[data-part=scenes] .planned li .quiet').textContent==='The toll at the drowned gate')
  await eve('down',await at('down').getAttribute('data-key'))
  await p.waitForFunction(()=>document.querySelector('[data-part=scenes] .planned li .quiet').textContent==='The burning ferry')
  await p.locator('[data-part=scenes] [data-eve=unplan]').nth(2).click()
  await p.getByText('Dinner with a dead man is no longer part').waitFor()
  await eve('undo')
  await part('scenes').getByText('Dinner with a dead man').waitFor()
  await p.locator('form[data-form=secret] textarea').click()
  for(const text of ['Oda cannot swim','The chapel floor is hollow']){await p.keyboard.type(text);await p.keyboard.press('Enter');await p.waitForFunction(t=>[...document.querySelectorAll('.secrets textarea')].some(x=>x.value===t),text)}
  await secret(1).click()
  await p.keyboard.press('End')
  await p.keyboard.type(', and hides it')
  await p.locator('[data-eve=no-secret]').nth(2).click()
  await p.getByText('“The chapel floor is hollow” was removed.').waitFor()
  assert.equal(await secret(1).inputValue(),'Oda cannot swim, and hides it')
  await eve('undo')
  await secret(2).waitFor()
  await add('places','The salt chapel')
  await add('people','Oda Brand')
  await eve('roll-name')
  assert.match(await adder('people').locator('input').inputValue(),/\S+ \S+/)
  await adder('people').locator('button:not([data-eve])').click()
  await p.waitForFunction(()=>document.querySelectorAll('[data-part=people] .planned li').length===2)
  await add('fights','Ogres at the ford')
  await part('fights').getByText('This can kill').waitFor()
  await part('fights').getByText('more than two for each character').waitFor()
  await add('rewards','Potion of Healing')
  await part('rewards').locator('[data-action=reference]').waitFor()
  await adder('rewards').locator('input').click()
  await p.keyboard.type('80 gold pieces')
  await p.keyboard.press('Enter')
  await p.waitForFunction(()=>document.querySelector('[data-field=Rewards]').value==='80 gold pieces')
  await add('threads','Who paid the grave digger?')
  await p.locator('.coming input').nth(2).click()
  await eve('jump','rewards')
  await field('*title').fill('Session 7: The burning ferry')
  await saved()
  await touchable('Prepare')
  await shot('prepare-'+where)
  // Everything is there after the window was closed right away.
  await part('threads').scrollIntoViewIfNeeded()
  await p.reload()
  await p.locator('.titles').waitFor()
  assert.equal(await field('*title').inputValue(),'Session 7: The burning ferry')
  assert.equal(await p.locator('[data-part=scenes] .planned li').count(),3)
  // The entry in the old form still shows the same evening.
  await p.locator('.eve-bar [data-action=open]').click()
  await p.locator('#modal [data-action=session]').click()
  await p.locator('.titles').waitFor()
}

async function play(where){
  await eve('begin')
  await p.locator('#tonight[data-stage="In play"]').waitFor()
  await p.locator('.now').getByText('Session 7: The burning ferry').waitFor()
  await p.locator('.company .hp').first().waitFor()
  assert.equal(await p.locator('.company [data-away]').count(),1)
  await p.locator('form[data-form=jot] textarea').click()
  await p.keyboard.type('Tobin jumped onto the ferry')
  await p.keyboard.press('Enter')
  await p.locator('.log li').filter({hasText:'Tobin jumped'}).waitFor()
  await p.locator('.scene input').first().click()
  await p.locator('.scene[data-done]').waitFor()
  await p.locator('.secrets-told input').nth(1).click()
  await part('secrets').getByText('1 of 3 told').waitFor()
  await p.locator('[data-pick=table]').selectOption({label:'Harbour smells'})
  await eve('roll')
  await p.locator('.rolled p').first().waitFor()
  await eve('note-roll')
  await p.locator('.log li').filter({hasText:'Harbour smells: '}).waitFor()
  await touchable('Tonight')
  await p.evaluate(()=>window.scrollTo(0,0))
  await shot('tonight-'+where)
  // J opens the quick note anywhere, also in a fight.
  await part('fights').locator('[data-action=fight]').click()
  await p.locator('.war[data-view=setup]').waitFor()
  assert.equal(await p.locator('.muster [data-pick=hero]:not(:checked)').count(),1,'who is away tonight is away in the fight')
  await p.getByText('This can kill').first().waitFor()
  await p.locator('[data-war=begin]').click()
  await p.locator('.war[data-view=fight]').waitFor()
  if(where==='phone')await p.locator('.now [data-action=jot]').click()
  else{await p.locator('body').press('j')}
  await p.locator('#jot textarea').waitFor()
  await p.keyboard.type('The first ogre fell in the river')
  await p.keyboard.press('Enter')
  await told('Noted in Session 7')
  await p.locator('.war[data-view=fight]').waitFor()
  await go('Campaign')
  await p.locator('.log li').filter({hasText:'The first ogre fell'}).waitFor()
  await p.locator('.now [data-action=jot]').click()
  await p.keyboard.type('And the second ran')
  await p.locator('#jot .primary').click()
  await p.locator('.log li').filter({hasText:'And the second ran'}).waitFor()
  // A name in brackets is a way to that entry.
  await p.locator('form[data-form=jot] textarea').fill('They asked [[Oda Brand]]')
  await p.keyboard.press('Enter')
  await p.locator('.log').getByRole('button',{name:'Oda Brand'}).click()
  await p.locator('#modal').getByText('Keeps the ferry').waitFor()
  await p.locator('#modal [data-action=close]').first().click()
}

async function recap(where){
  await p.locator('.eve-bar [data-action=session]').filter({hasText:'End the session'}).click()
  await p.locator('[data-part=recap]').waitFor()
  await p.locator('form[data-form=event] textarea').click()
  await p.keyboard.type('They slept on the shore')
  await p.keyboard.press('Enter')
  await p.waitForFunction(()=>[...document.querySelectorAll('.log-edit textarea')].some(x=>x.value==='They slept on the shore'))
  await event(0).fill('Tobin jumped onto the burning ferry')
  await eve('recap-new')
  await p.waitForFunction(()=>document.querySelector('[data-field="*body"]').value.includes('Oda cannot swim'))
  const text=await field('*body').inputValue()
  assert.match(text,/- Tobin jumped onto the burning ferry\n/)
  assert.match(text,/\*\*Scenes:\*\* The burning ferry/)
  assert.match(text,/Ogres at the ford/)
  assert.match(text,/80 gold pieces/)
  assert.doesNotMatch(text,/\[\d\d:/)
  await field('*body').fill(text+'\n\nMy own last line.')
  await eve('recap-new')
  await p.getByText('The recap was replaced.').waitFor()
  await eve('undo')
  await p.waitForFunction(()=>document.querySelector('[data-field="*body"]').value.endsWith('My own last line.'))
  await field('Next steps').fill('Follow the bell')
  await touchable('Recap')
  await shot('recap-'+where)
  await eve('finish')
  await at('next').waitFor()
  await eve('next')
  await p.waitForFunction(()=>document.querySelector('[data-field="*title"]')?.value==='Session 8')
  await p.waitForFunction(()=>document.querySelectorAll('.secrets textarea').length===2)
  assert.equal(await p.locator('[data-part=scenes] .planned li').count(),2)
  await p.getByText('Follow the bell').waitFor()
  await p.goBack()
  await p.locator('body:not([data-tab=sessions])').waitFor()
  await go('Campaign')
  await p.locator('.folio-head .aside').getByText('Session 7: The burning ferry').waitFor()
  await shot('campaign-'+where)
}

async function tables(where){
  await go('Prep')
  await p.locator('[data-tab=tables]').click()
  await p.locator('[data-roll=roll]').filter({hasText:'Harbour smells'}).click()
  await p.locator('.answer').waitFor()
  for(let i=0;i<4;i++)await p.locator('[data-roll=again]').click()
  await p.locator('.earlier summary').click()
  await p.locator('[data-roll=note]').click()
  await told('Noted in Session 8, which has not begun yet')
  await p.locator('[name=table-query]').fill('tavern')
  await p.locator('[data-roll=roll]').filter({hasText:/^\s*Tavern\s*[A-Z]/}).first().click()
  await p.locator('.steps-taken summary').click()
  await touchable('Random tables')
  await shot('tables-'+where)
  await p.locator('[data-roll=copy]').click()
  await told('is yours now')
  await p.locator('.answer').waitFor()
  await p.locator('.cast [data-action=edit]').click()
  await p.locator('#modal #body').waitFor()
  await p.locator('#modal [data-action=close]').click()
  await p.locator('[name=table-query]').fill('wand of wonder')
  await p.locator('[data-roll=roll]').first().click()
  await p.locator('.answer').waitFor()
  await p.locator('[data-tab=list]').click()
  await p.locator('#chapter-rows').getByText('Ogres at the ford').waitFor()
}

/** What the reviewers broke: quick clicks, words that were not sent, a second window, and Back. */
async function careful(){
  const both=title=>p.waitForFunction(t=>document.querySelector('[data-field="*title"]')?.value===t,title)
  await go('Sessions')
  if(await at('next').isVisible())await eve('next')
  await p.locator('.titles').waitFor()
  const title=await field('*title').inputValue()
  const secrets=()=>p.locator('.secrets textarea').evaluateAll(list=>list.map(x=>x.value))
  const have=await secrets()
  await p.locator('form[data-form=secret] textarea').fill('one\ntwo\nthree\nfour')
  await p.keyboard.press('Enter')
  await p.waitForFunction(n=>document.querySelectorAll('.secrets textarea').length===n,have.length+4)
  // Two lines removed faster than a save.
  await p.evaluate(n=>{const all=document.querySelectorAll('[data-eve=no-secret]');all[n].click();all[n+1].click()},have.length)
  await p.waitForFunction(n=>document.querySelectorAll('.secrets textarea').length===n,have.length+2)
  assert.deepEqual((await secrets()).slice(have.length),['three','four'])
  // One click on the way back is enough, also out of a field that was just typed in.
  await secret(0).click()
  await p.keyboard.press('End')
  await p.keyboard.type('!')
  await eve('undo')
  await p.waitForFunction(n=>document.querySelectorAll('.secrets textarea').length===n,have.length+3)
  assert.deepEqual((await secrets()).slice(have.length),['two','three','four'])
  // Two lines that say the same for a moment stay two lines.
  const last=secret(have.length+2)
  await last.fill('two')
  await saved()
  await p.waitForTimeout(900)
  await last.press('End')
  await last.pressSequentially(' again')
  await saved()
  await p.waitForTimeout(900)
  await p.reload()
  await p.locator('.titles').waitFor()
  assert.deepEqual((await secrets()).slice(have.length),['two','three','two again'])
  // Not sent yet, and still there after another page and a reload.
  await p.locator('form[data-form=secret] textarea').pressSequentially('half a sec')
  await go('Campaign')
  await go('Sessions')
  assert.equal(await p.locator('form[data-form=secret] textarea').inputValue(),'half a sec')
  await p.reload()
  await p.locator('.titles').waitFor()
  assert.equal(await p.locator('form[data-form=secret] textarea').inputValue(),'half a sec')
  // Another session, and Back.
  await p.locator('[data-pick=session]').focus()
  await p.locator('[data-pick=session]').selectOption({label:'Session 6: The empty grave · Finished'})
  await both('Session 6: The empty grave')
  assert.equal(await p.locator('form[data-form] textarea').evaluateAll(list=>list.map(x=>x.value).join('')),'','words for one session do not stand in another')
  assert.equal(await p.evaluate(()=>document.activeElement.dataset.pick),'session')
  await p.goBack()
  await both(title)
  assert.equal(await p.evaluate(()=>document.body.dataset.tab),'sessions')
  assert.equal(await p.locator('form[data-form=secret] textarea').inputValue(),'half a sec')
  await p.locator('form[data-form=secret] textarea').fill('')
  // Words of a window that may not save are offered again.
  const first=p,second=await context.newPage()
  second.setDefaultTimeout(8000)
  await second.goto(url+'#/sessions')
  await second.locator('.titles').waitFor()
  await first.locator('[data-field="Strong start"]').fill('Written in the first window')
  await first.locator('.saving').filter({hasText:'Saved'}).waitFor()
  await second.locator('[data-field="Next steps"], [data-field=Rewards]').first().fill('Written in the second window')
  await second.locator('.saving').filter({hasText:'Not saved'}).waitFor()
  await second.reload()
  await second.locator('.recovered').getByText('Written in the second window').waitFor()
  assert.equal(await second.locator('[data-field="Strong start"]').inputValue(),'Written in the first window')
  await second.locator('[data-eve=words-use]').click()
  await second.waitForFunction(()=>[...document.querySelectorAll('[data-field]')].some(x=>x.value==='Written in the second window'))
  await second.reload()
  await second.locator('.titles').waitFor()
  assert.equal(await second.locator('.recovered').count(),0)
  await second.close()
}

/** Two tasks ticked faster than one save. */
async function ticks(){
  await p.evaluate(()=>localStorage.clear())
  await restore([entry('Campaign','The Salt Road'),entry('Prep','Buy candles'),entry('Prep','Draw the map')])
  await go('Campaign')
  await p.locator('[data-task]').nth(1).waitFor()
  await p.evaluate(()=>{for(const box of [...document.querySelectorAll('[data-task]')].slice(0,2))box.click()})
  await p.waitForFunction(()=>document.querySelectorAll('[data-task]:checked').length===2)
  await p.waitForTimeout(500)
  await p.reload()
  await p.locator('[data-task]').nth(1).waitFor()
  assert.equal(await p.locator('[data-task]:checked').count(),2)
}

async function speed(){
  await p.evaluate(()=>localStorage.clear())
  const words=['salt','bell','river','lantern','oath','crow']
  await restore(vault(Array.from({length:many},(_,i)=>entry(['Notes','NPCs','Scenes','Places','Quests'][i%5],words[i%6]+' '+i,'Invented text about the '+words[(i+1)%6]+'. '.repeat(20)))))
  await go('Campaign')
  await p.locator('#tonight .callout, #tonight .eve-bar').waitFor()
  const started=Date.now()
  await p.reload()
  await p.locator('#tonight .callout, #tonight .eve-bar').waitFor()
  const start=Date.now()-started
  await p.keyboard.press('Escape')
  await go('Sessions')
  if(await at('next').isVisible().catch(()=>false))await eve('next');else await p.locator('.titles').waitFor()
  await p.waitForFunction(()=>document.querySelector('[data-field="*title"]'))
  const box=p.locator('form[data-form=secret] textarea'),times=[]
  for(let i=0;i<5;i++){
    const n=await p.locator('.secrets textarea').count()
    await box.fill('Secret number '+i)
    const from=Date.now()
    await box.press('Enter')
    await p.waitForFunction(n=>document.querySelectorAll('.secrets textarea').length>n,n)
    times.push(Date.now()-from)
  }
  console.log('With '+many+' more records: start '+start+' ms, one change saved and drawn '+times.sort((a,b)=>a-b)[2]+' ms')
  assert.ok(start<4000,'start took '+start)
  assert.ok(times[2]<600,'a change took '+times[2])
}

try{
  // A word after the file name runs only that part.
  const only=process.argv[2]
  for(const where of ['desk','phone'].filter(w=>!only||w===only)){
    await open(where==='phone')
    await nothing()
    await context.close()
    await open(where==='phone')
    await restore(vault())
    await prepare(where)
    await play(where)
    await recap(where)
    await tables(where)
    await careful()
    assert.deepEqual(errors,[])
    await context.close()
    console.log(where+' passed')
  }
  if(!only||only==='speed'){await open(false);await ticks();await speed()}
  assert.deepEqual(errors,[])
}catch(err){
  await p.screenshot({path:output+'/session-failed.png'}).catch(()=>{})
  console.error('page errors:',errors)
  throw err
}finally{
  await browser.close()
  await server.close()
}
