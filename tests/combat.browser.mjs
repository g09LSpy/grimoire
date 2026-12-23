// A whole evening of fighting, at a desk and on a phone: every button of the Combat tab, a crash, and a large journal.
// GRIMOIRE_RECORDS=10000 changes how many extra entries the speed check adds.
import {chromium} from 'playwright'
import {preview} from 'vite'
import assert from 'node:assert/strict'
import {mkdirSync,readFileSync,writeFileSync} from 'node:fs'
import {entry} from '../src/core/journal.ts'
import {blank} from '../src/features/characters/draft.ts'
import {foe,hydrate} from '../src/features/library/data.ts'
import {exportPack} from '../src/packs/pack.ts'

const port=Number(process.env.GRIMOIRE_TEST_PORT)||4198
const output=process.env.GRIMOIRE_SCREENSHOTS||'screenshots'
const many=Number(process.env.GRIMOIRE_RECORDS)||10000
const scale=Number(process.env.GRIMOIRE_SCALE)||1
mkdirSync(output,{recursive:true})
const server=await preview({preview:{host:'127.0.0.1',port,strictPort:true}})
const browser=await chromium.launch({executablePath:process.env.CHROMIUM||undefined})
const errors=[]
let p,context

async function open(phone){
  context=await browser.newContext({viewport:phone?{width:390,height:844}:{width:1440,height:900},hasTouch:phone,reducedMotion:'reduce',deviceScaleFactor:scale})
  await page()
}
async function page(){
  p=await context.newPage()
  p.on('pageerror',err=>errors.push(err.message))
  p.setDefaultTimeout(8000)
  await p.goto('http://127.0.0.1:'+port+'/')
}
const go=async tab=>{
  await p.evaluate(hash=>{location.hash=hash},'#/'+tab.toLowerCase())
  await p.locator('body[data-tab='+tab.toLowerCase()+']').waitFor()
}
const at=(op,key)=>p.locator('[data-war="'+op+'"]'+(key===undefined?'':'[data-key="'+key+'"]')).filter({visible:true}).first()
const war=(op,key)=>at(op,key).click()
const form=name=>p.locator('form[data-form="'+name+'"]').filter({visible:true}).first()
const told=text=>p.locator('#notice').filter({hasText:text}).waitFor()
const phone=()=>p.viewportSize().width<700
const luck=n=>p.evaluate(n=>{globalThis.fair??=Math.random;Math.random=n===undefined?globalThis.fair:()=>n},n)
const shot=async name=>{await p.evaluate(()=>document.fonts.ready);await p.waitForTimeout(250);await p.screenshot({path:output+'/combat-'+name+'.png'})}
const view=name=>p.locator('.war[data-view='+name+']').waitFor()
const list=async()=>{if(phone()&&await at('list').isVisible().catch(()=>false))await war('list')}
const row=name=>p.locator('.fighter').filter({has:p.locator('.name',{hasText:new RegExp('^'+name+'$')})}).first()
const pick=async name=>{await list();await row(name).click();await p.locator('.portrait-head h2').filter({hasText:name}).waitFor()}
const now=()=>p.locator('.war-now strong').innerText()
const hp=()=>p.locator('.vital .hp').innerText().then(t=>t.replace(/\s+/g,' '))
const hit=async(points,how='hurt')=>{await form('hit').locator('[name=points]').fill(String(points));await form('hit').locator('button[value='+how+']').click()}
/** Unfolds a part of the page, as a click on its line does, unless it is open already. */
const unfold=async name=>{const d=p.locator('[data-fold='+name+']').filter({visible:true}).first();if(await d.getAttribute('open')===null)await d.locator('summary').click()}
const next=()=>war('next')
const fits=async where=>assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),where+' overflows sideways')
async function touchable(where){
  if(!phone())return
  const small=await p.evaluate(()=>[...document.querySelectorAll('#combat button:not(.roll,.lore),#combat select,#combat summary,#combat input:not([type=checkbox])')]
    .filter(el=>el.checkVisibility()).map(el=>[(el.getAttribute('aria-label')||el.textContent).trim().slice(0,30),el.getBoundingClientRect()])
    .filter(([,r])=>r.height&&r.height<43.5).map(([text,r])=>text+' '+Math.round(r.height)))
  assert.deepEqual(small,[],where+' has targets that are too small')
}
const records=()=>p.evaluate(()=>new Promise((resolve,reject)=>{
  const db=indexedDB.open('grimoire-dm')
  db.onerror=()=>reject(db.error)
  db.onsuccess=()=>{
    const read=db.result.transaction('records').objectStore('records').getAll()
    read.onsuccess=()=>resolve(read.result)
    read.onerror=()=>reject(read.error)
    db.result.close()
  }
}))
const stored=async title=>(await records()).find(r=>r.title===title)
// Taking in 10,000 entries keeps the page busy, and on a slow machine a click only returns when that is over.
async function restore(file){
  await p.locator('[data-action=import]').first().click()
  await p.locator('#source').setInputFiles(file)
  await p.locator('#modal [type=submit]').click({timeout:60000})
  await p.locator('.review').first().waitFor({timeout:60000})
  await p.locator('#modal [type=submit]').click({timeout:60000})
  await p.locator('#modal').waitFor({state:'hidden',timeout:60000})
}

const bestiary=JSON.parse(readFileSync('src/data/rules/monsters.json','utf8')).map(hydrate)
const beast=(title,count=1)=>({...foe(bestiary.find(x=>x.title===title)),count})
const sheet=(name,calling,level,scores,patch={})=>entry('Characters',name,'',{hero:{...blank(),levels:Array(level).fill(calling),species:'Human',
  method:'Manual',scores,bonus:Array(6).fill(0),...patch}})
const people=()=>[sheet('Mira Vane','Cleric',5,[12,10,14,10,17,13]),sheet('Tobin Ash','Fighter',5,[17,13,15,10,12,8]),
  sheet('Sable','Rogue',5,[8,18,12,13,12,14]),sheet('Old Fen','Wizard',5,[8,14,13,18,12,10]),entry('Characters','Wren','A friend without a sheet',{dossier:{}})]
const vault=(extra=[])=>[entry('Campaign','The Salt Road'),...people(),
  entry('Prep','Bridge of Cinders','',{foes:[beast('Goblin Warrior',3),beast('Troll'),beast('Mage')]}),
  entry('Prep','The Black Mere','',{foes:[beast('Adult Black Dragon')]}),...extra].map((r,i,all)=>({...r,campaignId:all[0].id}))
async function seed(extra){
  const file=output+'/combat.grimoirepack'
  writeFileSync(file,Buffer.from(await (await exportPack({records:vault(extra),assets:[]})).arrayBuffer()))
  await restore(file)
}

async function empty(where){
  await go('Combat')
  await p.getByText('No fight yet').waitFor()
  await p.getByText('Make a campaign first').waitFor()
  await fits('empty tab')
  await shot('empty-'+where)
  await go('Campaign')
}

async function setup(where){
  await go('Combat')
  await view('fights')
  await p.locator('.encounter').first().waitFor()
  assert.equal(await p.locator('.encounter').count(),2)
  await fits('list of fights');await touchable('list of fights')
  await shot('fights-'+where)
  await p.locator('.encounter button').filter({hasText:'Bridge of Cinders'}).click()
  await view('setup')
  assert.equal(await p.locator('.heroes .present input:checked').count(),5,'the party does not join by itself')
  // Looking changes nothing in the vault.
  assert.equal((await stored('Bridge of Cinders')).fields.fight,undefined)

  // Old Fen stays at home tonight, and one number for everybody else.
  await p.locator('.heroes .present').filter({hasText:'Old Fen'}).click()
  assert.equal(await p.locator('.heroes .present input:checked').count(),4)
  // Typed one after the other with Tab, which passes over the presence box in between.
  const box=name=>p.locator('.heroes li').filter({hasText:name}).locator('input[type=number]')
  await box('Mira Vane').click()
  await p.keyboard.type('14');await p.keyboard.press('Tab')
  await p.waitForTimeout(60)
  assert.equal(await p.evaluate(()=>document.activeElement.dataset.pick),'hero','Tab lost its place')
  // A slow click from one number into the next lands there, though the page is drawn in between.
  await box('Tobin Ash').click();await p.keyboard.type('9')
  await box('Wren').click({delay:90});await p.keyboard.type('3')
  await p.waitForTimeout(60)
  assert.deepEqual([await box('Tobin Ash').inputValue(),await box('Wren').inputValue()],['9','3'])
  assert.equal(await p.locator('.heroes li').filter({hasText:'Mira Vane'}).locator('input[type=number]').inputValue(),'14')

  // More goblins, fewer goblins, tougher goblins.
  const goblins=p.locator('.foes li').filter({hasText:'Goblin Warrior'})
  await goblins.locator('[data-war=count]').nth(1).click()
  await goblins.locator('.stepper b').filter({hasText:'4'}).waitFor()
  await goblins.locator('[data-war=count]').nth(0).click()
  await goblins.locator('.stepper b').filter({hasText:'3'}).waitFor()
  const usual=beast('Goblin Warrior').hp
  await goblins.locator('select').selectOption('strong')
  await goblins.locator('small').filter({hasNotText:new RegExp('^'+usual+' HP')}).waitFor()
  await goblins.locator('select').selectOption('weak')
  await goblins.locator('select').selectOption('roll')
  await goblins.locator('select').selectOption('average')
  await goblins.locator('small').filter({hasText:new RegExp('^'+usual+' HP')}).waitFor()
  await goblins.locator('[data-pick=surprise]').check()

  // A wolf from the library, and somebody who is in no list.
  await p.locator('#war-find').fill('wolf')
  await p.locator('.found button').first().waitFor()
  await p.locator('[name=many]').fill('2')
  await p.locator('.found button').filter({hasText:/^\s*Wolf/}).click()
  await p.locator('.foes li').filter({hasText:'Wolf'}).locator('.stepper b').filter({hasText:'2'}).waitFor()
  await p.locator('[data-fold=guest] summary').click()
  await form('guest').locator('[name=name]').fill('Captain Orla')
  await form('guest').locator('[name=hp]').fill('30')
  await form('guest').locator('[name=ac]').fill('16')
  await form('guest').locator('button').click()
  await p.locator('.heroes li').filter({hasText:'Captain Orla'}).waitFor()
  await war('undo')
  assert.equal(await p.locator('.heroes li').filter({hasText:'Captain Orla'}).count(),0)
  await unfold('guest')
  await form('guest').locator('[name=name]').fill('Captain Orla')
  await form('guest').locator('[name=hp]').fill('30')
  await form('guest').locator('button').click()
  await p.locator('.heroes [data-war=unguest]').click()
  assert.equal(await p.locator('.heroes li').filter({hasText:'Captain Orla'}).count(),0)
  assert.match(await p.locator('.difficulty').innerText(),/XP · (Low|Moderate|High|Above high)/)
  await fits('making ready');await touchable('making ready')
  await shot('ready-'+where)
  await p.locator('.war-scroll').evaluate(el=>{el.scrollTop=0});await p.evaluate(()=>scrollTo(0,0))
  await luck(.5)
  // The very first click after typing a number begins the fight, also for a slow hand.
  await box('Mira Vane').fill('14')
  await box('Tobin Ash').fill('8');await box('Tobin Ash').fill('9')
  await at('begin').click({delay:90})
  await view('fight')
  await told('No initiative yet: Sable')
  await luck()
}

async function fight(where){
  await list()
  const order=await p.locator('.war-list>.order .name').allInnerTexts()
  assert.equal(order.length,4+3+1+1+2)
  assert.equal(order.at(-1),'Sable','someone without a number acts last')
  await fits('turn order');await touchable('turn order')
  await shot('order-'+where)

  // Everyone gets a place. Identical goblins share a roll.
  await pick('Sable')
  await unfold('edit')
  await form('edit').locator('[name=initiative]').fill('25')
  await form('edit').locator('[name=note]').fill('Hiding behind the cart')
  await form('edit').locator('button').click()
  await p.locator('.chosen>.note').filter({hasText:'Hiding'}).waitFor()
  await list()
  assert.equal(await p.locator('.war-list .name').first().innerText(),'Sable')
  const goblins=await p.locator('.fighter').filter({hasText:'Goblin Warrior'}).locator('.count').allInnerTexts()
  assert.equal(new Set(goblins).size,1)

  // Hit points of a character with a sheet are those of the sheet.
  await pick('Tobin Ash')
  const full=Number((await hp()).split(' / ')[1])
  await hit(10)
  assert.equal(await hp(),full-10+' / '+full)
  await hit('2+3','half');assert.equal(await hp(),full-12+' / '+full)
  await hit(2,'double');assert.equal(await hp(),full-16+' / '+full)
  await hit(6,'heal');assert.equal(await hp(),full-10+' / '+full)
  await hit(8,'temp');assert.match(await hp(),/\+8 temporary/)
  await hit(3,'temp');await told('already have as many')
  await hit(10);assert.equal(await hp(),full-12+' / '+full)
  await hit('nonsense');await told('Type a number')
  await form('hit').locator('[name=points]').fill('')
  await war('undo');assert.match(await hp(),/\+8 temporary/)
  await war('redo');assert.equal(await hp(),full-12+' / '+full)
  await fits('fighter');await touchable('fighter')

  // Conditions with their rules, and one that ends by itself.
  await form('condition').locator('[name=condition]').selectOption('Prone')
  await form('condition').locator('button').click()
  await at('condition-text','Prone').click()
  await p.locator('.war-dialog').getByText('Restricted Movement').waitFor()
  await fits('rules text')
  await war('shut')
  await p.locator('.chips [data-war=cure]').click()
  assert.equal(await p.locator('.chips li').count(),0)
  await form('condition').locator('[name=condition]').selectOption('Stunned')
  await form('condition').locator('[name=until]').selectOption('end')
  const first=await now(),who=form('condition').locator('[name=who]')
  await who.selectOption({label:first})
  await form('condition').locator('button').click()
  await p.locator('.chip').filter({hasText:'round 2, end of '+first}).waitFor()
  await p.locator('.steps button').nth(1).click()
  await p.locator('.steps b').filter({hasText:'1'}).waitFor()
  await p.locator('.steps button').nth(0).click()

  await form('condition').locator('[name=condition]').selectOption('*')
  await form('condition').locator('[name=own]').fill('On fire')
  await form('condition').locator('button').click()
  await at('condition-text','On fire').click();await told('No rules text for On fire')
  await p.locator('.chips [aria-label="End On fire"]').click()

  // Concentration is checked after damage.
  await pick('Mira Vane')
  await p.locator('#war-spells option').first().waitFor({state:'attached'})
  await form('concentrate').locator('input').fill('Bless')
  await form('concentrate').locator('button').click()
  await at('spell-text','Bless').click()
  await p.locator('.war-dialog .creature').getByText('Bless').first().waitFor()
  await war('shut')
  await hit(24)
  await p.locator('.prompts li').filter({hasText:'Constitution save to keep Bless, DC 12'}).waitFor()
  await war('check-kept')
  await hit(4)
  await p.locator('.prompts li').filter({hasText:'DC 10'}).waitFor()
  await luck(0)
  await war('check-roll')
  await told('Mira Vane rolls')
  await luck()
  await form('concentrate').waitFor()
  await form('concentrate').locator('input').fill('Shield of my own')
  await form('concentrate').locator('button').click()
  await war('drop')

  // Down, dying, and back again.
  const left=Number((await hp()).split(' / ')[0])
  await hit(left)
  await p.locator('.portrait-head p').filter({hasText:'Dying'}).waitFor()
  await luck(0.6);await war('death-roll');await told('Mira Vane rolls 13');await luck()
  assert.equal(await p.locator('.death .pips').nth(0).locator('[aria-pressed=true]').count(),1)
  await war('death-1')
  assert.equal(await p.locator('.death .pips').nth(1).locator('[aria-pressed=true]').count(),2)
  await touchable('dying')
  await shot('dying-'+where)
  await form('hit').locator('[name=critical]').check()
  await hit(3)
  await p.locator('.portrait-head p').filter({hasText:'Dead'}).waitFor()
  await war('undo')
  await war('death-20')
  assert.match(await hp(),/^1 \//)
  await war('undo')
  await war('stable')
  await p.locator('.portrait-head p').filter({hasText:'Stable'}).waitFor()
  await p.locator('.death .pips').nth(0).locator('button').nth(2).click()
  await p.locator('.portrait-head p').filter({hasText:'Dying'}).waitFor()
  await hit(20,'heal')

  // The stat block: dice, spells and conditions open where they stand.
  await pick('Mage')
  await p.locator('.war-text .lore').filter({hasText:'Counterspell'}).first().click()
  await p.locator('.war-dialog').getByText('Counterspell').first().waitFor()
  await p.keyboard.press('Escape')
  await p.locator('.limited li').filter({hasText:'Cone of Cold'}).locator('.pips button').first().click()
  assert.equal(await p.locator('.limited li').filter({hasText:'Cone of Cold'}).locator('[aria-pressed=true]').count(),1)
  await p.locator('.limited li').filter({hasText:'Cone of Cold'}).locator('.pips button').first().click()
  assert.equal(await p.locator('.limited li').filter({hasText:'Cone of Cold'}).locator('[aria-pressed=true]').count(),0)
  await war('react')
  await at('react').filter({hasText:'Used'}).waitFor()
  await p.locator('.war-text .roll[title*="to hit"]').first().click()
  await p.locator('#war-tray .total').waitFor()
  await p.locator('[data-lib=dice-mode][data-key=advantage]').click()
  await p.locator('[data-lib=dice-mode][data-key=normal]').click()
  await p.locator('[data-lib=dice-critical]').click()
  await p.locator('[data-lib=dice-critical]').click()
  await form('dice').locator('input').fill('4d6+2')
  await form('dice').locator('button').first().click()
  await p.locator('#war-tray .tray-last').filter({hasText:'4d6'}).waitFor()
  await p.locator('.tray-log summary').click()
  await p.locator('[data-lib=dice-clear]').click()

  // Rolled damage goes straight to the targets.
  await p.locator('.war-text .roll[title*="damage"]').first().click()
  const rolled=await p.locator('#war-tray .total').innerText()
  await war('deal')
  assert.equal(await form('area').locator('[name=amount]').inputValue(),rolled)
  await war('shut')
  await fits('stat block');await touchable('stat block')
  await shot('mage-'+where)
}

async function crowd(where){
  // A fireball with saves, and what is left over runs through a horde.
  await war('area')
  const area=form('area')
  await area.locator('[name=amount]').fill('9')
  await area.locator('[type=submit]').click()
  await area.locator('.error').filter({hasText:'at least one target'}).waitFor()
  await area.locator('[data-war=area-kind]').filter({hasText:'Goblin'}).click()
  assert.equal(await area.locator('.targets input:checked').count(),3)
  await war('area-save')
  await area.locator('.error').filter({hasText:'saving throw and a DC'}).waitFor()
  await area.locator('[name=ability]').selectOption('DEX')
  await area.locator('[name=dc]').fill('15')
  await area.locator('[name=condition]').selectOption('Prone')
  await luck(.999);await war('area-save')
  assert.equal(await area.locator('output').filter({hasText:'saves'}).count(),3)
  await luck(0);await war('area-save')
  assert.equal(await area.locator('output').filter({hasText:'fails'}).count(),3)
  await luck()
  await area.locator('.targets li').filter({hasText:'Goblin Warrior 2'}).locator('select').selectOption('half')
  await fits('damage many');await touchable('damage many')
  await shot('area-'+where)
  await area.locator('[type=submit]').click()
  await list()
  const usual=beast('Goblin Warrior').hp
  assert.equal(await row('Goblin Warrior 1').locator('.hp b').innerText(),String(usual-9))
  assert.equal(await row('Goblin Warrior 2').locator('.hp b').innerText(),String(usual-4))
  assert.ok((await row('Goblin Warrior 1').innerText()).includes('Prone'))
  assert.ok(!(await row('Goblin Warrior 2').innerText()).includes('Prone'))
  await war('undo')
  await war('area')
  await war('area-foes')
  assert.equal(await area.locator('.targets input:checked').count(),7)
  await war('area-foes')
  await area.locator('[data-war=area-kind]').filter({hasText:'Goblin'}).click()
  await area.locator('[name=amount]').fill(String(usual*2+3))
  await area.locator('[name=pool]').check()
  await area.locator('[type=submit]').click()
  await list()
  await p.locator('.fallen summary').filter({hasText:'(2)'}).waitFor()
  assert.equal(await row('Goblin Warrior 3').locator('.hp b').innerText(),String(usual-3))
}

async function reinforcements(where){
  await war('add')
  await p.locator('.war-dialog #war-find').fill('ogre')
  await p.locator('.war-dialog .found button').filter({hasText:/^\s*Ogre\s/}).first().click()
  await told('Ogre joined the fight')
  await touchable('adding')
  await shot('add-'+where)
  await p.locator('.war-dialog [data-war=add-hero]').filter({hasText:'Old Fen'}).click()
  await told('Old Fen is in the fight')
  await p.locator('.war-dialog [data-fold=guest] summary').click()
  await form('guest').locator('[name=name]').fill('Hired bow')
  await form('guest').locator('[name=hp]').fill('11')
  await form('guest').locator('[name=side]').selectOption('foe')
  await form('guest').locator('button').click()
  await told('Hired bow added')
  await list()
  for(const name of ['Ogre','Old Fen','Hired bow'])await row(name).waitFor()
  assert.notEqual(await row('Ogre').locator('.count').innerText(),'–')

  // Change one of them in the middle of the fight.
  await pick('Ogre')
  await unfold('edit')
  await form('edit').locator('[name=name]').fill('Grukk')
  await form('edit').locator('[name=max]').fill('90')
  await form('edit').locator('[name=ac]').fill('14')
  await form('edit').locator('button').click()
  await p.locator('.portrait-head h2').filter({hasText:'Grukk'}).waitFor()
  assert.equal(await hp(),'90 / 90')
  await unfold('edit')
  const place=async()=>{const all=await p.locator('.war-list>.order .name').allTextContents();return all.indexOf('Grukk')}
  const before=await place()
  await war(before?'up':'down')
  assert.equal(await place(),before+(before?-1:1))
  await war(before?'down':'up')
  assert.equal(await place(),before)
  await war('leave')
  await p.locator('.portrait-head p').filter({hasText:'Left the fight'}).waitFor()
  await war('return')
}

async function rounds(where){
  // The troll heals on its turn. The Stunned condition of Tobin ends with the turn it was tied to.
  await pick('Troll')
  await hit(30)
  await p.locator('.war-now small').filter({hasText:'round 1'}).waitFor()
  for(let i=0;i<30&&await now()!=='Troll';i++)await next()
  assert.equal(await now(),'Troll')
  if(phone())await pick('Troll')
  const hurt=Number((await hp()).split(' / ')[0])
  await p.locator('.prompts li').filter({hasText:'regains 15'}).waitFor()
  await shot('turn-'+where)
  await war('regain')
  assert.equal(Number((await hp()).split(' / ')[0]),hurt+15)
  assert.equal(await p.locator('.prompts [data-war=regain]').count(),0,'it could regenerate twice in one turn')
  // At 0 a troll is not dead yet: its next turn decides.
  await hit(200)
  await p.locator('.portrait-head p').filter({hasText:'not dead yet'}).waitFor()
  await p.locator('.prompts [data-war=perish]').click()
  await p.locator('.portrait-head p').filter({hasText:'Defeated'}).waitFor()
  await war('undo');await war('undo')
  // What is half typed survives a change somewhere else, and the keyboard keeps its place.
  await form('condition').locator('[name=condition]').selectOption('*')
  await form('condition').locator('[name=own]').fill('Hexed badly')
  await form('concentrate').locator('input').fill('Half a sp')
  await hit(1)
  assert.deepEqual([await form('condition').locator('[name=own]').inputValue(),await form('concentrate').locator('input').inputValue(),
    await form('condition').locator('[name=own]').isVisible()],['Hexed badly','Half a sp',true])
  await form('condition').locator('button').press('Enter')
  await p.locator('.chip').filter({hasText:'Hexed badly'}).waitFor()
  assert.equal(await p.evaluate(()=>document.activeElement.closest('form')?.dataset.form),'condition')
  await p.locator('.chips [aria-label="End Hexed badly"]').press('Enter')
  await p.locator('.chip').first().waitFor({state:'detached'})
  assert.equal(await p.evaluate(()=>document.activeElement.name),'condition')
  await form('concentrate').locator('input').fill('')
  await war('undo');await war('undo');await war('undo')
  await list()
  for(let i=0;i<40&&!(await p.locator('.war-now small').innerText()).includes('round 3');i++)await next()
  assert.ok(!(await row('Tobin Ash').innerText()).includes('Stunned'),'the condition did not end')
  await p.locator('.war-log summary').click()
  assert.match(await p.locator('.war-log').innerText(),/Troll regains 15 Hit Points/)
  if(!phone()){
    // From the keyboard.
    const before=await now()
    await row('Troll').focus()
    await p.keyboard.press('ArrowDown')
    assert.notEqual(await p.evaluate(()=>document.activeElement.querySelector('.name').textContent),'Troll')
    await p.keyboard.press('n');assert.notEqual(await now(),before)
    await p.keyboard.press('u');assert.equal(await now(),before)
    await p.keyboard.press('d')
    assert.equal(await p.evaluate(()=>document.activeElement.name),'points')
  }
}

async function survives(where){
  // Other tabs and back: the fight and its undo are still there.
  await pick('Troll')
  await hit(7)
  const before=await hp()
  await go('Monsters');await go('Combat')
  await view('fight')
  await pick('Troll')
  assert.equal(await hp(),before)
  assert.equal(await at('undo').isEnabled(),true)
  // The sheet of a character says the same.
  const tobin=await stored('Tobin Ash')
  await pick('Tobin Ash')
  assert.equal(String(tobin.fields.hero.current),(await hp()).split(' / ')[0])
  // The window dies in the middle of the fight, seconds after a change that is not in the vault yet.
  await pick('Troll')
  await hit(5)
  await pick('Tobin Ash');await hit(4)
  const last=await hp(),round=await p.locator('.war-now').innerText()
  const crash=await context.newPage()
  await crash.goto('about:blank')
  await p.evaluate(()=>{
    // Nothing gets a chance to save.
    IDBObjectStore.prototype.put=()=>{throw Error('gone')}
  })
  await p.close({runBeforeUnload:false})
  await page()
  await crash.close()
  await go('Combat')
  await view('fight')
  assert.equal(await p.locator('.war-now').innerText(),round)
  await pick('Tobin Ash')
  assert.equal(await hp(),last,'the last damage is gone after a crash')
  assert.equal(String((await stored('Tobin Ash')).fields.hero.current),last.split(' / ')[0])
}

async function dragon(where){
  await war('fights')
  await view('fights')
  await p.locator('.encounter[data-running=true]').filter({hasText:'Bridge of Cinders'}).waitFor()
  await p.locator('.encounter button').filter({hasText:'The Black Mere'}).click()
  await view('setup')
  assert.equal(await p.locator('.heroes .present').filter({hasText:'Old Fen'}).locator('input').isChecked(),true)
  await p.locator('[name=party]').check()
  await p.locator('[name=scores]').check()
  await p.locator('[data-pick=lair]').check()
  await form('lair').locator('textarea').fill('The mere rises: DC 15 Strength or Prone.')
  await form('lair').locator('button').click()
  await told('Lair saved')
  await war('begin')
  await view('fight')
  await list()
  assert.equal(await p.locator('.fighter.lair').count(),1)
  await p.locator('.fighter.lair').click()
  await p.locator('.chosen textarea').waitFor()
  await fits('lair');await touchable('lair')
  await pick('Adult Black Dragon')
  const marks=label=>p.locator('.limited .pips[aria-label="'+label+'"]')
  assert.equal(await marks('Legendary action').locator('button').count(),4,'in its lair the dragon has a fourth action')
  await p.locator('[data-war=legendary-use]').first().click()
  assert.equal(await marks('Legendary action').locator('[aria-pressed=true]').count(),1)
  await marks('Legendary action').locator('button').first().click()
  assert.equal(await marks('Legendary action').locator('[aria-pressed=true]').count(),0)
  await marks('Legendary Resistance').locator('button').first().click()
  assert.equal(await marks('Legendary Resistance').locator('[aria-pressed=true]').count(),1)
  await p.locator('.limited li').filter({hasText:'Acid Breath'}).locator('.pips button').click()
  await fits('dragon');await touchable('dragon')
  await p.locator('.war-panel').evaluate(el=>{el.scrollTop=0});await p.evaluate(()=>scrollTo(0,0))
  await shot('dragon-'+where)
  for(let i=0;i<20&&await now()!=='The lair';i++)await next()
  assert.equal(await now(),'The lair')
  await list()
  for(let i=0;i<20&&await now()!=='Adult Black Dragon';i++)await next()
  if(phone())await pick('Adult Black Dragon')
  // One try each turn. Undo gives the try back.
  await luck(0);await war('recharge');await told('not yet')
  assert.equal(await p.locator('.prompts [data-war=recharge]').count(),0)
  await war('undo')
  await luck(.99);await war('recharge');await told('ready again')
  await luck()
  assert.equal(await p.locator('.prompts [data-war=recharge]').count(),0)
  // Leaving the lair takes its turn and the fourth action away.
  await war('lair')
  assert.equal(await marks('Legendary action').locator('button').count(),3)
  await war('lair')
  // The end, written down in the encounter.
  await hit(500)
  await war('end')
  await view('end')
  assert.match(await p.locator('.aftermath').innerText(),/Adult Black Dragon[\s\S]*13,000 XP/)
  await fits('the end');await touchable('the end')
  await shot('end-'+where)
  const ended=await now()
  await war('resume');await view('fight')
  assert.equal(ended,'The Black Mere')
  await war('end');await view('end')
  await war('write')
  await p.getByText('Written to the encounter in Prep').waitFor()
  const saved=await stored('The Black Mere')
  assert.equal(saved.fields.done,true)
  assert.match(saved.fields.dossier.Outcome,/Defeated: Adult Black Dragon/)
  // Fought on after it was written down: it is open again, and can be written down again.
  await war('resume');await view('fight')
  await war('end');await view('end')
  await at('write').waitFor()
  await war('write')
  await p.getByText('Written to the encounter in Prep').waitFor()
  await war('again')
  await view('setup')
  await war('undo')
  await view('end')
  await war('fights')
  await p.locator('[data-fold=over] summary').click()
  await p.locator('[data-fold=over] .encounter').filter({hasText:'The Black Mere'}).waitFor()
}

async function neighbours(){
  // A new fight, the Fight button of Monsters, and the entry in Prep.
  await form('new').locator('input').fill('Ambush at the ford')
  await form('new').locator('button').click()
  await view('setup')
  await p.locator('.war-now strong').filter({hasText:'Ambush at the ford'}).waitFor()
  await war('begin');await told('Add at least one foe')
  await war('entry')
  await p.locator('#modal').getByText('Ambush at the ford').first().waitFor()
  await p.locator('#modal [data-action=close]').first().click()
  await go('Prep')
  await p.locator('.row [data-action=open]').filter({hasText:'Bridge of Cinders'}).first().click()
  await p.locator('#modal [data-action=fight]').click()
  await view('fight')
  assert.ok((await p.locator('.war-now').innerText()).includes('Bridge of Cinders'))
  // Back leads to the list of fights, Forward to the fight.
  if(!phone()){
    await p.goBack();await view('fights')
    await p.goForward();await view('fight')
  }
  await fits('fight from Prep')
}

async function windows(){
  await pick('Troll')
  const apart=async where=>{
    const [text,tray]=await p.evaluate(()=>['.war-text','#war-tray'].map(q=>{const r=document.querySelector(q).getBoundingClientRect();return {width:r.width,height:r.height}}))
    assert.ok(text.width>280&&text.height>200&&tray.width>280,'no room for the stat block '+where)
  }
  for(const [width,height] of [[830,900],[1024,768],[844,390],[1280,900],[1920,900]]){
    await p.setViewportSize({width,height})
    await fits('fight at '+width)
    await p.locator('.war-page').scrollIntoViewIfNeeded()
    const next=await at('next').boundingBox()
    assert.ok(next&&next.y>=0&&next.y+next.height<=height,'the next turn is out of sight at '+width)
    await apart('at '+width)
    await shot('fight-'+width)
  }
  await p.setViewportSize({width:1440,height:900})
  await p.locator('[data-action=theme]').first().click()
  await shot('light-desk')
  await p.locator('[data-action=theme]').first().click()
  // A note beside the page takes room, and the stat block stays readable.
  await go('Prep')
  await p.locator('.row [data-action=open]').filter({hasText:'Bridge of Cinders'}).first().click()
  await p.locator('#modal [data-action=pin]').click()
  await p.locator('.columns.pinned').waitFor()
  await go('Combat')
  await view('fight')
  await apart('beside a note')
  await shot('pinned-desk')
  await p.locator('[data-action=pin][data-id=""]').first().click()
  await p.locator('.columns.pinned').waitFor({state:'detached'})
  await view('fight')
  // On paper: the order with everyone's numbers.
  await p.emulateMedia({media:'print'})
  assert.ok(await p.locator('.fighter').first().isVisible(),'the turn order is not printed')
  await p.emulateMedia({media:'screen'})
}

/** The same fight in two windows, and a choice after both changed it. */
async function twice(){
  await pick('Troll')
  await go('Monsters');await go('Combat');await view('fight');await pick('Troll')
  const first=p,start=Number((await hp()).split(' / ')[0])
  await page()
  await go('Combat');await view('fight');await pick('Troll')
  await hit(1)
  await go('Monsters')
  await p.close()
  p=first
  await hit(5)
  await war('fights')
  await told('changed in another tab')
  await p.reload()
  await view('fight')
  await p.locator('.recovered').waitFor()
  await war('note-use')
  await p.locator('.recovered').waitFor({state:'detached'})
  await pick('Troll')
  assert.equal(Number((await hp()).split(' / ')[0]),start-5)
}

async function speed(){
  await p.context().close()
  await open(false)
  const extra=Array.from({length:many},(_,i)=>entry(i%4?'Notes':'Monsters','Ledger '+i,'Numbers of no importance '+i,i%4?{}:{ac:12,hp:20,cr:'1',xp:200}))
  await seed(extra)
  const times={}
  const from=Date.now()
  await p.reload()
  await p.locator('.dock,.bar').first().waitFor()
  await p.locator('#feature>*').first().waitFor()
  times.start=Date.now()-from
  const opened=Date.now()
  await go('Combat')
  await view('fights')
  times.tab=Date.now()-opened
  await p.locator('.encounter button').filter({hasText:'Bridge of Cinders'}).click()
  await view('setup')
  times.search=await p.evaluate(()=>{
    const box=document.querySelector('#war-find'),took=[]
    for(const q of ['l','le','ledger 99','dragon']){box.value=q;const t=performance.now();box.dispatchEvent(new Event('input',{bubbles:true}));took.push(performance.now()-t)}
    return Math.max(...took)
  })
  await p.locator('[name=party]').check()
  await war('begin')
  await view('fight')
  times.change=await p.evaluate(async()=>{
    const took=[]
    for(let i=0;i<8;i++){const t=performance.now();document.querySelector('[data-war=next]').click();await new Promise(r=>setTimeout(r));document.body.offsetHeight;took.push(performance.now()-t)}
    return Math.max(...took)
  })
  console.log(JSON.stringify({records:many,...Object.fromEntries(Object.entries(times).map(([k,v])=>[k+' ms',Math.round(v)]))}))
  assert.ok(times.start<2000,'start-up '+times.start)
  assert.ok(times.search<100,'search '+times.search)
  assert.ok(times.change<150,'a turn '+times.change)
}

try{
  for(const where of ['desk','phone']){
    await open(where==='phone')
    await empty(where)
    await seed()
    await setup(where)
    await fight(where)
    await crowd(where)
    await reinforcements(where)
    await rounds(where)
    await survives(where)
    await dragon(where)
    await neighbours()
    if(where==='desk'){await windows();await twice()}
    await p.context().close()
  }
  await open(false)
  await speed()
  assert.deepEqual(errors,[])
  console.log('Combat: a fight at a desk and on a phone, a crash in the middle, and '+many+' records')
}catch(err){
  await p.screenshot({path:output+'/combat-failed.png'}).catch(()=>{})
  if(errors.length)console.error('Errors on the page:',errors)
  throw err
}finally{
  await browser.close()
  await server.close()
}
