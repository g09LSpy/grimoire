// A journal of the original workbench moves in, and every tool it had is used here: on a desktop and on a phone.
import {chromium} from 'playwright'
import {preview} from 'vite'
import assert from 'node:assert/strict'
import {mkdirSync} from 'node:fs'
import {deflateSync,crc32} from 'node:zlib'
const port=Number(process.env.GRIMOIRE_TEST_PORT)||4500
const output=process.env.GRIMOIRE_SCREENSHOTS||'screenshots'
mkdirSync(output,{recursive:true})

// A plain red picture, 2400 wide so that it has to shrink.
function png(width,height){
  const chunk=(type,data)=>{
    const body=Buffer.concat([Buffer.from(type),data]),size=Buffer.alloc(4),sum=Buffer.alloc(4)
    size.writeUInt32BE(data.length);sum.writeUInt32BE(crc32(body))
    return Buffer.concat([size,body,sum])
  }
  const head=Buffer.alloc(13)
  head.writeUInt32BE(width,0);head.writeUInt32BE(height,4);head.set([8,2,0,0,0],8)
  const line=Buffer.concat([Buffer.from([0]),...Array(width).fill(Buffer.from([200,30,30]))])
  const data=deflateSync(Buffer.concat(Array(height).fill(line)))
  return Buffer.concat([Buffer.from([137,80,78,71,13,10,26,10]),chunk('IHDR',head),chunk('IDAT',data),chunk('IEND',Buffer.alloc(0))])
}
const picture=(w,h)=>'data:image/png;base64,'+png(w,h).toString('base64')
const sheet=(body,fields)=>body+'\n⟡GRIMOIRE⟡'+JSON.stringify(fields)
const journal=[
  ['Characters','Canon','Ves Marrow',sheet('Walks the pier.',{Player:'Noor','Class and levels':'Cleric 3 / Warlock 2',Level:'5',Species:'Human',
    Background:'Acolyte',STR:'10',DEX:'14',CON:'14',INT:'10',WIS:'16',CHA:'13',Religion:'Proficient','WIS save':'Proficient',
    AC:'17','Max HP':'38','Current HP':'12','Temp HP':'2','Slots 1':'4','Spent 1':'3','Slots 2':'2','Spent 2':'1','Death successes':'1',
    Inspiration:'',AP:'4',Ascension:'1/3',Conditions:'Poisoned','Casting ability':'WIS','Cantrips and spells':'Guidance, Bless',
    'Equipment and currency':'Bell rope',Backstory:'Raised by gulls.',image:picture(64,80)})],
  ['NPCs','DM secret','Captain Reed',sheet('Secretly the smuggler.',{Faction:'Tide Guild',Occupation:'Harbour master',Secrets:'Sold the bell'})],
  ['NPCs','Canon','Mother Teal',sheet('Sells nets.',{Faction:'Crows'})],
  ['Gear','Canon','Tide lantern',sheet('Burns under water.',{Owner:'[[Ves Marrow]]',Quantity:'2',Weight:'1.5',Value:'12.5'})],
  ['Gear','Mystery','Glass idol',sheet('',{Owner:'Captain Reed',Quantity:'',Weight:'4',Value:'0.55'})],
  ['Prep','Proposal','Print the bell',sheet('',{'Print hours':'6.5','Filament g':'900','Cost per kg':'20',Priority:'Essential','Paint status':'Primed'})],
  ['Prep','Future','Print the pier',sheet('',{'Print hours':'','Filament g':'350','Cost per kg':'',Priority:'Later'})],
  ['Sessions','Player knowledge','Session 1',sheet('The ferry sank.',{Location:'Pier','Dutch narration':'De klok *luidt*.\nNiemand trekt.'})],
  ['Monsters','Canon','Brine hound',sheet('A wet dog.',{Type:'Beast',CR:'2','Boss phases':'Below half: howls','Loot':'Salt pearl'})],
  ['Places','Player knowledge','Gull Rock',sheet('The keeper is dead.',{Region:'Coast','Player handout':'A **light** at [[Gull Rock]].',Secrets:'A trapdoor'})],
  ['Story','Canon','The drowned bell',sheet('It rings.',{Progress:'Active','Clue 1':'Wet rope'})],
  ['Atlas','DM secret','Old harbour',JSON.stringify({cols:24,rows:12,image:picture(2400,1200),
    lines:[['Wall',[[128,128],[512,128]],'',64],['Label',[[256,320]],'Pier',64]]})]
]

const server=await preview({preview:{host:'127.0.0.1',port,strictPort:true}})
const browser=await chromium.launch({executablePath:process.env.CHROMIUM||undefined})
const errors=[]
let p

const click=(action,id)=>p.locator('[data-action="'+action+'"]'+(id===undefined?'':'[data-id="'+id+'"]')).first().click()
// On a phone the chapters are behind the All button of the dock.
const go=async id=>{
  await p.locator('body[data-tab] .bar').first().waitFor()
  const all=p.locator('.dock [data-shell=drawer]')
  if(await all.isVisible())await all.click()
  await p.locator('nav [data-action=go][data-id="'+id+'"]:visible').first().click()
  await p.locator('body[data-tab="'+id.toLowerCase()+'"]').waitFor()
}
const dialog=()=>p.locator('#modal')
const save=async()=>{await dialog().locator('[type=submit]').click();await dialog().waitFor({state:'hidden'})}
const openEntry=title=>p.locator('#page [data-action=open]').filter({hasText:title}).first().click()
const track=key=>p.locator('.trackers [data-hero="track:'+key+'"]').click()
const panelRow=name=>p.locator('.trackers .row').filter({hasText:name}).first()
const says=async(name,text)=>panelRow(name).filter({hasText:text}).waitFor()
const shot=async name=>{await p.evaluate(()=>document.fonts.ready);await p.screenshot({path:output+'/'+name+'.png',fullPage:true})}
const fits=async where=>assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),where+' is wider than the screen')
const titles=()=>p.locator('#chapter-rows .row strong').allTextContents()
const read=store=>p.evaluate(name=>new Promise((resolve,reject)=>{
  const open=indexedDB.open('grimoire-dm')
  open.onerror=()=>reject(open.error)
  open.onsuccess=()=>{
    const all=open.result.transaction(name).objectStore(name).getAll()
    all.onsuccess=()=>resolve(name==='assets'?all.result.length:all.result)
    all.onerror=()=>reject(all.error)
    open.result.close()
  }
}),store)
const record=async title=>(await read('records')).find(r=>r.title===title)
const file={name:'journal.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify({grimoire:1,data:journal}))}

async function importing(){
  await p.locator('#name').fill('The Drowned Bell')
  await p.locator('#source').setInputFiles(file)
  await dialog().locator('[type=submit]').click()
  await dialog().getByText('Review 13 entries').waitFor()
  await save()
  // The same journal again, now from this device: nothing is new but one line.
  await p.evaluate(rows=>localStorage.setItem('grimoire01',JSON.stringify(rows)),[...journal,['Notes','Canon','A new thought','Ask Reed.']])
  await go('Vault')
  await click('import')
  await p.locator('#old').check()
  await dialog().locator('[type=submit]').click()
  await dialog().locator('#already').filter({hasText:'12 of 13'}).waitFor()
  assert.equal(await dialog().getByText('Already in your grimoire',{exact:true}).count(),12)
  assert.equal(await dialog().locator('.review input[type=checkbox]:checked').count(),1)
  await shot(prefix+'import')
  await save()
  assert.equal((await read('records')).length,14)
}

async function rebuilding(){
  await go('Characters')
  await p.getByRole('button',{name:'Rebuild as a full sheet'}).click()
  await p.locator('#rebuilt').getByText('Every original field stays').waitFor()
  assert.match(await p.locator('img[alt="Character portrait"]').getAttribute('src'),/^data:image\/jpeg/)
  await shot(prefix+'rebuild')
  p.once('dialog',d=>d.accept())
  await p.locator('[data-hero=save]').first().click()
  await p.locator('[data-hero^="open:"]').click()
  await says('Hit Points','12 / 38 · 2 temporary')
  await says('Level 1 slots','1 of 4 left')
  await says('Level 2 slots','1 of 2 left')
  await says('Pact Magic','2 of 2 left')
  await says('Death saves','1 saved')
  await says('AP','4')
  await says('Ascension','1 / 3')
  const row=await record('Ves Marrow')
  assert.equal(row.fields.Backstory,'Raised by gulls.')
  assert.equal(row.fields.originalCharacter.AP,'4')
  assert.ok(row.imageId)
}

async function trackers(){
  const versions=(await record('Ves Marrow')).history.length,saved=(await read('snapshots')).length
  await track('hp:-1');await track('hp:-1');await track('hp:-1')
  await says('Hit Points','11 / 38')
  await p.locator('#hp-amount').fill('6');await track('damage')
  await says('Hit Points','5 / 38')
  await track('undo')
  await says('Hit Points','11 / 38')
  await track('slot:0:0');await track('pact:0');await track('inspired');await track('exhaustion:1');await track('failures:1')
  await p.locator('.trackers summary').filter({hasText:'Conditions'}).click()
  await track('condition:Prone')
  await p.locator('.trackers summary').filter({hasText:'Conditions · Poisoned, Prone'}).waitFor()
  await track('count:field:AP:1')
  await p.locator('.trackers summary').filter({hasText:'Add a counter'}).click()
  await p.locator('#counter-name').fill('Bell omens')
  await p.locator('#counter-now').fill('0');await p.locator('#counter-max').fill('2')
  await p.locator('#counter-reset').selectOption('short')
  await track('keep:')
  await says('Bell omens','0 / 2 · resets on a Short or Long Rest')
  await says('Level 1 slots','0 of 4 left');await says('Pact Magic','1 of 2 left');await says('Exhaustion','Level 1')
  await shot(prefix+'trackers')
  await fits('The sheet')
  // Nothing was written yet, so an evening of taps does not push out the recovery snapshots.
  assert.equal((await read('snapshots')).length,saved)
  // Another chapter only opens once the changes are saved, in one go.
  await go('NPCs')
  await p.locator('.people-wall').waitFor()
  const row=await record('Ves Marrow')
  assert.deepEqual([row.fields.hero.current,row.fields.AP,row.fields.trackers.slots[0],row.history.length],['11','5',4,versions+1])
  assert.equal((await read('snapshots')).length,saved+1)
  await p.reload()
  await go('Characters')
  await p.locator('[data-hero^="open:"]').click()
  await says('Hit Points','11 / 38');await says('Bell omens','0 / 2')
  await track('short')
  await p.locator('[data-spend=d8]').first().fill('2')
  await track('roll')
  const healed=Number(await p.locator('#rest-healed').inputValue())
  assert.ok(healed>=6&&healed<=20)
  await p.locator('#rest-healed').fill('10')
  const plan=await p.locator('#rest-changes li').allTextContents()
  assert.deepEqual(plan,['Hit Points 11 → 21','Hit Dice d8 5 → 3','Pact Magic slots 1 → 2','Bell omens 0 → 2'])
  await shot(prefix+'rest')
  await track('apply')
  await says('Hit Points','21 / 38');await says('Level 1 slots','0 of 4 left')
  await track('long')
  assert.match(await p.locator('#rest-changes').innerText(),/Hit Points 21 → 38[\s\S]*Exhaustion 1 → 0/)
  await track('apply')
  await says('Hit Points','38 / 38');await says('Level 1 slots','4 of 4 left')
  await track('undo')
  await says('Hit Points','21 / 38')
  // Closed without leaving the sheet: the note on this device brings the last taps back.
  await track('hp:-5')
  await p.reload()
  await go('Characters')
  await p.locator('[data-hero^="open:"]').click()
  await says('Hit Points','16 / 38')
  assert.equal((await record('Ves Marrow')).history.length,versions+1)
}

async function lists(){
  await go('NPCs')
  const faces=()=>p.locator('#crowd .name').allTextContents()
  const filter=async(name,value)=>{
    const button=p.locator('.filters summary')
    if(await button.isVisible()&&!await p.locator('.filters details').evaluate(d=>d.open))await button.click()
    await p.locator('.filters select[name="'+name+'"]').selectOption(value)
  }
  assert.equal(await p.locator('#crowd [data-status]').count(),2)
  await filter('status','DM secret')
  assert.deepEqual(await faces(),['Captain Reed'])
  await filter('status','')
  await filter('facet:Faction','Crows')
  assert.deepEqual(await faces(),['Mother Teal'])
  await fits('The wall of people')
  await p.locator('[data-npc=view]').click()
  await p.locator('.page-end [data-action=open]').click()
  await p.locator('#set-status').selectOption('Discarded')
  await dialog().locator('#set-status').waitFor()
  await p.waitForFunction(()=>document.querySelector('#set-status')?.value==='Discarded')
  await dialog().locator('[data-action=edit]').click()
  await p.locator('#status').selectOption('Mystery')
  await p.locator('#tags').fill('Discarded, nets')
  await save()
  assert.deepEqual((await record('Mother Teal')).tags,['Mystery','nets'])
  await go('Maps')
  await p.locator('[data-action=status][data-id="Player knowledge"]').click()
  assert.deepEqual(await p.locator('#page button.row strong').allTextContents(),['Gull Rock'])
  await go('Story')
  await p.locator('[data-facet=Progress]').selectOption('Active')
  assert.deepEqual(await titles(),['The drowned bell'])
}

async function totals(){
  await go('Prep')
  assert.match(await p.locator('#print-totals').innerText(),/2 batches · 6.5 hours · 1,250 g \(1.25 kg\) filament · €18.00/)
  await p.locator('[data-facet=Priority]').selectOption('Later')
  assert.deepEqual(await titles(),['Print the pier'])
  await openEntry('Print the pier')
  await dialog().locator('[data-action=edit]').click()
  await dialog().getByLabel('Cost per kg').fill('40')
  await dialog().getByLabel('Print hours').fill('3')
  await save()
  await p.locator('#print-totals').filter({hasText:'9.5 hours'}).filter({hasText:'€32.00'}).waitFor()
  await go('Characters')
  await click('ledger')
  const cells=await p.locator('#gear-totals tbody tr').evaluateAll(rows=>rows.map(r=>[...r.children].map(c=>c.textContent)))
  assert.deepEqual(cells,[['Captain Reed','1','4 lb','5 sp 5 cp','0 cp'],['Ves Marrow','2','3 lb','25 gp','0 cp']])
  assert.deepEqual(await p.locator('#gear-totals tfoot td').allTextContents(),['3','7 lb','25 gp 5 sp 5 cp','0 cp'])
  await p.locator('#ledger-owner').selectOption('Captain Reed')
  assert.equal(await p.locator('#ledger-rows .row').count(),1)
  await shot(prefix+'ledger')
  await click('close')
}

async function handout(){
  await go('World')
  await openEntry('Gull Rock')
  await click('handout')
  const box=p.locator('#handout')
  await box.waitFor()
  assert.doesNotMatch(await box.innerText(),/trapdoor|Secrets\b/)
  assert.equal(await p.locator('#handout-text').inputValue(),'A **light** at [[Gull Rock]].')
  await box.getByLabel('Region').check()
  assert.match(await p.locator('#handout-text').inputValue(),/Coast/)
  await p.locator('#handout-text').evaluate(el=>{
    const from=el.value.indexOf('A **light');el.setSelectionRange(from,from+'A **light** at [[Gull Rock]].'.length)
  })
  await box.getByRole('button',{name:'Keep only the selected text'}).click()
  await p.locator('#handout-title').fill('A letter')
  await box.locator('[type=submit]').click()
  const previewed=await p.locator('#paper').innerText()
  assert.match(previewed,/^A letter\s+A light at Gull Rock\.$/)
  assert.equal(await p.locator('#paper button').count(),0)
  await box.locator('[data-handout=print]').click()
  await p.waitForFunction(()=>window.prints===1)
  // On paper there is nothing but the preview.
  await p.emulateMedia({media:'print'})
  assert.equal((await p.locator('body').innerText()).trim(),previewed.trim())
  await shot(prefix+'handout-print')
  await p.emulateMedia({media:'screen'})
  await shot(prefix+'handout')
  await fits('The handout')
  await box.locator('[data-handout=close]').click()
  await box.waitFor({state:'detached'})
}

async function texts(){
  await go('Sessions')
  await openEntry('Session 1')
  assert.equal(await dialog().locator('.long-field em').textContent(),'luidt')
  await dialog().locator('[data-action=edit]').click()
  const dutch=dialog().getByLabel('Dutch narration')
  assert.equal(await dutch.evaluate(el=>el.tagName),'TEXTAREA')
  await dutch.fill('De klok zwijgt.\nWacht.')
  await dialog().getByLabel('Read-aloud text').fill('You hear the sea.')
  await save()
  const row=await record('Session 1')
  assert.deepEqual([row.fields['Dutch narration'],row.fields['Read-aloud text']],['De klok zwijgt.\nWacht.','You hear the sea.'])
  // Monsters have their own editor; the workbench's fields stay reachable from the entry.
  await click('search')
  await p.locator('#query').fill('Brine hound')
  await p.locator('#references .row').filter({hasText:'Brine hound'}).first().click()
  await p.locator('.reading [data-lib=notes]').click()
  await dialog().locator('[data-action=details]').click()
  for(const name of ['Boss phases','Loot'])assert.equal(await dialog().getByLabel(name).evaluate(el=>el.tagName),'TEXTAREA')
  await dialog().getByLabel('Loot').fill('Salt pearl\nCollar')
  await shot(prefix+'long-fields')
  await save()
  assert.equal((await record('Brine hound')).fields.Loot,'Salt pearl\nCollar')
}

async function maps(){
  await go('Maps')
  await p.locator('#atlas canvas').first().waitFor()
  // The old picture is red: it must be on the canvas, under the wall and the label.
  await p.waitForFunction(()=>[...document.querySelectorAll('#atlas canvas')].some(c=>{
    const g=c.getContext('2d');if(!g||!c.width)return false
    const {data}=g.getImageData(c.width>>1,c.height>>1,1,1)
    return data[0]>150&&data[1]<90&&data[2]<90
  }),undefined,{timeout:15000})
  await shot(prefix+'map')
  const row=await record('Old harbour')
  assert.ok(row.imageId&&!row.fields.chart,'opening a map must not change it')
  // Saved by an earlier version without its picture: the entry offers to put it back.
  const count=await p.locator('#page button.row').filter({hasText:'Old harbour'}).count()
  assert.equal(count,1)
  // The title sits in a folded panel on a phone. Any edit will do to make the map worth saving.
  await p.locator('#mapTitle').evaluate(el=>{el.value='Old harbour ';el.dispatchEvent(new Event('input',{bubbles:true}))})
  await p.getByRole('button',{name:'Save map',exact:true}).first().click()
  await p.locator('#notice').filter({hasText:'Atlas saved'}).waitFor()
  assert.equal((await record('Old harbour')).fields.chart.shapes[0].id,'legacy-background')
  await p.evaluate(()=>new Promise((resolve,reject)=>{
    const open=indexedDB.open('grimoire-dm')
    open.onsuccess=()=>{
      const tx=open.result.transaction('records','readwrite'),store=tx.objectStore('records'),all=store.getAll()
      all.onsuccess=()=>{
        const r=all.result.find(x=>x.title==='Old harbour')
        r.fields.chart.shapes.shift()
        store.put(r,r.id)
      }
      tx.oncomplete=()=>{open.result.close();resolve()}
      tx.onerror=reject
    }
  }))
  await p.reload()
  await go('Maps')
  await openEntry('Old harbour')
  await dialog().locator('[data-action=underlay]').click()
  await p.waitForFunction(()=>document.querySelector('#modal[open]')&&!document.querySelector('#modal [data-action=underlay]'))
  const [first]=(await record('Old harbour')).fields.chart.shapes
  assert.deepEqual([first.id,first.dm],['legacy-background',true])
  // The picture itself can go on a handout.
  await dialog().locator('[data-action=handout]').click()
  await p.locator('#handout-picture').check()
  await p.locator('#handout [type=submit]').click()
  await p.locator('#handout [data-handout=print]').click()
  await p.waitForFunction(()=>window.prints===1&&document.querySelector('#paper img').naturalWidth===2400)
  await p.locator('#handout [data-handout=close]').click()
}

// A new visit: everything is still there without the journal file.
async function afterReload(){
  await p.reload()
  await go('Prep')
  await p.locator('#print-totals').filter({hasText:'€32.00'}).waitFor()
  await go('Characters')
  await p.locator('[data-hero^="open:"]').click()
  await says('Hit Points','16 / 38')
  await says('Bell omens','2 / 2')
  // The rebuilt sheet, the changed entries and the new note are all recognised now.
  await go('Vault')
  await click('import')
  await p.locator('#old').check()
  await dialog().locator('[type=submit]').click()
  await dialog().locator('#already').filter({hasText:'13 of 13'}).waitFor()
  await dialog().locator('[type=submit]').click()
  await dialog().locator('#error').filter({hasText:'No new entries selected'}).waitFor()
  await click('close')
}

let prefix=''
try{
  for(const [name,viewport] of [['desktop',{width:1366,height:920}],['phone',{width:390,height:844}]]){
    prefix='workbench-'+name+'-'
    const context=await browser.newContext({viewport,hasTouch:name==='phone'})
    p=await context.newPage()
    p.on('pageerror',err=>errors.push(name+': '+err.message))
    p.setDefaultTimeout(9000)
    await p.addInitScript(()=>{window.prints=0;window.print=()=>{window.prints++}})
    await p.goto('http://127.0.0.1:'+port+'/')
    await click('import')
    for(const part of [importing,rebuilding,trackers,lists,totals,handout,texts,maps,afterReload]){
      await part()
      await fits(part.name)
      console.log(name+' · '+part.name+' passed')
    }
    await context.close()
  }
  assert.deepEqual(errors,[])
}catch(error){
  console.error(errors,p&&(await p.locator('body').innerText()).slice(-1500))
  await shot('workbench-failure').catch(()=>{})
  throw error
}finally{
  await browser.close()
  server.httpServer.close()
}
