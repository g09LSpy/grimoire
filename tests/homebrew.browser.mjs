// Makes one invented entry of each homebrew type through the forms and uses it, then exports the campaign,
// imports it in a clean browser and uses the entries again.
import {chromium} from 'playwright'
import {preview} from 'vite'
import assert from 'node:assert/strict'
import {mkdirSync} from 'node:fs'

const port=Number(process.env.GRIMOIRE_TEST_PORT)||4193
const output=process.env.GRIMOIRE_SCREENSHOTS||'screenshots'
mkdirSync(output,{recursive:true})
const server=await preview({preview:{host:'127.0.0.1',port,strictPort:true}})
const browser=await chromium.launch({executablePath:process.env.CHROMIUM||undefined})
const errors=[]
let p

async function openBrowser(){
  const context=await browser.newContext({viewport:{width:1366,height:920},reducedMotion:'reduce',acceptDownloads:true})
  p=await context.newPage()
  p.on('pageerror',err=>errors.push(err.message))
  p.setDefaultTimeout(6000)
  await p.goto('http://127.0.0.1:'+port+'/')
}
const click=(action,id)=>p.locator('[data-action="'+action+'"]'+(id?'[data-id="'+id+'"]':'')).first().click()
// On a phone the chapters are behind the All button of the dock.
const go=async tab=>{
  await p.locator('body[data-tab] .bar').first().waitFor()
  const all=p.locator('.dock [data-shell=drawer]')
  if(await all.isVisible())await all.click()
  await p.locator('nav [data-action=go][data-id="'+tab+'"]:visible').first().click()
  await p.locator('body[data-tab="'+tab.toLowerCase()+'"]').waitFor()
}
const lib=(op,key)=>p.locator('[data-lib="'+op+'"]'+(key?'[data-key="'+key+'"]':'')).first().click()
const hero=key=>p.locator('[data-hero="'+key+'"]').first().click()
const dialog=()=>p.locator('#modal')
const told=text=>p.locator('#notice').filter({hasText:text}).waitFor()
const submit=async()=>{
  await dialog().locator('[type=submit]').click()
  await dialog().waitFor({state:'hidden'})
}
const shot=async name=>{
  await p.evaluate(()=>document.fonts.ready)
  await p.screenshot({path:output+'/homebrew-'+name+'.png',fullPage:true})
}
const noOverflow=async where=>assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),where+' overflows sideways')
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
const record=async title=>(await rows()).find(r=>r.title===title)

// ---- The form
const at=path=>p.locator('#feature form [name="'+path+'"]')
/** Unfolds the parts around a field the way a DM does, from the outside in. */
async function unfold(path){
  const folded=at(path).first().locator('xpath=ancestor::details[not(@open)]')
  while(await folded.count())await folded.first().locator(':scope > summary').click()
}
async function set(path,value){
  await unfold(path)
  const field=at(path)
  if(Array.isArray(value)&&await field.first().getAttribute('type')==='checkbox'){
    for(const v of value)await p.locator('#feature form [name="'+path+'"][value="'+v+'"]').check()
  }else if(Array.isArray(value))await field.fill(value.join('\n'))
  else if(value===true)await field.check()
  else if(await field.evaluate(el=>el.tagName)==='SELECT')await field.selectOption(String(value))
  else await field.fill(String(value))
}
async function choose(path,label){
  await unfold(path)
  await at(path).focus()
  await at(path).selectOption({label})
}
const fillForm=async values=>{for(const [path,value] of Object.entries(values))await set(path,value)}
async function row(path){
  const add=p.locator('[data-lib="row-add"][data-key="'+path+'"]')
  const folded=add.locator('xpath=ancestor::details[not(@open)]')
  while(await folded.count())await folded.first().locator(':scope > summary').click()
  await add.click()
}
async function save(title){
  await p.locator('#feature form button.primary').click()
  await p.locator('#filter').waitFor()
  const made=await record(title)
  assert.ok(made?.fields.brew,title+' was not saved as structured homebrew')
  return made
}
async function newRule(type){
  await go('Rules')
  await lib('new')
  await lib('new-type',type)
}
async function find(title){
  await click('search')
  await p.locator('#query').fill(title)
  const hit=p.locator('#references .row').filter({hasText:title+' · Homebrew'}).first()
  await hit.waitFor()
  await hit.click()
  await p.locator('.reading h2').filter({hasText:title}).first().waitFor()
}

const names={monster:'Gloamfen Lurker',weapon:'Tidewise Gaff',armor:'Reed Mail',shield:'Ferry Board',spell:'Lantern of Moths',species:'Reedling',
  class:'Tidecaller',subclass:'Path of the Ebb',background:'Ferry Hand',feat:'Rope Dancer',condition:'Waterlogged',
  table:'Things in the Reeds',linked:'Sunken Treasure',recipe:'Braid reed mail'}

async function createAll(){
  await newRule('table')
  await fillForm({title:names.linked,dice:'1d4'})
  await row('rows')
  await fillForm({'rows[0].max':4,'rows[0].text':'A silver hook'})
  const linked=await save(names.linked)

  await newRule('table')
  await fillForm({title:names.table,dice:'1d6'})
  await row('rows')
  await set('rows[0].text','Nothing but frogs')
  // The dice are not covered yet, which is a warning and does not stop a save.
  await p.locator('[data-issues="rows"]').filter({hasText:'No result for 2–6'}).waitFor()
  await fillForm({'rows[0].max':6,'rows[0].text':'Something glitters'})
  await choose('rows[0].table',names.linked+' · Homebrew')
  const table=await save(names.table)
  assert.equal(table.fields.brew.rows[0].table,linked.id)

  await newRule('condition')
  await fillForm({title:names.condition,text:'While Waterlogged, you are slow.'})
  await row('effects')
  await fillForm({'effects[0].name':'Heavy','effects[0].text':'Your Speed is halved.'})
  await save(names.condition)

  await newRule('spell')
  await fillForm({title:names.spell,level:2,school:'Conjuration','casting.unit':'Action','range.unit':'Feet','range.amount':60,
    components:['V','S'],'duration.unit':'Minute','duration.amount':10,concentration:true,ritual:true,save:'DEX',
    text:'Moths fill a 10-foot Cube.'})
  await p.locator('[data-suggest="classes"]').selectOption('Druid')
  await save(names.spell)

  await newRule('species')
  await fillForm({title:names.species,creature:'Humanoid',size:['Small'],speed:30})
  await row('traits')
  await fillForm({'traits[0].name':'Bog Stride','traits[0].text':'You can cross reeds without a sound.'})
  await save(names.species)

  await newRule('class')
  await fillForm({title:names.class,die:8,primary:['WIS'],saves:['CON','WIS'],'skills.choose':2,'skills.from':['Nature','Survival'],
    weapons:'Simple weapons',armor:['Light','Shields'],'casting.progression':'Half','casting.ability':'WIS','casting.list':'Druid',
    subclassLevels:'3, 7'})
  await row('features')
  await fillForm({'features[0].name':'Undertow','features[0].text':'You can push a creature 5 feet.'})
  await row('features')
  await fillForm({'features[1].level':3,'features[1].name':'Tidecaller Subclass','features[1].text':'Choose a subclass.'})
  await save(names.class)

  await newRule('subclass')
  await fillForm({title:names.subclass,parent:names.class})
  await row('features')
  await fillForm({'features[0].level':3,'features[0].name':'Low Water','features[0].text':'Water near you is shallow.'})
  await save(names.subclass)

  await newRule('background')
  await fillForm({title:names.background,abilities:['STR','CON','WIS'],feat:'Alert',skills:['Athletics','Survival'],equipment:'Rope, 12 GP'})
  await save(names.background)

  await newRule('feat')
  await fillForm({title:names.feat,category:'General',text:'You keep your footing on any rope.'})
  await save(names.feat)

  await createMonster()

  await go('Gear')
  await lib('new')
  await fillForm({title:names.weapon,category:'Weapon',rarity:'Rare',price:4000,weight:3.5,'weapon.category':'Simple','weapon.kind':'Melee',
    'weapon.properties':['Finesse','Versatile'],'weapon.versatile':'1d8','weapon.mastery':'Sap',bonus:1})
  await row('weapon.damage')
  await fillForm({'weapon.damage[0].dice':'1d6','weapon.damage[0].type':'Piercing'})
  await p.locator('#brew-preview').filter({hasText:'1d6 Piercing'}).waitFor()
  await save(names.weapon)

  await lib('new')
  await fillForm({title:names.armor,category:'Armor',price:900,'armor.category':'Medium','armor.ac':14,'armor.dexCap':2,bonus:1})
  await save(names.armor)
  await lib('new')
  await fillForm({title:names.shield,category:'Armor','armor.category':'Shield','armor.ac':2,bonus:1})
  await save(names.shield)

  await p.locator('[data-lib=category][data-key=recipes]').click()
  await p.locator('[data-lib=new-type][data-key=recipe]').click()
  await set('title',names.recipe)
  await choose('output',names.armor+' · Homebrew')
  await fillForm({days:3,cost:450,materials:'Marsh reeds'})
  const recipe=await save(names.recipe)
  assert.equal(recipe.fields.item,(await record(names.armor)).id)
}

// Also checks messages beside fields, moving rows, the guard against losing work, and duplicating an SRD entry.
async function createMonster(){
  await go('Monsters')
  await lib('new')
  await p.locator('#feature form button.primary').click()
  await p.locator('[data-issues="title"]').filter({hasText:'Enter a name.'}).waitFor()
  await p.locator('[data-issues="hp"]').filter({hasText:'missing'}).waitFor()
  assert.equal((await rows()).some(r=>r.kind==='Monsters'),false)
  await fillForm({title:names.monster,size:['Large'],creature:'Monstrosity',alignment:'Neutral Evil',ac:15,acNote:'mossy hide',hp:85,
    hpFormula:'10d10 + 30',initiative:5,cr:'5',xp:1800,passive:14,languages:'Understands Common',conditionImmunities:['Prone'],
    'scores.STR':18,'scores.DEX':14,'scores.CON':16,'scores.INT':7,'scores.WIS':13,'scores.CHA':8,'saves.DEX':5})
  await row('speeds')
  await set('speeds[0].feet',30)
  await row('traits')
  await fillForm({'traits[0].name':'Reed Veil','traits[0].text':'The lurker has Advantage on Stealth checks.'})
  await row('actions')
  await fillForm({'actions[0].name':'Hook','actions[0].attack.kind':'Melee','actions[0].attack.bonus':7,'actions[0].attack.reach':10})
  await row('actions[0].attack.damage')
  await fillForm({'actions[0].attack.damage[0].dice':'2d6 + 4','actions[0].attack.damage[0].type':'Piercing'})
  await row('actions')
  await fillForm({'actions[1].name':'Fen Breath','actions[1].recharge':'5-6','actions[1].save.ability':'CON','actions[1].save.dc':14,
    'actions[1].save.text':'_Success:_ Half damage.'})
  await p.locator('[data-lib="row-up"][data-key="actions[1]"]').click()
  assert.equal(await at('actions[0].name').inputValue(),'Fen Breath')
  const preview=await p.locator('#brew-preview').innerText()
  for(const text of [names.monster,'Fen Breath','Hook','+7','2d6 + 4','DC 14'])assert.ok(preview.includes(text),'preview lacks '+text)
  await shot('monster-form')
  p.once('dialog',d=>d.dismiss())
  await lib('back')
  assert.equal(await at('title').inputValue(),names.monster)
  await click('go','Prep')
  await p.locator('#notice').filter({hasText:'Save or discard changes first.'}).waitFor()
  await save(names.monster)
  await set2('filter',names.monster)
  await p.locator('select[name=source]').selectOption('Homebrew')
  await p.locator('select[name=crFrom]').selectOption('5')
  await p.locator('select[name=crTo]').selectOption('5')
  await p.locator('select[name=kind]').selectOption('monstrosity')
  await p.locator('[data-lib=view]').filter({hasText:names.monster}).waitFor()
  await lib('clear')
  await set2('filter','Aboleth')
  await p.locator('[data-lib=view]').filter({hasText:'Aboleth'}).first().click()
  await lib('copy')
  assert.equal(await at('ac').inputValue(),'17')
  p.once('dialog',d=>d.accept())
  await at('hp').fill('151')
  await lib('back')
  await p.locator('#filter').waitFor()
}
const set2=(id,value)=>p.locator('#'+id).fill(value)

async function fightWith(){
  await go('Prep')
  await click('new','Prep')
  await set2('title','Reeds at dusk')
  await p.locator('summary').filter({hasText:'Encounter builder'}).click()
  await set2('find-creature','gloamfen')
  await p.locator('#creature').selectOption({label:names.monster+' · 1800 XP · Homebrew'})
  await p.locator('#add-creature').click()
  await set2('find-creature','Giant Toad')
  await p.locator('#creature').selectOption({label:'Giant Toad · 200 XP'})
  await p.locator('#add-creature').click()
  await p.locator('#xp-guidance').filter({hasText:'2000 XP'}).waitFor()
  await submit()
  // A homebrew creature fights with its own numbers, and a homebrew condition brings its own rules.
  await p.getByText('Reeds at dusk',{exact:true}).first().click()
  await dialog().locator('[data-action=fight]').click()
  await p.locator('.war[data-view=setup]').waitFor()
  await p.locator('[data-war=begin]').click()
  const first=p.locator('.fighter').filter({hasText:names.monster}).first()
  await first.filter({hasText:'85'}).click()
  assert.ok(Number(await first.locator('.count').innerText())>=6)
  await p.locator('form[data-form=condition] [name=condition]').selectOption(names.condition)
  await p.locator('form[data-form=condition] button').click()
  await p.locator('[data-war=condition-text]').click()
  await p.locator('.war-dialog').getByText('Your Speed is halved.').waitFor()
  await p.keyboard.press('Escape')
  await p.locator('.hit [name=points]').fill('45')
  await p.locator('.hit [value=hurt]').click()
  await go('Prep')
  const prep=await record('Reeds at dusk')
  assert.deepEqual([prep.fields.foes[0].ac,prep.fields.foes[0].hp,prep.fields.fight.units[0].hp],[15,85,40])
  assert.equal(prep.fields.fight.units[0].conditions,names.condition)
}

async function sourceChanges(){
  await find(names.monster)
  await lib('edit')
  await set('hp',90)
  await save(names.monster)
  await go('Prep')
  await p.getByText('Reeds at dusk',{exact:true}).first().click()
  await dialog().locator('[data-action=edit]').click()
  await p.locator('#roster').getByText('The library entry has changed since it was added.').waitFor()
  await click('close')
  assert.equal((await record('Reeds at dusk')).fields.fight.units[0].hp,40)
}

async function tokensOnMap(){
  await go('Maps')
  await p.waitForSelector('.atlas-stage canvas[data-ready="true"]')
  const records=p.locator('[data-entity=roster]')
  const folded=records.locator('xpath=ancestor::details[not(@open)]')
  while(await folded.count())await folded.first().locator(':scope > summary').click()
  await p.getByLabel('Campaign record').selectOption({label:'Prep · Reeds at dusk'})
  await records.click()
  await p.locator('[data-map=save]').first().click()
  await p.locator('#notice').filter({hasText:'Atlas saved'}).waitFor()
  const map=(await rows()).find(r=>r.kind==='Atlas')
  const tokens=map.fields.chart.shapes.filter(s=>s.kind==='token')
  assert.deepEqual(tokens.map(s=>[s.label,s.tokenSize]),[[names.monster,'Large'],['Giant Toad','Large']])
  assert.equal(tokens[0].entityId,(await record(names.monster)).id)
}

async function buildHero(){
  await go('Characters')
  await hero('guided')
  const h=key=>p.locator('[data-h="'+key+'"]')
  await h('name').fill('Mira Reedwalker')
  await h('class').selectOption(names.class)
  await h('startLevel').selectOption('5')
  await h('subclass').selectOption(names.subclass)
  await hero('tab:1')
  await h('species').selectOption(names.species)
  await h('background').selectOption(names.background)
  await hero('tab:2')
  await h('method').selectOption('Manual')
  for(const [i,n] of [10,16,14,8,15,10].entries())await h('score:'+i).fill(String(n))
  for(const [i,n] of [0,0,1,0,2,0].entries())await h('bonus:'+i).fill(String(n))
  await hero('tab:3')
  await h('armor').selectOption(names.armor)
  await h('weapon').selectOption(names.weapon)
  // Finesse: Dexterity +3, proficiency +3, magic +1.
  await p.getByText('+7 to hit · 1d6 + 4 Piercing · 1d8 + 4 in two hands').waitFor()
  await p.locator('[data-hero^="shield:"]').click()
  await hero('tab:4')
  await p.getByText('Choose 2 skills: Nature, Survival').waitFor()
  await h('feats:'+names.feat).check()
  assert.ok(await h('proficient:Athletics').isChecked())
  await hero('tab:5')
  const book=p.locator('#spellbook')
  await book.locator('select').first().selectOption(names.class)
  await book.locator('select').nth(1).selectOption('2')
  await book.locator('select').nth(2).selectOption('Conjuration')
  await book.getByLabel('Ritual').check()
  await book.getByLabel('Select '+names.spell,{exact:true}).check()
  await hero('tab:6')
  await p.getByText('Features so far').click()
  await p.locator('.rule').filter({hasText:'Undertow'}).filter({hasText:names.class+' 1'}).waitFor()
  await hero('tab:9')
  await checkSheet()
  await shot('sheet')
  await hero('save')
  await p.locator('.hero-page').waitFor()
}
async function checkSheet(){
  const sheet=await p.locator('.hero-sheet').innerText()
  const stats=Object.fromEntries(await p.locator('.hero-sheet .hero-stats').first().locator(':scope > div').evaluateAll(all=>
    all.map(x=>[x.querySelector('small').textContent,x.querySelector('strong').textContent])))
  // HP 8+2 and 4 × (5+2). AC 14 + 1 magic + 2 Dexterity (capped) + 3 shield. Spell DC 8 + 3 + 3.
  assert.deepEqual([stats.HP,stats.AC,stats.Attack,stats['Spell DC']],['38 / 38','20','+7','14'])
  for(const text of [names.species,names.background,names.feat,names.spell,names.armor,names.weapon,'L1 4/4','L2 2/2'])
    assert.ok(sheet.includes(text),'sheet lacks '+text)
}

async function rollAndCraft(){
  await find(names.table)
  await lib('roll')
  const result=await p.locator('#rolled').innerText()
  assert.match(result,/Something glitters[\s\S]*Sunken Treasure · [1-4][\s\S]*A silver hook/)
  await find(names.recipe)
  p.once('dialog',d=>d.accept())
  await p.locator('[name=hero]').selectOption({label:'Mira Reedwalker'})
  await lib('finish')
  await told(names.armor+' delivered to Mira Reedwalker')
  await find(names.weapon)
  await p.locator('input[name=amount]').fill('0')
  await p.locator('[name=hero]').selectOption({label:'Mira Reedwalker'})
  await lib('buy')
  await told('Mira Reedwalker: '+names.weapon+' bought')
  const pack=(await record('Mira Reedwalker')).fields.pack
  assert.deepEqual(pack.map(x=>[x.title,x.qty]),[[names.armor,1],[names.weapon,1]])
  assert.equal((await record(names.recipe)).fields.brew.progress,3)
  await p.locator('[data-lib=part][data-key=stash]').click()
  await p.locator('.carrier summary').filter({hasText:'Mira Reedwalker'}).click()
  await p.locator('.carrier .goods').filter({hasText:names.armor}).waitFor()
}

async function findAll(){
  for(const title of Object.values(names))await find(title)
}

try{
  await openBrowser()
  await click('start')
  await set2('title','The Drowned Ferry')
  await submit()
  await createAll()
  console.log('Created one entry of each type')
  await fightWith()
  await sourceChanges()
  await tokensOnMap()
  console.log('Monster and condition used in a fight and on a map')
  await buildHero()
  await rollAndCraft()
  console.log('Character, table, recipe and inventory used the homebrew')
  await p.reload()
  await findAll()
  await go('Characters')
  // The roster counts with homebrew before any sheet is opened.
  await p.locator('.hero-banner-card').filter({hasText:'38 / 38'}).filter({hasText:'20'}).waitFor()

  await p.setViewportSize({width:390,height:844})
  await find(names.monster)
  await noOverflow('monster entry')
  await lib('edit')
  await unfold('actions[1].name')
  await noOverflow('monster form')
  await shot('phone-form')
  await lib('preview')
  await noOverflow('preview')
  await lib('back')
  for(const type of [names.class,names.table,names.spell]){
    await find(type)
    await lib('edit')
    await noOverflow(type+' form')
    await lib('back')
  }
  await go('Gear')
  await find(names.armor)
  await lib('edit')
  await noOverflow('item form')
  await lib('back')
  console.log('Found after reload, forms fit a phone')

  await go('Vault')
  const [file]=await Promise.all([p.waitForEvent('download'),p.locator('[data-action=export]').first().click()])
  const pack=output+'/homebrew.grimoirepack'
  await file.saveAs(pack)
  const before=await rows()
  await p.context().close()

  await openBrowser()
  await go('Vault')
  await click('import')
  await p.locator('#source').setInputFiles(pack)
  await dialog().locator('[type=submit]').click()
  await p.locator('.review').first().waitFor()
  await submit()
  const after=await rows()
  assert.equal(after.length,before.length)
  for(const r of before)assert.deepEqual(after.find(x=>x.id===r.id)?.fields.brew,r.fields.brew,r.title)
  await findAll()
  await find(names.table)
  await lib('roll')
  await p.locator('#rolled').filter({hasText:'A silver hook'}).waitFor()
  await go('Characters')
  await p.locator('[data-hero^="open:"]').first().click()
  await checkSheet()
  await go('Prep')
  await p.getByText('Reeds at dusk',{exact:true}).first().click()
  await dialog().locator('.row').filter({hasText:'40 HP'}).first().waitFor()
  await click('close')
  console.log('Export and import into a clean browser kept everything working')

  // A second import as separate copies must point at the copies.
  await go('Vault')
  await click('import')
  await p.locator('#source').setInputFiles(pack)
  await dialog().locator('[type=submit]').click()
  await p.locator('#conflicts').selectOption('copy')
  await submit()
  const all=await rows(),old=new Set(before.map(r=>r.id)),copies=all.filter(r=>!old.has(r.id))
  const copy=title=>copies.find(r=>r.title===title)
  assert.equal(copies.length,before.length)
  assert.equal(copy(names.table).fields.brew.rows[0].table,copy(names.linked).id)
  assert.equal(copy(names.recipe).fields.brew.output,copy(names.armor).id)
  assert.equal(copy('Reeds at dusk').fields.foes[0].id,copy(names.monster).id)
  assert.equal(copy('Reeds at dusk').fields.fight.units[0].key,copy(names.monster).id+'#1')
  assert.equal(copy('Mira Reedwalker').fields.pack[0].id,copy(names.armor).id)
  assert.deepEqual(errors,[])
  console.log('Separate copies link to one another')
}catch(error){
  console.error(errors,(await p.locator('body').innerText().catch(()=>'')).slice(-1500))
  await shot('failure').catch(()=>{})
  throw error
}finally{
  await browser.close()
  server.httpServer.close()
}
