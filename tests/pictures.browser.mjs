// The DM's own pictures everywhere, at a desk and on a phone: every button of the windows, a backup, and the way back.
import {chromium} from 'playwright'
import {preview} from 'vite'
import assert from 'node:assert/strict'
import {mkdirSync,writeFileSync} from 'node:fs'
import {entry} from '../src/core/journal.ts'
import {exportPack} from '../src/packs/pack.ts'

const port=Number(process.env.GRIMOIRE_TEST_PORT)||4197
const output=process.env.GRIMOIRE_SCREENSHOTS||'screenshots'
mkdirSync(output,{recursive:true})
const server=await preview({preview:{host:'127.0.0.1',port,strictPort:true}})
const browser=await chromium.launch({executablePath:process.env.CHROMIUM||undefined})
const errors=[]
let p
async function open(phone){
  const context=await browser.newContext({viewport:phone?{width:390,height:844}:{width:1440,height:900},hasTouch:phone,reducedMotion:'reduce',acceptDownloads:true,deviceScaleFactor:Number(process.env.GRIMOIRE_SCALE)||1})
  p=await context.newPage()
  p.on('pageerror',err=>errors.push(err.message))
  p.setDefaultTimeout(8000)
  await p.goto('http://127.0.0.1:'+port+'/')
}
const isPhone=()=>p.viewportSize().width<700
const go=async tab=>{
  await p.evaluate(hash=>{location.hash=hash},'#/'+tab.toLowerCase())
  await p.locator('body[data-tab='+tab.toLowerCase()+']').waitFor()
}
const shot=async name=>{await p.evaluate(()=>document.fonts.ready);await p.waitForTimeout(200);await p.screenshot({path:output+'/pictures-'+(isPhone()?'phone-':'')+name+'.png'})}
const told=text=>p.locator('#notice').filter({hasText:text}).waitFor()
/** An earlier message would answer for the next one. */
const quiet=()=>p.evaluate(()=>{document.querySelector('#notice').textContent=''})
const box=()=>p.locator('.picture-window').last()
const gone=()=>p.waitForFunction(()=>!document.querySelector('.picture-window'))
async function fits(where){
  assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),where+' overflows sideways')
  if(!isPhone())return
  const small=await p.evaluate(()=>[...document.querySelectorAll(':is(.picture-window,.picture-book,.change-picture) :is(button,select,input:not([type=file],[type=radio]),.file-button,.pills label),.change-picture')]
    .filter(el=>el.checkVisibility()).map(el=>[(el.getAttribute('aria-label')||el.textContent).trim().slice(0,30),el.getBoundingClientRect()])
    .filter(([,r])=>r.height&&(r.height<43.5||r.width<43.5)).map(([text,r])=>text+' '+Math.round(r.width)+'×'+Math.round(r.height)))
  assert.deepEqual(small,[],where+' has targets that are too small')
}
/** Four coloured quarters: red, green, blue and yellow, so that a turn or a mirror can be told from the result. */
async function file(width=1600,height=1000){
  const data=await p.evaluate(([w,h])=>{
    const c=Object.assign(document.createElement('canvas'),{width:w,height:h}),g=c.getContext('2d')
    for(const [x,y,color] of [[0,0,'#d01010'],[1,0,'#10a010'],[0,1,'#1010d0'],[1,1,'#d0c010']]){g.fillStyle=color;g.fillRect(x*w/2,y*h/2,w/2,h/2)}
    return c.toDataURL('image/png').split(',')[1]
  },[width,height])
  return {name:'mine.png',mimeType:'image/png',buffer:Buffer.from(data,'base64')}
}
/** The colours of the corners of a picture, clockwise from the top left. */
const corners=selector=>p.locator(selector).first().evaluate(async img=>{
  await img.decode?.()
  const w=img.naturalWidth||img.width,h=img.naturalHeight||img.height
  const c=Object.assign(document.createElement('canvas'),{width:w,height:h}),g=c.getContext('2d')
  g.drawImage(img,0,0)
  const name=([r,gr,b])=>r>150?gr>120?'yellow':'red':b>150?'blue':'green'
  return [[.1,.1],[.9,.1],[.9,.9],[.1,.9]].map(([x,y])=>name(g.getImageData(x*w,y*h,1,1).data))
})
const size=selector=>p.locator(selector).first().evaluate(async i=>{await i.decode();return [i.naturalWidth,i.naturalHeight]})
const choose=async f=>{await box().locator('[name=own]').setInputFiles(f??await file());await p.locator('.frame-window canvas').waitFor()}
const keep=async()=>{await quiet();await p.locator('[data-frame=keep]').click();await gone();await told('The picture is changed')}
const shape=name=>p.locator('.frame-window .pills label').filter({hasText:name}).click()
const drawn=()=>p.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done))))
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
async function restore(source){
  await go('Vault')
  await p.locator('[data-action=import]').first().click()
  await p.locator('#source').setInputFiles(source)
  await p.locator('#modal [type=submit]').click()
  await p.locator('.review').first().waitFor()
  await p.locator('#modal [type=submit]').click()
  await p.locator('#modal').waitFor({state:'hidden'})
}
const rows=()=>[entry('Campaign','The Salt Road','',{Location:'Harbour of Vell'}),entry('Places','Harbour of Vell','A grey port.'),
  entry('Scenes','The toll bridge','Somebody has to pay.'),entry('NPCs','Oda Brand','Keeps the ferry.',{Species:'Human'}),
  entry('Quests','Find the bell'),entry('Characters','Mira Vane','',{Class:'Wizard'}),entry('Notes','Rumours','Three of them.')]

/** The painting over a chapter, and everything the frame can do. */
async function chapters(){
  await go('Rules')
  const head='.folio-head .plate img',first=await p.locator(head).getAttribute('src')
  await fits('the chapter')
  await p.locator('.change-picture').click()
  await fits('the window')
  await shot('window')
  // An unreadable file says so, and the window stays.
  await box().locator('[name=own]').setInputFiles({name:'x.png',mimeType:'image/png',buffer:Buffer.from('nothing')})
  await box().locator('.error').filter({hasText:'cannot be read'}).waitFor()
  await choose()
  await drawn()
  await fits('the frame')
  await shot('frame')
  assert.ok(await p.locator('.strip-part').isVisible())
  assert.ok(await p.locator('.frame-window [value=banner]').isChecked())
  const canvas='.frame-window canvas'
  await shape('Whole')
  await drawn()
  assert.ok(!await p.locator('.strip-part').isVisible())
  assert.deepEqual(await corners(canvas),['red','green','yellow','blue'])
  await p.locator('[data-frame=turn]').click()
  await drawn()
  assert.deepEqual(await corners(canvas),['blue','red','green','yellow'])
  await p.locator('[data-frame=mirror]').click()
  await drawn()
  assert.deepEqual(await corners(canvas),['red','blue','yellow','green'])
  await p.locator('[data-frame=mirror]').click()
  for(let i=0;i<3;i++)await p.locator('[data-frame=turn]').click()
  await drawn()
  assert.deepEqual(await corners(canvas),['red','green','yellow','blue'])
  // Zoom with the keys and the slider, then drag to the lower right quarter.
  await p.locator('.stage').focus()
  for(let i=0;i<9;i++)await p.keyboard.press('+')
  assert.ok(Number(await p.locator('[name=zoom]').inputValue())>2)
  await p.locator('[name=zoom]').fill('3')
  const r=await p.locator(canvas).boundingBox()
  for(let i=0;i<2;i++){
    await p.mouse.move(r.x+r.width*.9,r.y+r.height*.9)
    await p.mouse.down()
    await p.mouse.move(r.x+r.width*.1,r.y+r.height*.1,{steps:5})
    await p.mouse.up()
  }
  await drawn()
  assert.deepEqual(await corners(canvas),['yellow','yellow','yellow','yellow'])
  await p.locator('.stage').focus()
  for(let i=0;i<60;i++)await p.keyboard.press('ArrowLeft')
  await drawn()
  assert.deepEqual(await corners(canvas),['blue','blue','blue','blue'])
  await p.keyboard.press('-')
  for(const [name,ratio] of [['Wide',16/9],['Portrait',4/5],['Square',1],['Banner',3]]){
    await shape(name)
    await drawn()
    const [w,h]=await p.locator(canvas).evaluate(c=>[c.width,c.height])
    assert.ok(Math.abs(w/h-ratio)<.02,name+' '+w/h)
  }
  // Cancel goes back to the first window, Close leaves everything as it was.
  await p.locator('[data-frame=cancel]').click()
  await p.waitForFunction(()=>document.querySelectorAll('.picture-window').length===1)
  await box().locator('[data-pic=close]').click()
  await gone()
  assert.equal(await p.locator(head).getAttribute('src'),first)
  assert.ok(await p.evaluate(()=>document.activeElement.matches('.change-picture')))

  await p.keyboard.press('Enter')
  await choose()
  await keep()
  assert.deepEqual(await size(head),[1600,533])
  assert.ok(await p.evaluate(()=>document.activeElement.matches('.change-picture')),'the focus is lost after a save')
  assert.equal(await p.locator('.folio-head .credit').count(),0)
  await shot('chapter')
  // Frame it again, starting from the picture that is there.
  await p.locator('.change-picture').click()
  await box().locator('[data-pic=again]').click()
  await shape('Square')
  await keep()
  assert.deepEqual(await size(head),[533,533])
  // Another painting of the app, found by its name, keeps its painter.
  await p.locator('.change-picture').click()
  await box().locator('[name=group]').selectOption('creatures')
  await box().locator('[name=q]').fill('hydra')
  await box().locator('.picture-found button').first().click()
  await gone()
  await p.waitForFunction(s=>document.querySelector(s).getAttribute('src').startsWith('/art/'),head)
  assert.equal(await p.locator('.folio-head .credit').count(),1)
  await p.locator('.change-picture').click()
  await box().locator('[data-pic=undo]').click()
  await told('The first picture is back')
  assert.equal(await p.locator(head).getAttribute('src'),first)
  // Back closes the window and not the chapter.
  await go('Notes')
  await p.locator('.change-picture').click()
  await p.goBack()
  await gone()
  assert.equal(await p.locator('body').getAttribute('data-tab'),'notes')
}

/** Entries of the vault and of the rule book. */
async function entries(){
  const give=async()=>{await choose();await keep()}
  for(const [tab,title] of [['World','Harbour of Vell'],['Story','The toll bridge'],['Notes','Rumours']]){
    await go(tab)
    await p.locator('#page').getByRole('button',{name:title}).first().click()
    await p.locator('#modal [data-action=picture]').click()
    await give()
    // The entry is open again, with its picture.
    await p.locator('#modal .photo').waitFor()
    assert.ok(await p.evaluate(()=>document.activeElement.matches('#modal [data-action=picture]')),title+': the focus is lost')
    await fits(title)
    await p.keyboard.press('Escape')
  }
  await go('Campaign')
  await p.locator('.scene img[src^="blob:"],.scenes img[src^="blob:"]').first().waitFor()
  assert.ok(await p.locator('#page img[src^="blob:"]').count()>=2,'the place and the scene show their own pictures')
  await shot('campaign')

  // A class in Rules, and a creature: in its page and on the wall.
  await go('Rules')
  await p.locator('[data-lib=category][data-key=classes]').click()
  await p.locator('.filters [name=q]').fill('Wizard')
  await p.locator('.entry[data-key="classes/wizard"]').click()
  await p.locator('.reading [data-action=picture]').click()
  await give()
  await p.locator('.beside img[src^="blob:"]').waitFor({state:'attached'})
  await p.locator('.reading h2').filter({hasText:'Wizard'}).first().waitFor()
  await go('Monsters')
  await p.locator('.filters [name=q]').fill('Hydra')
  await p.locator('[data-lib=view][data-key="monsters/hydra"]').first().click()
  await p.locator('.reading [data-action=picture]').click()
  await fits('the window of a creature')
  await give()
  await p.locator('.beside img[src^="blob:"]').waitFor({state:'attached'})
  await shot('creature')
  // A form that is not saved holds the page.
  await p.locator('[data-lib=copy]').click()
  await p.locator('#feature form [name=title]').fill('Unsaved hydra')
  await p.locator('.change-picture').click()
  await told('Save or discard changes first')
  p.once('dialog',d=>d.accept())
  await p.locator('[data-lib=back]').click()
}

/** An item on its page, and a shop on its page and in the street. */
async function gear(){
  await go('Gear')
  await p.locator('.filters [name=q]').fill('Longsword')
  await p.locator('[data-lib=view][data-key="equipment/longsword"]').first().click()
  await p.locator('.reading [data-action=picture]').click()
  await choose()
  await keep()
  await p.locator('.beside img[src^="blob:"]').waitFor({state:'attached'})
  if(await p.locator('[data-lib=back]').first().isVisible())await p.locator('[data-lib=back]').first().click()
  await p.locator('[data-key=shops]').filter({visible:true}).first().click()
  await p.locator('[data-gear=new-shop]').first().click()
  await p.locator('[data-gear=save-shop]').click()
  await p.locator('.shop-head').waitFor()
  await p.locator('.shop [data-action=picture]').click()
  await choose()
  await keep()
  await p.locator('.shop .shop-scene img[src^="blob:"]').waitFor()
  await fits('a shop')
  await shot('shop')
  await p.locator('.shop [data-gear=back]').click()
  await p.locator('.street .face img[src^="blob:"]').waitFor()
}

/** What went wrong once: a slow picture, a save that fails, and a painter who was no longer named. */
async function careful(){
  await go('Notes')
  await p.evaluate(()=>{const real=createImageBitmap;window.createImageBitmap=async(...a)=>{await new Promise(done=>setTimeout(done,500));window.createImageBitmap=real;return real(...a)}})
  await p.locator('.change-picture').click()
  await box().locator('[name=own]').setInputFiles(await file())
  await box().locator('[data-pic=close]').click()
  await p.waitForTimeout(900)
  assert.equal(await p.locator('.picture-window').count(),0,'a frame opens after its window was closed')
  // A full disk. The framed picture waits for another try.
  await p.locator('.change-picture').click()
  await choose()
  await p.evaluate(()=>{const real=IDBObjectStore.prototype.put;window.mend=()=>{IDBObjectStore.prototype.put=real};IDBObjectStore.prototype.put=()=>{throw new Error('Disk full.')}})
  await p.locator('[data-frame=keep]').click()
  await box().locator('.error').filter({hasText:'not saved yet'}).waitFor()
  await p.evaluate(()=>window.mend())
  await quiet()
  await box().locator('[data-pic=retry]').click()
  await gone()
  await told('The picture is changed')
  await p.locator('.folio-head .plate.own img[src^="blob:"]').waitFor()
  // A shop with another painting of the app names its painter.
  await go('Gear')
  await p.locator('[data-key=shops]').filter({visible:true}).first().click()
  await p.locator('.shopfront').first().click()
  await p.locator('.shop [data-action=picture]').click()
  await box().locator('[name=group]').selectOption('places')
  await box().locator('.picture-found button').first().click()
  await gone()
  await p.locator('.shop .shop-scene img[src^="/art/"]').waitFor()
  assert.match(await p.locator('.shop .credit').innerText(),/\w+, /)
}

/** The page with all pictures. */
async function book(){
  await go('Vault')
  await p.locator('[data-action=vault-part][data-id=pictures]').first().click()
  await p.locator('.picture-book').waitFor()
  await fits('the page of pictures')
  await shot('book')
  for(const group of ['places','kinds','people','gear','ornament','creatures']){
    await p.locator('[data-book='+group+']').click()
    await p.locator('.tiles button').first().waitFor()
    assert.equal(await p.locator('[data-book='+group+']').getAttribute('aria-current'),'true')
  }
  const before=await p.locator('.tiles li').count()
  await p.locator('[data-book=more]').click()
  assert.ok(await p.locator('.tiles li').count()>before)
  await p.locator('#book-query').fill('griffon')
  const tile=p.locator('.tiles button').first()
  await tile.click()
  await choose()
  await keep()
  // The search and the group are still there.
  assert.equal(await p.locator('#book-query').inputValue(),'griffon')
  await p.locator('.tiles .badge').first().waitFor()
  await p.locator('#book-query').fill('')
  // The border and the initial are drawn by the style sheet.
  await p.locator('[data-book=ornament]').click()
  await p.locator('.tiles button').first().click()
  await choose()
  await keep()
  assert.match(await p.evaluate(()=>document.body.style.getPropertyValue('--ornament')),/blob:/)
  await p.locator('[data-book=yours]').click()
  const mine=await p.locator('.tiles button').allTextContents()
  for(const name of ['Harbour of Vell','The toll bridge','Rumours','Wizard','Hydra','Griffon','Longsword'])assert.ok(mine.some(t=>t.includes(name)),name+' is not among '+mine)
  await fits('your own pictures')
  await shot('yours')
  // One that is in the vault already serves a second time, without a second copy.
  await go('Sessions')
  await p.locator('.change-picture').click()
  await quiet()
  await box().locator('[name=group]').selectOption('yours')
  await box().locator('.picture-found button').first().click()
  await gone()
  await told('The picture is changed')
  assert.match(await p.locator('.folio-head .plate img').getAttribute('src'),/^blob:/)
  // Dropped on the window, and pasted into it.
  for(const type of ['drop','paste']){
    await p.locator('.change-picture').click()
    const {buffer}=await file()
    await p.evaluate(([type,bytes])=>{
      const data=new DataTransfer()
      data.items.add(new File([new Uint8Array(bytes)],'x.png',{type:'image/png'}))
      const to=type==='drop'?document.querySelector('.picture-window'):document
      to.dispatchEvent(type==='drop'?new DragEvent('drop',{dataTransfer:data,bubbles:true,cancelable:true}):new ClipboardEvent('paste',{clipboardData:data,bubbles:true,cancelable:true}))
    },[type,[...buffer]])
    await p.locator('.frame-window').waitFor()
    await p.keyboard.press('Escape')
    await p.waitForFunction(()=>document.querySelectorAll('.picture-window').length===1)
    await p.keyboard.press('Escape')
    await gone()
  }
}

/** A backup carries everything to a clean browser. */
async function carried(phone){
  await go('Vault')
  const [pack]=await Promise.all([p.waitForEvent('download'),p.locator('[data-action=export]').first().click()])
  const saved=output+'/pictures-'+port+'.grimoirepack'
  await pack.saveAs(saved)
  await p.context().close()
  await open(phone)
  await restore(saved)
  await go('Sessions')
  await p.locator('.folio-head .plate.own img[src^="blob:"]').waitFor()
  await go('Vault')
  await p.locator('[data-action=vault-part][data-id=pictures]').first().click()
  await p.locator('[data-book=yours]').click()
  const count=await p.locator('.tiles li').count()
  assert.ok(count>=8,'only '+count+' pictures came along')
  // Every one can be taken back.
  for(let left=count;left;left--){
    await p.locator('.tiles button').first().click()
    await box().locator('[data-pic=undo]').click()
    await p.waitForFunction(n=>document.querySelectorAll('.tiles li').length===n,left-1)
  }
  assert.equal((await records()).filter(r=>r.imageId).length,0)
  await go('Sessions')
  assert.match(await p.locator('.folio-head .plate img').getAttribute('src'),/^\/art\//)
}
try{
  for(const phone of [false,true]){
    await open(phone)
    const source=output+'/pictures-start-'+port+'.grimoirepack'
    writeFileSync(source,Buffer.from(await (await exportPack({records:rows().map((r,_,all)=>({...r,campaignId:all[0].id})),assets:[]})).arrayBuffer()))
    await restore(source)
    await chapters()
    await entries()
    await gear()
    await careful()
    await book()
    await carried(phone)
    await p.context().close()
  }
  assert.deepEqual(errors,[])
  console.log('Pictures: chapters, entries, the page of pictures and a backup work at both sizes')
}catch(err){
  await p?.screenshot({path:output+'/pictures-failed.png'}).catch(()=>{})
  throw err
}finally{
  await browser.close()
  await server.close()
}
