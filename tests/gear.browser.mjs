// The Gear chapter in a real browser, at a desk and on a phone: wares, shops, treasure and the party stash, with homebrew in each.
// GRIMOIRE_RECORDS=10000 changes how many extra entries the speed check adds.
import {chromium} from 'playwright'
import {preview} from 'vite'
import assert from 'node:assert/strict'
import {mkdirSync,writeFileSync} from 'node:fs'
import {entry} from '../src/core/journal.ts'
import {exportPack} from '../src/packs/pack.ts'

const port=Number(process.env.GRIMOIRE_TEST_PORT)||4198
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
  p.on('pageerror',err=>{errors.push(err.message);console.error(err.message)})
  p.setDefaultTimeout(8000)
  await p.goto(url)
}
const isPhone=()=>p.viewportSize().width<700
const go=async tab=>{
  await p.evaluate(hash=>{location.hash=hash},'#/'+tab.toLowerCase())
  await p.locator('body[data-tab='+tab.toLowerCase()+']').waitFor()
}
const at=(op,key)=>p.locator('.gear [data-gear="'+op+'"]'+(key===undefined?'':'[data-key="'+key+'"]')).filter({visible:true}).first()
const gear=(op,key)=>at(op,key).click()
const lib=(op,key)=>p.locator('[data-lib="'+op+'"]'+(key===undefined?'':'[data-key="'+key+'"]')).filter({visible:true}).first().click()
/** The tabs are drawn by the wares and by the other parts, each for itself. */
const part=async key=>{
  await p.locator('.gear-nav button[data-key="'+key+'"]'+(key==='wares'?',.gear-nav [data-lib=wares]':'')).first().click()
  if(key==='wares')await p.locator('.library[data-page=gear]').waitFor()
}
const view=name=>p.locator('.gear[data-view='+name+']').waitFor()
const dealt=text=>p.locator('.last-deal').filter({hasText:text}).waitFor()
const deal=name=>p.locator('#deal [name='+name+']')
const agree=async()=>{await p.locator('#deal [type=submit]').click();await p.locator('#deal').waitFor({state:'detached'})}
const line=name=>p.locator('.goods').filter({hasText:name}).filter({visible:true}).first()
const press=(name,op)=>line(name).locator('[data-gear="'+op+'"]').click()
const said=text=>p.locator('#notice').filter({hasText:text}).waitFor()
/** Looks for an item in the window and takes it. */
async function choose(words,name=words){
  await p.locator('#choose [name=find]').pressSequentially(words)
  await p.locator('#choose .goods').filter({hasText:name}).first().getByRole('button').click()
  await p.locator('#choose').waitFor({state:'detached'})
}
const packOf=r=>((r.kind==='Campaign'?r.fields.stash:r.fields)?.pack??[]).map(s=>s.qty+' '+(s.as??s.title)).sort()
const purseOf=r=>(r.kind==='Campaign'?r.fields.stash:r.fields)?.purse??0
const shot=async name=>{await p.evaluate(()=>document.fonts.ready);await p.waitForTimeout(200);await p.screenshot({path:output+'/gear-'+(isPhone()?'phone-':'')+name+'.png'})}
async function touchable(where){
  assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),where+' overflows sideways')
  if(!isPhone())return
  const small=await p.evaluate(()=>[...document.querySelectorAll('.gear :is(button:not(.link),select,summary,textarea,input),.library[data-page=gear] :is(button,select,summary,input),.gear-window :is(button,select,summary,input)')]
    .filter(el=>el.checkVisibility()).map(el=>[(el.getAttribute('aria-label')||el.textContent).trim().slice(0,30),el.getBoundingClientRect()])
    .filter(([,r])=>r.height&&(r.height<43.5||r.width<43.5)).map(([text,r])=>text+' '+Math.round(r.width)+'×'+Math.round(r.height)))
  assert.deepEqual(small,[],where+' has targets that are too small')
}
// Taking in 10,000 entries keeps the page busy, and on a slow machine a click only returns when that is over.
async function restore(rows){
  const file=output+'/gear-'+port+'.grimoirepack'
  writeFileSync(file,Buffer.from(await (await exportPack({records:rows.map((r,_,all)=>({...r,campaignId:all[0].id})),assets:[]})).arrayBuffer()))
  await p.locator('[data-action=import]').first().click()
  await p.locator('#source').setInputFiles(file)
  await p.locator('#modal [type=submit]').click({timeout:60000})
  await p.locator('.review').first().waitFor({timeout:60000})
  await p.locator('#modal [type=submit]').click({timeout:60000})
  await p.locator('#modal').waitFor({state:'hidden',timeout:60000})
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
const lantern='Gull Lantern',salt='Harbour Salt'
const base=()=>[entry('Campaign','The Salt Road','',{stash:{purse:30000,pack:[]}}),
  entry('Characters','Mira Vane','',{hero:{levels:Array(4).fill('Fighter')},purse:12340,pack:[{id:'equipment/rope',title:'Rope',qty:2}]}),
  entry('Characters','Tomas Reed','',{hero:{levels:Array(4).fill('Fighter')},purse:5000}),
  entry('Gear',lantern,'A lantern that only gulls can see.',{group:'Wondrous Item',rarity:'Uncommon'}),
  entry('Gear',salt,'Grey and bitter.',{group:'Trade Goods',price:500}),
  entry('NPCs','Oda Brand','Keeps the ferry.',{Species:'Human'}),
  entry('Prep','Ambush at the toll','',{foes:[{id:'monsters/ogre',name:'Ogre',hp:68,xp:450,count:3,actions:''}]}),
  entry('Sessions','Session 7: The toll','',{dossier:{Stage:'Planning'}})]

// Cards, shelves, filters, both views, and an item page. Homebrew stands among the rest.
async function wares(){
  await go('Gear')
  await p.locator('.ware').first().waitFor()
  assert.ok(await p.locator('.ware img').count()>20)
  await touchable('Wares')
  await shot('wares')
  await p.locator('[name=q]').click()
  await p.locator('[name=q]').pressSequentially('gull')
  await p.locator('#count').filter({hasText:/^1 /}).waitFor()
  assert.equal(await p.locator('.ware .price-tag').first().textContent(),'400 gp')
  await lib('quick-stash')
  await said(lantern)
  assert.deepEqual(packOf(await stored('The Salt Road')),['1 '+lantern])
  await p.locator('[name=q]').fill('')
  const all=await p.locator('#count').textContent()
  await p.locator('#kinds button').first().click()
  await p.waitForFunction(was=>document.querySelector('#count').textContent!==was,all)
  await p.locator('#kinds button').first().click()
  if(isPhone())await p.locator('.filters summary').click()
  await p.locator('[name=rarity]').selectOption('Legendary')
  await p.waitForFunction(was=>document.querySelector('#count').textContent!==was,all)
  await p.locator('[name=rarity]').selectOption('')
  await p.locator('[name=sort]').selectOption({index:1})
  if(isPhone())await p.locator('.filters summary').click()
  const star=p.locator('#matches>.beasts:not(.strip) .beast-star').first(),was=await star.getAttribute('aria-pressed')
  await star.click()
  await p.waitForFunction(was=>(document.querySelector('#matches>.beasts:not(.strip) .beast-star')?.getAttribute('aria-pressed')??was)!==was,was)
  // A magic weapon asks which one and what it is made from.
  await p.locator('[name=q]').fill('weapon, +1')
  await p.locator('.beast-open').first().click()
  await p.locator('.reading h2').filter({hasText:'Weapon, +1'}).waitFor()
  await p.locator('.reading [name=as]').selectOption('+2 Weapon')
  await p.locator('.reading [name=base]').selectOption('equipment/longsword')
  await p.locator('.reading [name=hero]').selectOption({label:'Mira Vane'})
  await touchable('An item')
  await shot('item')
  await lib('give')
  await said('+2 Longsword given to Mira Vane')
  assert.ok(packOf(await stored('Mira Vane')).includes('1 +2 Longsword'))
  if(isPhone())await p.goBack()
  // A new item, made here, with a price of its own.
  await lib('new')
  await p.locator('input[name=title]').fill('Tide Glass')
  await p.getByRole('button',{name:'Save homebrew'}).first().click()
  await p.waitForFunction(()=>/Tide Glass/.test(document.querySelector('.reading h2')?.textContent??''))
  // On a phone the page covers the list, and Back uncovers it.
  if(isPhone()){await p.goBack();await p.locator('.gear-nav button').first().waitFor()}
}
async function shops(){
  await go('Gear')
  await part('shops')
  await gear('new-shop')
  await view('new-shop')
  await p.locator('[name=kind]').selectOption('market')
  await p.locator('[name=town]').selectOption('city')
  await p.locator('[name=source]').selectOption('mixed')
  await p.locator('[name=title]').click()
  await p.keyboard.press('ControlOrMeta+a')
  await p.keyboard.type('The Tin Goose')
  await gear('roll-shop')
  assert.equal(await p.locator('[name=title]').inputValue(),'The Tin Goose','what was typed is kept')
  await gear('roll-oddity')
  await gear('roll-keeper')
  await gear('lock-good')
  const kept=await p.locator('.goods .goods-name').first().innerText()
  await gear('roll-shop')
  assert.ok((await p.locator('.goods .goods-name').allInnerTexts()).includes(kept),'a locked thing stays')
  await gear('undo-roll')
  const shelf=await p.locator('.goods').count()
  await gear('drop-good')
  assert.equal(await p.locator('.goods').count(),shelf-1)
  await gear('roll-good')
  await gear('add-shelf')
  await touchable('Choosing')
  await choose('harbour',salt)
  await touchable('A new shop')
  await shot('new-shop')
  await gear('save-shop')
  await view('shop')
  await dealt('The Tin Goose is open')
  await p.locator('.last-deal [data-gear=hush]').click()
  await touchable('A shop')
  await shot('shop')
  // Buying homebrew.
  await p.locator('[name=buyer]').selectOption({label:'Tomas Reed'})
  const shelfOf=async()=>(await stored('The Tin Goose')).fields.shop
  const had=(await shelfOf()).stock.filter(g=>g.title===salt).reduce((n,g)=>n+g.qty,0),till=(await shelfOf()).till
  await press(salt,'buy')
  await touchable('Buying')
  await agree()
  await dealt(salt+' bought for 5 gp')
  assert.deepEqual([purseOf(await stored('Tomas Reed')),packOf(await stored('Tomas Reed'))],[4500,['1 '+salt]])
  assert.deepEqual([(await shelfOf()).stock.filter(g=>g.title===salt).reduce((n,g)=>n+g.qty,0),(await shelfOf()).till],[had-1,till+500])
  // Undo, and once more.
  await gear('undo')
  await dealt('Taken back')
  assert.deepEqual([purseOf(await stored('Tomas Reed')),packOf(await stored('Tomas Reed'))],[5000,[]])
  await press(salt,'buy');await agree()
  await p.locator('.trade section').nth(1).locator('.goods').filter({hasText:salt}).locator('[data-gear=sell-here]').click()
  assert.equal(await deal('each').inputValue(),'5 gp')
  await agree()
  assert.equal(purseOf(await stored('Tomas Reed')),5000)
  // More than there is in the purse.
  await gear('buy','0')
  await deal('each').fill('9000 gp')
  await p.locator('#deal .tell').filter({hasText:'more than there is'}).waitFor()
  await p.locator('#deal [type=submit]').click()
  await p.locator('#deal .error').filter({hasText:'not enough coin'}).waitFor()
  await p.keyboard.press('Escape')
  await gear('rate','10')
  await dealt('Prices are at 110%')
  assert.equal((await shelfOf()).rate,110)
  assert.equal(await p.evaluate(()=>document.activeElement.dataset.gear),'rate','the keyboard stays')
  await gear('rate','0')
  await dealt('Prices are at 100%')
  await gear('till');await deal('sum').fill('75 gp');await agree()
  assert.equal((await shelfOf()).till,7500)
  await gear('edit-good','0');await deal('qty').fill('0');await agree()
  await dealt('off the shelf')
  await gear('add-good');await choose('gull',lantern)
  assert.ok((await shelfOf()).stock.some(g=>g.title===lantern&&g.price===40000))
  await gear('keeper');await deal('who').selectOption({label:'Oda Brand'});await agree()
  await p.locator('.keeper').filter({hasText:'Oda Brand'}).waitFor()
  await gear('restock')
  await dealt('New stock')
  assert.ok((await shelfOf()).stock.some(g=>g.title===lantern),'what was put there by hand stays')
  await p.locator('[name=buyer]').selectOption({label:'Mira Vane'})
  await p.locator('.last-deal [data-gear=undo]').waitFor()
  // Back closes an open window, and the page stays.
  await gear('add-good')
  await p.goBack()
  await p.locator('#choose').waitFor({state:'detached'})
  await view('shop')
  await gear('tonight')
  await p.locator('.shop [data-gear=tonight]:disabled').waitFor()
  await p.locator('.goods [data-gear=peek]').first().click()
  await p.locator('#peek').waitFor()
  await touchable('A look at an item')
  await p.keyboard.press('Escape')
  await p.locator('.keeper .link').click()
  await p.locator('.people[data-view=person]').waitFor()
  // The first step back leads to everybody, the next one to the shop.
  await p.goBack()
  await p.locator('.people-wall').waitFor()
  await p.goBack()
  await view('shop')
  await gear('back')
  await view('street')
  await gear('shop')
  await view('shop')
  await p.goBack()
  await view('street')
  await touchable('The street')
  await shot('street')
}
async function treasure(){
  await go('Gear')
  await part('treasure')
  await view('treasure')
  await p.locator('[name=place]').selectOption('tomb')
  await p.locator('[name=size]').selectOption('fight')
  await p.locator('.hint').filter({hasText:'1,350 XP'}).waitFor()
  await p.locator('[name=size]').selectOption('hoard')
  await p.locator('[name=generosity]').selectOption('150')
  await p.locator('[name=who]').selectOption('own')
  await p.locator('[name=level]').fill('9')
  await p.keyboard.press('Tab')
  await p.locator('.hint').filter({hasText:'level 9'}).waitFor()
  await p.locator('[name=who]').selectOption('party')
  // Only homebrew.
  await p.locator('[name=source]').selectOption('own')
  await gear('roll-treasure')
  await gear('more-line','magic')
  await line(lantern).waitFor()
  await p.locator('[name=source]').selectOption('mixed')
  await press(lantern,'lock-line')
  await gear('roll-treasure')
  await line(lantern).waitFor()
  for(const kind of ['coins','gem','art','thing','magic'])await gear('more-line',kind)
  await gear('undo-roll')
  const lines=()=>p.locator('.loot .goods').count(),many=await lines()
  await gear('roll-line')
  assert.equal(await lines(),many)
  await gear('add-line');await choose('harbour',salt)
  await touchable('Treasure')
  await shot('treasure')
  // One thing to one character, the way back, and then everything in the stash.
  const stash=await stored('The Salt Road')
  await press(salt,'give-line')
  await deal('who').selectOption({label:'Mira Vane'})
  await agree()
  assert.ok(packOf(await stored('Mira Vane')).includes('1 '+salt))
  await gear('undo')
  await line(salt).waitFor()
  assert.ok(!packOf(await stored('Mira Vane')).includes('1 '+salt))
  assert.deepEqual(packOf(await stored('The Salt Road')),packOf(stash))
  // Before that undo there was a step back, and it brought what had been given away.
  assert.ok(await at('undo-roll').isDisabled())
  await press(salt,'edit-line');await deal('qty').fill('3');await agree()
  await gear('keep-hoard')
  await deal('note').fill('Under the altar')
  await agree()
  const note=await stored('Under the altar')
  assert.match(note.body,/3 × Harbour Salt/)
  await gear('hoard')
  await p.locator('.treasure h2').filter({hasText:'Under the altar'}).waitFor()
  await touchable('A kept treasure')
  await gear('to-stash')
  await dealt('The treasure is in the stash')
  const now=await stored('The Salt Road')
  assert.ok(packOf(now).includes('3 '+salt)&&purseOf(now)>purseOf(stash))
  assert.ok((await stored('Under the altar')).fields.hoard.given)
  assert.ok(await at('undo-roll').isDisabled())
  // What was handed out cannot be handed out twice by accident.
  await gear('hoard')
  await p.locator('.treasure h2').filter({hasText:'Under the altar'}).waitFor()
  assert.equal(await p.locator('.treasure :is([data-gear=to-stash],[data-gear=give-line])').count(),0)
  await gear('again')
  await at('to-stash').waitFor()
  await gear('more-line','coins')
  await gear('new-treasure')
  await said('were not saved')
  // A loose treasure survives handing out another one.
  await gear('undo-roll')
  await gear('save-hoard')
  await dealt('Under the altar is saved')
  await gear('new-treasure')
  assert.equal(await p.getByText('were not saved').filter({visible:true}).count(),0)
  await gear('add-line');await choose('lantern',lantern)
  await gear('hoard')
  await p.locator('.treasure h2').filter({hasText:'Under the altar'}).waitFor()
  await press(salt,'give-line');await deal('who').selectOption({label:'Tomas Reed'});await agree()
  await dealt('given to Tomas Reed')
  // The way back is there after a look elsewhere, and does what it says.
  await go('Combat')
  await go('Gear')
  await gear('undo')
  await line(salt).waitFor()
  assert.ok(!packOf(await stored('Tomas Reed')).some(x=>x.endsWith(salt)))
  await gear('undo-roll')
  await line(lantern).waitFor()
  assert.equal(await line(salt).count(),0)
}
async function stash(){
  await go('Gear')
  await part('stash')
  await view('stash')
  await touchable('The stash')
  await shot('stash')
  await gear('add');await choose('harbour',salt)
  await press(salt,'give');await deal('who').selectOption({label:'Mira Vane'});await agree()
  await p.locator('.gifts li').filter({hasText:'Mira Vane'}).filter({hasText:salt}).waitFor()
  await p.locator('.carrier summary').filter({hasText:'Mira Vane'}).click()
  await p.locator('.carrier[open] .goods').filter({hasText:'Harbour Salt'}).locator('[data-gear=give]').click()
  await deal('who').selectOption({label:'Party stash'});await agree()
  await dealt('put in the stash')
  await gear('coins');await deal('sum').fill('12 gp 3 sp');await agree()
  const before=purseOf(await stored('The Salt Road'))
  await gear('split')
  await dealt('for each of 2')
  assert.equal(purseOf(await stored('The Salt Road')),before%2)
  await gear('undo')
  await dealt('Taken back')
  assert.equal(purseOf(await stored('The Salt Road')),before)
  await press(salt,'stack');await deal('note').fill('From the wreck');await agree()
  await line('From the wreck').waitFor()
  const purse=purseOf(await stored('The Salt Road'))
  await press(salt,'sell');await agree()
  await dealt('sold for 5 gp')
  assert.equal(purseOf(await stored('The Salt Road')),purse+500)
  // Something that no book knows.
  await gear('add')
  await p.locator('#choose summary').click()
  await p.locator('#choose [name=title]').fill('A letter <b>sealed</b> & wet')
  await p.locator('#choose [name=worth]').fill('7 gp')
  await touchable('Something without an entry')
  await p.locator('#choose .loose [type=submit]').click()
  await line('A letter <b>sealed</b> & wet').waitFor()
  await p.reload()
  await part('stash')
  await view('stash')
  await line('A letter <b>sealed</b> & wet').waitFor()
  await p.locator('[data-action=ledger]').filter({visible:true}).first().click()
  await p.locator('#gear-totals').filter({hasText:'Party stash'}).waitFor()
  await p.locator('#modal [data-action=close]').first().click()
}
// Everything comes out in a pack, and goes in again somewhere else.
async function pack(){
  await go('Vault')
  const [file]=await Promise.all([p.waitForEvent('download'),p.locator('[data-action=export]').first().click()])
  const path=output+'/gear-out-'+port+'.grimoirepack'
  await file.saveAs(path)
  const wanted=(await records()).filter(r=>['Campaign','Characters','Places','Gear'].includes(r.kind)).map(r=>[r.title,packOf(r),purseOf(r),r.fields.shop?.stock.length??0]).sort()
  const phone=isPhone()
  await context.close()
  await open(phone)
  await p.locator('[data-action=import]').first().click()
  await p.locator('#source').setInputFiles(path)
  await p.locator('#modal [type=submit]').click()
  await p.locator('.review').first().waitFor()
  await p.locator('#modal [type=submit]').click()
  await p.locator('#modal').waitFor({state:'hidden'})
  assert.deepEqual((await records()).filter(r=>['Campaign','Characters','Places','Gear'].includes(r.kind)).map(r=>[r.title,packOf(r),purseOf(r),r.fields.shop?.stock.length??0]).sort(),wanted)
  await go('Gear')
  await part('stash')
  await line('A letter').waitFor()
}
async function firstVisit(){
  await go('Gear')
  await p.locator('.ware').first().waitFor()
  await part('stash')
  await p.getByText('No campaign yet').waitFor()
  await part('shops')
  await gear('new-shop')
  await view('new-shop')
  await part('treasure')
  await gear('roll-treasure')
  await p.locator('.loot .goods').first().waitFor()
}
async function speed(){
  const words=['harbour','bell','salt','lantern','orchard','ferry']
  await restore([...base(),...Array.from({length:many},(_,i)=>entry(['Gear','Notes','NPCs'][i%3],words[i%6]+' '+i,'Invented text about the '+words[(i+1)%6]+'. '.repeat(20),i%3?{}:{group:'Trade Goods',price:i+1}))])
  const time=async work=>{const from=Date.now();await work();return Date.now()-from}
  const began=await time(async()=>{await p.reload();await p.locator('body[data-tab]').waitFor()})
  const drawn=await time(async()=>{await go('Gear');await p.locator('.ware').first().waitFor()})
  // The middle of three, because other tests share the machine and one of them can stop it for a moment.
  const searched=await p.evaluate(()=>{const q=document.querySelector('[name=q]'),runs=[[],[],[]];for(let n=0;n<3;n++)['harb','lantern 3','salt'].forEach((w,i)=>{q.value=w;const t=performance.now();q.dispatchEvent(new Event('input',{bubbles:true}));void document.body.offsetHeight;runs[i].push(performance.now()-t)});return runs.map(r=>r.sort((a,b)=>a-b)[1])})
  await part('shops');await gear('new-shop')
  const roll=op=>p.evaluate(op=>Array.from({length:3},()=>{const t=performance.now();document.querySelector('[data-gear='+op+']').click();void document.body.offsetHeight;return performance.now()-t}).sort((a,b)=>a-b)[1],op)
  const shop=await roll('roll-shop')
  await part('treasure')
  const loot=await roll('roll-treasure')
  await part('stash')
  await gear('add')
  const found=await p.evaluate(()=>{const q=document.querySelector('[name=find]');q.value='harbour';const t=performance.now();q.dispatchEvent(new Event('input',{bubbles:true}));void document.body.offsetHeight;return performance.now()-t})
  await p.locator('#choose [name=find]').fill('')
  await choose('harbour 6','harbour 6')
  await dealt('harbour 6')
  console.log(many+' entries: start '+began+' ms, tab '+drawn+' ms, search '+searched.map(Math.round)+' ms, shop '+Math.round(shop)+' ms, treasure '+Math.round(loot)+' ms, choosing '+Math.round(found)+' ms')
  assert.ok(Math.max(...searched,found)<250&&shop<500&&loot<500)
}
try{
  // GRIMOIRE_STEPS=shops,stash runs only those, while one is being worked on.
  const only=process.env.GRIMOIRE_STEPS?.split(','),wanted=name=>!only||only.includes(name)
  for(const phone of [false,true]){
    await open(phone)
    await restore(base())
    for(const step of [wares,shops,treasure,stash,pack].filter(s=>wanted(s.name))){
      await step().catch(async err=>{await shot('failed');throw Error((phone?'phone':'desktop')+' · '+step.name+': '+err.message,{cause:err})})
      console.log((phone?'phone':'desktop')+' · '+step.name+' passed')
    }
    await context.close()
  }
  if(wanted('firstVisit')){await open(true);await firstVisit();await context.close()}
  if(wanted('speed')){await open(false);await speed();await context.close()}
  assert.deepEqual(errors,[])
}finally{
  await browser.close()
  await new Promise(done=>server.httpServer.close(done))
}
