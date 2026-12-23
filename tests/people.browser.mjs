// The NPCs chapter in a real browser, at a desk and on a phone: every button, with real typing and clicks.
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
  p.on('pageerror',err=>errors.push(err.message))
  p.setDefaultTimeout(8000)
  await p.goto(url)
}
const isPhone=()=>p.viewportSize().width<700
const go=async tab=>{
  await p.evaluate(hash=>{location.hash=hash},'#/'+tab.toLowerCase())
  await p.locator('body[data-tab='+tab.toLowerCase()+']').waitFor()
}
const at=(op,key)=>p.locator('[data-npc="'+op+'"]'+(key===undefined?'':'[data-key="'+key+'"]')).filter({visible:true}).first()
const npc=(op,key)=>at(op,key).click()
const field=key=>p.locator('[data-person="'+key+'"]')
const said=text=>p.locator('#notice').filter({hasText:text}).waitFor()
const view=name=>p.locator('.people[data-view='+name+']').waitFor()
const values=()=>p.evaluate(()=>Object.fromEntries([...document.querySelectorAll('[data-person]')].map(x=>[x.dataset.person,x.value])))
const ties=()=>p.locator('#bonds textarea').evaluateAll(all=>all.map(x=>x.value))
const face=()=>p.locator('#sitter img').getAttribute('src',{timeout:300}).catch(()=>'')
const shot=async name=>{await p.evaluate(()=>document.fonts.ready);await p.waitForTimeout(200);await p.screenshot({path:output+'/people-'+(isPhone()?'phone-':'')+name+'.png'})}
async function touchable(where){
  assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),where+' overflows sideways')
  if(!isPhone())return
  const small=await p.evaluate(()=>[...document.querySelectorAll('.people :is(button:not([data-link]),select,summary,textarea,input),#faces :is(button,select,.file-button)')]
    .filter(el=>el.checkVisibility()).map(el=>[(el.getAttribute('aria-label')||el.textContent).trim().slice(0,30),el.getBoundingClientRect()])
    .filter(([,r])=>r.height&&(r.height<43.5||r.width<43.5)).map(([text,r])=>text+' '+Math.round(r.width)+'×'+Math.round(r.height)))
  assert.deepEqual(small,[],where+' has targets that are too small')
}
// Taking in 10,000 entries keeps the page busy, and on a slow machine a click only returns when that is over.
async function restore(rows){
  const file=output+'/people-'+port+'.grimoirepack'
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
const base=()=>[entry('Campaign','The Salt Road','',{Location:'Harbour of Vell'}),
  entry('NPCs','Oda Brand','Keeps the ferry and every secret on it.',{Species:'Human',dossier:{Secrets:'She sold the bell of Zwarrow.'}}),
  entry('NPCs','Reed','',{Species:'Elf',dossier:{Status:'Missing'}}),
  entry('Characters','Mira Vane'),entry('Places','The salt chapel'),entry('Factions','The Tide Court'),
  entry('Sessions','Session 7: The toll','',{dossier:{Stage:'Planning'}})]
const own=async()=>{
  // A real picture, drawn here, so that no file of anybody is needed.
  const data=await p.evaluate(()=>{const c=document.createElement('canvas');c.width=c.height=80;const g=c.getContext('2d');g.fillStyle='#a33';g.fillRect(0,0,80,80);return c.toDataURL('image/png').split(',')[1]})
  return {name:'face.png',mimeType:'image/png',buffer:Buffer.from(data,'base64')}
}
const keys=['name','species','who','age','calling','look','habit','voice','words','motive','secret','stats']

async function meeting(){
  await go('NPCs')
  await npc('tab','meet')
  await view('meet')
  await touchable('Meeting somebody')
  const first=await values()
  for(const k of keys)assert.ok(first[k],k+' is empty')
  // Everything rolls again, except what is locked.
  for(const k of ['name','voice','secret'])await npc('lock',k)
  const tie=(await ties())[0]
  await p.locator('#bonds [data-npc=lock]').first().click()
  await npc('roll-all')
  let now=await values()
  for(const k of ['name','voice','secret'])assert.equal(now[k],first[k],k)
  assert.equal((await ties())[0],tie)
  assert.ok(['look','habit','words','motive'].every(k=>now[k]!==first[k]))
  for(const k of ['name','voice','secret'])await npc('lock',k)
  // Every field rolls by itself, and may be locked by itself.
  for(const k of keys){
    const before=await values()
    await npc('reroll',k)
    now=await values()
    assert.notEqual(now[k],before[k],k)
    for(const other of ['look','habit','voice','words','motive','secret'])if(other!==k)assert.equal(now[other],before[other])
    await npc('lock',k)
    assert.equal(await at('lock',k).getAttribute('aria-pressed'),'true')
    assert.ok(await at('reroll',k).isDisabled(),k+' is locked and still rolls')
  }
  await npc('lock','face')
  const all=await values(),pictured=await face()
  await npc('roll-all')
  assert.deepEqual(Object.fromEntries(keys.map(k=>[k,all[k]])),Object.fromEntries(Object.entries(await values()).filter(([k])=>keys.includes(k))))
  assert.equal(await face(),pictured)
  for(const k of [...keys,'face'])await npc('lock',k)
  // Back and forward again.
  const last=await values()
  await npc('roll-all')
  const later=await values()
  await npc('undo')
  assert.deepEqual(await values(),last)
  await npc('redo')
  assert.deepEqual(await values(),later)
  // Typing keeps the cursor, locks the field, and is one step back.
  await field('look').click()
  await p.keyboard.press('Control+End')
  await p.keyboard.type(' And a red scarf')
  assert.equal((await values()).look,later.look+' And a red scarf')
  // A press on the lock right after it means: keep this.
  await npc('lock','look')
  assert.equal(await at('lock','look').getAttribute('aria-pressed'),'true')
  // The very next click lands, although the field still has the cursor.
  await npc('reroll','motive')
  assert.notEqual((await values()).motive,later.motive)
  await npc('undo');await npc('undo')
  assert.equal((await values()).look,later.look)
  // Relationships
  const n=(await ties()).length
  await npc('add-bond')
  assert.equal((await ties()).length,n+1)
  const before=await ties()
  await p.locator('#bonds [data-npc=reroll-bond]').last().click()
  assert.notEqual((await ties()).at(-1),before.at(-1))
  await p.locator('#bonds [data-npc=drop-bond]').last().click()
  assert.equal((await ties()).length,n)
  // A choice locks itself and brings the name and the portrait along.
  await field('species').selectOption('Dwarf')
  await field('who').selectOption('he/him')
  assert.match(await face(),/dwarf|portrait/)
  await npc('reroll','face')
  await field('species').selectOption('…')
  await p.keyboard.type('Talking fox')
  await field('calling').click()
  assert.equal((await values()).species,'Talking fox')
  await p.locator('#sitter').getByText('No portrait of a talking fox').waitFor()
  assert.equal(await p.locator('select[data-person=species]').count(),1)
  await p.waitForTimeout(1600)
  await npc('lock','species')
  await p.locator('[name=where]').selectOption('water')
  await npc('roll-all')
  if(!isPhone()){
    const was=await values()
    await p.keyboard.press('r')
    assert.notEqual((await values()).look,was.look)
  }
}
async function portraits(){
  await npc('faces')
  await p.locator('#faces').waitFor()
  await touchable('Choosing a portrait')
  await shot('faces')
  await p.locator('#faces [name=kind]').selectOption('elf')
  const chosen=p.locator('#faces [data-face]').nth(2),src=await chosen.locator('img').getAttribute('src')
  await chosen.click()
  await p.locator('#faces').waitFor({state:'detached'})
  assert.equal(await face(),src)
  assert.equal(await at('lock','face').getAttribute('aria-pressed'),'true')
  await npc('faces')
  await p.locator('#faces [value=none]').click()
  assert.equal(await face(),'')
  await npc('faces')
  await p.locator('#faces [value=close]').click()
  await npc('undo')
  assert.equal(await face(),src)
}
async function saving(){
  const draft=await values()
  // What is on the table outlives a visit elsewhere and a reload.
  await go('Notes');await go('NPCs')
  await view('meet')
  assert.deepEqual(await values(),draft)
  await p.reload()
  await go('NPCs')
  await view('meet')
  assert.deepEqual(await values(),draft)
  await field('name').fill('Hild Saltmarsh')
  await field('words').fill('Mind the step.')
  await p.locator('#bonds textarea').first().fill('Owes Oda Brand a boat.')
  await shot('meet')
  await npc('save')
  await view('person')
  await p.locator('.person-page h2').filter({hasText:'Hild Saltmarsh'}).waitFor()
  const row=await stored('Hild Saltmarsh')
  assert.equal(row.fields.dossier['First words'],'Mind the step.')
  assert.match(row.fields.Relationships,/^Owes \[\[Oda Brand\]\] a boat\./)
  assert.ok(row.fields.relations.length)
  assert.ok(row.fields.face.plate)
  await touchable('The page of a person')
  await shot('person')
  // Another one straight away.
  await npc('tab','meet')
  await field('name').fill('Tamsin Reach')
  await npc('save-next')
  await said('Tamsin Reach is saved')
  assert.notEqual(await field('name').inputValue(),'Tamsin Reach')
  assert.ok(await stored('Tamsin Reach'))
  // Without a name nothing is saved, and the page says why.
  await field('name').fill('')
  await npc('save')
  await p.locator('.keep-bar .error').filter({hasText:'Give them a name first'}).waitFor()
  // Their own picture.
  await field('name').fill('Pell Quarry')
  await npc('faces')
  await p.locator('#faces [name=own]').setInputFiles(await own())
  await p.locator('[data-frame=keep]').click()
  await p.locator('#faces').waitFor({state:'detached'})
  assert.match(await face(),/^(blob|data):/)
  await npc('save')
  await p.locator('.person-page h2').filter({hasText:'Pell Quarry'}).waitFor()
  assert.ok((await stored('Pell Quarry')).imageId)
}
/** What went wrong once: text that was typed at a bad moment, in the wrong place or by somebody else. */
async function careful(){
  // While it is saved nothing can be typed, so nothing lands with the next person.
  await npc('tab','meet')
  await field('name').fill('Quick Typist')
  const words=await field('words').inputValue()
  await at('save-next').click({noWaitAfter:true})
  await field('words').click({force:true,timeout:1500}).catch(()=>{})
  await p.keyboard.type('LATE')
  await said('Quick Typist is saved')
  const kept=(await stored('Quick Typist')).fields.dossier['First words'],next=await values()
  assert.ok(kept===words)
  assert.ok(!next.words.includes(words))
  // The person on the table waits while an entry is filled in, also through a reload, and so do half filled entries.
  await field('name').fill('Precious')
  await npc('tab','people')
  await npc('view',(await stored('Reed')).id)
  await npc('fill')
  await field('habit').fill('Counts gulls.')
  await p.reload()
  await go('NPCs')
  await p.locator('.filling').filter({hasText:'Reed'}).waitFor()
  await npc('tab','people')
  await npc('view',(await stored('Oda Brand')).id)
  await npc('fill')
  await npc('tab','people')
  await npc('view',(await stored('Reed')).id)
  // Meanwhile the entry itself gets a secret. That one stays.
  await p.locator('.page-top [data-action=edit]').click()
  await p.locator('[data-dossier=Secrets]').fill('Never left the harbour.')
  await p.locator('#modal [type=submit]').click()
  await p.locator('.sealed').filter({hasText:'Never left the harbour'}).waitFor()
  // A small change just before does not stand in the way of the save.
  await p.locator('[data-standing=Disposition]').selectOption('Ally')
  await npc('fill')
  assert.deepEqual([await field('habit').inputValue(),await field('secret').inputValue()],['Counts gulls.','Never left the harbour.'])
  // Back to an older step, and typing there: what the entry says by now is not lost, and neither is what is typed.
  await npc('reroll','stats')
  await npc('tab','people')
  await npc('view',(await stored('Reed')).id)
  await p.locator('.page-top [data-action=edit]').click()
  await p.locator('[data-dossier=Secrets]').fill('Never left the harbour. Ever.')
  await p.locator('#modal [type=submit]').click()
  await p.locator('.sealed').filter({hasText:'Ever.'}).waitFor()
  await npc('fill')
  await npc('undo')
  assert.equal(await field('secret').inputValue(),'Never left the harbour. Ever.')
  await field('secret').click()
  await p.keyboard.press('Control+End')
  await p.keyboard.type(' Or so they say.')
  await npc('save')
  await view('person')
  const reed=(await stored('Reed')).fields.dossier
  assert.deepEqual([reed.Secrets,reed.Disposition,reed.Status],['Never left the harbour. Ever. Or so they say.','Ally','Missing'])
  // The stat block is a button the first time too.
  await p.locator('#person-stats button').waitFor()
  // On paper there is no secret and no private note.
  await p.emulateMedia({media:'print'})
  assert.doesNotMatch(await p.locator('body').innerText(),/Never left the harbour/)
  await p.emulateMedia({media:'screen'})
  // A portrait of the app, and straight after it their own.
  await npc('faces')
  await p.locator('#faces [data-face][aria-pressed=false]').first().click()
  await said('is changed')
  await npc('faces')
  await p.locator('#faces [name=own]').setInputFiles(await own())
  await p.locator('[data-frame=keep]').click()
  await p.waitForFunction(()=>/^(blob|data):/.test(document.querySelector('.sitter img')?.src))
  const row=await stored('Reed')
  assert.ok(row.imageId&&!row.fields.face)
  await npc('tab','meet')
  assert.equal(await field('name').inputValue(),'Precious')
  // The entry of Oda is still half filled in. Leave it as it was.
  await npc('tab','people')
  await npc('view',(await stored('Oda Brand')).id)
  await npc('fill')
  await npc('leave')
  await view('person')
  // With the keyboard: the focus does not fall off the page.
  await at('tab','meet').focus()
  await p.keyboard.press('Enter')
  await view('meet')
  assert.equal(await p.evaluate(()=>document.activeElement.dataset.key),'meet')
}
async function person(){
  await npc('tab','people')
  await npc('view',(await stored('Hild Saltmarsh')).id)
  await npc('pin')
  await p.locator('[data-npc=pin]').filter({hasText:'Pinned'}).waitFor()
  await npc('star')
  await p.waitForFunction(()=>document.querySelector('.page-top .star').getAttribute('aria-pressed')==='true')
  await p.locator('[data-standing=Status]').selectOption('Missing')
  await p.locator('[data-standing=Disposition]').selectOption('Ally')
  await p.locator('[data-standing=Importance]').selectOption({index:2})
  await p.locator('[name=note]').click()
  await p.keyboard.type('Promised a boat')
  await p.locator('[data-form=note] button').click()
  await p.locator('.notes li').filter({hasText:'Promised a boat'}).waitFor()
  let row=await stored('Hild Saltmarsh')
  assert.deepEqual([row.fields.starred,row.fields.dossier.Status,row.fields.dossier.Disposition,row.notes[0].text],[true,'Missing','Ally','Promised a boat'])
  await npc('tonight')
  await said('is in Session 7')
  assert.ok(await at('tonight').isDisabled())
  assert.ok((await stored('Session 7: The toll')).fields.relations.some(l=>l.id===row.id))
  await npc('faces')
  await p.locator('#faces [data-face][aria-pressed=false]').first().click()
  await said('is changed')
  assert.notEqual((await stored('Hild Saltmarsh')).fields.face.plate,row.fields.face.plate)
  // A name in a sentence leads to that person.
  await p.locator('.tie-lines [data-link]').first().click()
  await p.locator('#modal').getByText('Oda Brand').first().waitFor()
  await p.locator('#modal [data-action=close]').first().click()
  await p.locator('.page-end [data-action=handout]').click()
  await p.locator('#handout').waitFor()
  assert.doesNotMatch(await p.locator('#handout').innerText(),new RegExp(row.fields.dossier.Secrets.slice(0,12).replace(/\W/g,'.')))
  await p.locator('#handout [data-handout=close]').click()
  await p.locator('.page-end [data-action=open]').click()
  await p.locator('#modal-title').filter({hasText:'Hild'}).waitFor()
  await p.locator('#modal [data-action=close]').first().click()
  await p.locator('.page-top [data-action=edit]').click()
  await p.locator('#title').fill('Hild of the Marsh')
  await p.locator('#modal [type=submit]').click()
  await p.locator('.person-page h2').filter({hasText:'Hild of the Marsh'}).waitFor()
  await npc('copy')
  await p.locator('.person-page h2').filter({hasText:'Hild of the Marsh (copy)'}).waitFor()
  await npc('back')
}
async function gaps(){
  await npc('tab','people')
  const old=await stored('Oda Brand')
  await npc('view',old.id)
  await npc('fill')
  await view('meet')
  assert.ok(await at('lock','secret').getAttribute('aria-pressed')==='true')
  assert.equal(await field('secret').inputValue(),'She sold the bell of Zwarrow.')
  await touchable('Filling the gaps')
  await shot('gaps')
  await npc('leave')
  await view('person')
  assert.deepEqual((await stored('Oda Brand')).fields,old.fields)
  await npc('fill')
  await npc('roll-all')
  await npc('save')
  await view('person')
  const now=await stored('Oda Brand')
  assert.deepEqual([now.body,now.fields.Species,now.fields.dossier.Secrets,now.fields.dossier.Status],[old.body,'Human','She sold the bell of Zwarrow.',undefined])
  assert.ok(now.fields.dossier.Dialogue)
}
async function wall(){
  await npc('tab','people')
  await p.locator('.people-wall').waitFor()
  await touchable('Everybody')
  await shot('wall')
  const names=()=>p.locator('#crowd .name').allTextContents(),search=p.locator('[name=q]')
  await search.click()
  await p.keyboard.type('sold the bell of zwarrow')
  assert.deepEqual(await names(),['Oda Brand'])
  await npc('clear')
  if(isPhone())await p.locator('.filters summary').click()
  await p.locator('.choices [name=life]').selectOption('Missing')
  assert.ok((await names()).includes('Reed')&&!(await names()).includes('Oda Brand'))
  await search.fill('zzqx')
  await p.locator('.blank').waitFor()
  await p.locator('.blank [data-npc=clear]').click()
  if(isPhone())await p.locator('.filters summary').click()
  await p.locator('.choices [name=sort]').selectOption('name')
  assert.deepEqual(await names(),[...await names()].sort((a,b)=>a.localeCompare(b)))
  // The first one may be a favourite already. Either way the star turns over.
  const star=await p.locator('.beast-star').first().getAttribute('aria-pressed')
  await p.locator('.beast-star').first().click()
  await p.waitForFunction(was=>document.querySelector('.beast-star').getAttribute('aria-pressed')!==was,star)
  if(!isPhone()){
    await p.locator('#crowd .beast-open').first().focus()
    await p.keyboard.press('ArrowRight')
    await p.keyboard.press('Enter')
    await view('person')
    await p.keyboard.press('Escape')
    await p.locator('.people-wall').waitFor()
    await p.keyboard.press('/')
    assert.equal(await p.evaluate(()=>document.activeElement.name),'q')
  }
  // The arrows of the browser follow along.
  await p.locator('#crowd .beast-open').first().click()
  await view('person')
  await p.goBack()
  await p.locator('.people-wall').waitFor()
  await p.goForward()
  await view('person')
  await npc('tab','tables')
  await p.locator('#chapter').waitFor()
  await touchable('Tables')
  await p.locator('.makers [data-action=new]').click()
  await p.locator('#title').fill('Written by hand')
  await p.locator('#modal [type=submit]').click()
  await p.locator('#modal').waitFor({state:'hidden'})
  assert.ok(await stored('Written by hand'))
}
async function elsewhere(){
  await go('Campaign')
  await p.locator('[data-action=reference][data-id="NPCs|meet"]').filter({visible:true}).first().click()
  await view('meet')
}
async function firstVisit(){
  await restore([entry('Campaign','The Salt Road')])
  await go('NPCs')
  await view('meet')
  await npc('tab','people')
  await p.getByText('You have not met anybody yet').waitFor()
  await p.locator('.blank,.empty').locator('[data-npc=meet]').or(at('meet')).first().click()
  await view('meet')
}
async function speed(){
  const words=['harbour','bell','salt','lantern','orchard','ferry']
  await restore([...base(),...Array.from({length:many},(_,i)=>entry(['NPCs','Notes'][i%2],words[i%6]+' '+i,'Invented text about the '+words[(i+1)%6]+'. '.repeat(20),i%2?{}:{Species:['Elf','Dwarf','Human'][i%3]}))])
  const time=async work=>{const from=Date.now();await work();return Date.now()-from}
  const began=await time(async()=>{await p.reload();await p.locator('body[data-tab]').waitFor()})
  const drawn=await time(async()=>{await go('NPCs');await p.locator('.people :is(.people-wall,.meet)').waitFor()})
  await npc('tab','people')
  // The page that just opened is laid out first, so that this times the search. One hiccup of a shared machine is no slow
  // search: the middle of five counts for each word.
  const searched=await p.evaluate(async()=>{
    const q=document.querySelector('[name=q]'),out=[]
    void document.body.offsetHeight
    await new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done)))
    for(const w of ['harb','lantern 4','salt']){
      const runs=[]
      for(let i=0;i<5;i++){
        q.value=w
        const t=performance.now()
        q.dispatchEvent(new Event('input',{bubbles:true}));void document.body.offsetHeight
        runs.push(performance.now()-t)
      }
      out.push(runs.sort((a,b)=>a-b)[2])
    }
    return out
  })
  await npc('tab','meet')
  const rolled=await p.evaluate(()=>{const t=performance.now();document.querySelector('[data-npc=roll-all]').click();return performance.now()-t})
  const kept=await time(async()=>{await npc('save');await view('person')})
  console.log(many+' entries: start '+began+' ms, tab '+drawn+' ms, search '+searched.map(Math.round)+' ms, roll '+Math.round(rolled)+' ms, save '+kept+' ms')
  assert.ok(Math.max(...searched)<100&&rolled<250)
}
try{
  // GRIMOIRE_STEPS=wall,person runs only those, while one is being worked on.
  const only=process.env.GRIMOIRE_STEPS?.split(',')
  for(const phone of [false,true]){
    await open(phone)
    await restore(base())
    if(only){await go('NPCs');await npc('tab','meet')}
    for(const step of [meeting,portraits,saving,careful,person,gaps,wall,elsewhere].filter(s=>!only||only.includes(s.name))){
      await step().catch(async err=>{await shot('failed');throw Error((phone?'phone':'desktop')+' · '+step.name+': '+err.message,{cause:err})})
      console.log((phone?'phone':'desktop')+' · '+step.name+' passed')
    }
    await context.close()
  }
  await open(true);await firstVisit();await context.close()
  await open(false);await speed();await context.close()
  assert.deepEqual(errors,[])
}finally{
  await browser.close()
  await new Promise(done=>server.httpServer.close(done))
}
