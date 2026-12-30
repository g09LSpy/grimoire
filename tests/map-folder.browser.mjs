// The linked map folder, with a stand-in for the Windows side: link, update in place, the question, waiting, and a restart.
import {chromium} from 'playwright'
import {preview} from 'vite'
import assert from 'node:assert/strict'
import {packSet} from '../src/features/maps/bundle.ts'
import {blank} from '../src/features/maps/model.ts'
import {mapFile} from './mapfile.mjs'

const mark=(id,link,y=5)=>({id,kind:'city',points:[[8,y]],size:2,label:id,...(link?{link}:{})})
const town=(marks,title='Testtown')=>({id:'t',title,chart:{...blank('City'),shapes:marks}})
const hall=(...marks)=>({id:'h',title:'Testhall',chart:{...blank('Building interior','t'),shapes:marks}})
const disk={linked:'',missing:false,files:{},reads:0}
let clock=1000
const file='invented.grimoiremaps'
const put=async(maps,name=file)=>{disk.files[name]={modified:++clock,bytes:Buffer.from(await (await packSet(maps)).arrayBuffer())}}
const native={
  list:()=>({path:disk.linked,missing:disk.missing,files:disk.linked&&!disk.missing?Object.entries(disk.files).map(([name,f])=>({name,size:f.bytes.length,modified:f.modified})):[]}),
  read(name){disk.reads++;return {path:'',missing:false,files:[],data:disk.files[name].bytes.toString('base64')}},
  pick(){disk.linked='C:\\Invented\\maps';return native.list()},
  unlink(){disk.linked='';return native.list()}
}
const port=Number(process.env.GRIMOIRE_TEST_PORT)||4762
const browser=await chromium.launch({executablePath:process.env.CHROMIUM||undefined})
const server=await preview({preview:{host:'127.0.0.1',port,strictPort:true}}),errors=[]
try{
  const p=await (await browser.newContext({reducedMotion:'reduce',viewport:{width:1500,height:950},serviceWorkers:'block',
    userAgent:'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/141.0.0.0 Safari/537.36'})).newPage()
  p.setDefaultTimeout(15000)
  p.on('pageerror',e=>errors.push(e.message))
  p.on('dialog',d=>d.accept())
  await p.exposeFunction('nativeFolder',(op,name)=>native[op](name))
  await p.addInitScript(()=>{
    window.__TAURI_INTERNALS__={async invoke(command,args){
      if(command==='vault_io')return {path:'',version:0,stamp:'',history:[]}
      if(command==='map_folder')return window.nativeFolder(args.op,args.name)
      throw Error('Unexpected native call: '+command)
    }}
  })
  const open=async()=>{
    await p.goto('http://tauri.localhost:'+port+'/')
    await p.locator('nav [data-id=Maps]').waitFor({state:'attached'})
    await p.evaluate(()=>document.querySelector('nav [data-id=Maps]').click())
    await p.locator('#mapFolder button').first().waitFor({state:'attached'})
  }
  const press=id=>p.locator(`#mapFolder [data-id=${id}]`).evaluate(b=>b.click())
  const maps=()=>p.evaluate(async()=>{
    const db=await new Promise(done=>{const r=indexedDB.open('grimoire-dm');r.onsuccess=()=>done(r.result)})
    const rows=await new Promise(done=>{const r=db.transaction('records').objectStore('records').getAll();r.onsuccess=()=>done(r.result)})
    db.close()
    return rows.filter(r=>r.kind==='Atlas')
  })
  const until=async(what,test)=>{for(let i=0;i<100;i++){const rows=await maps();if(test(rows))return rows;await p.waitForTimeout(100)}throw Error('Never happened: '+what)}
  const by=(rows,id)=>rows.find(r=>r.mapSource?.id===id)
  const marks=r=>r?.fields.chart.shapes.map(s=>s.id).join()
  const opened=name=>p.waitForFunction(name=>document.querySelector('#mapTitle')?.value===name&&document.querySelector('.atlas-stage canvas[data-ready=true]'),name)
  const retitle=(title)=>p.locator('#mapTitle').evaluate((i,title)=>{i.value=title;i.dispatchEvent(new Event('input',{bubbles:true}))},title)
  const save=()=>p.locator('[data-map=save]').first().evaluate(b=>b.click())
  const idle=()=>p.waitForFunction(()=>/Last checked/.test(document.querySelector('#mapFolder')?.textContent))

  // Link and first sync.
  await put([town([mark('a','h')]),hall(mark('x'))])
  await open();await press('link')
  let rows=await until('first sync',r=>r.length===2)
  const ids=[by(rows,'t').id,by(rows,'h').id]
  assert.equal(by(rows,'t').fields.chart.shapes[0].link,ids[1])
  await opened('Testtown');await idle()
  assert.match(await p.locator('#mapFolder').textContent(),/C:\\Invented\\maps/)

  // The same entries change, on the map that is open.
  await put([town([mark('a','h'),mark('b')]),hall(mark('x'))])
  await press('check')
  rows=await until('update',r=>marks(by(r,'t'))==='a,b')
  assert.deepEqual([by(rows,'t').id,by(rows,'t').fields.chart.shapes[0].link,rows.length,by(rows,'t').history],[...ids,2,undefined])
  await p.getByText('Updated from the map folder: Testtown').waitFor();await idle()

  // Unsaved work first. After saving, the question. Closing it changes nothing.
  await retitle('My town')
  await put([town([mark('c','h')]),hall(mark('x'))])
  await p.waitForTimeout(5200)
  await p.evaluate(()=>window.dispatchEvent(new Event('focus')))
  await p.waitForTimeout(1200)
  assert.equal(marks(by(await maps(),'t')),'a,b')
  assert.equal(await p.locator('#mapTitle').inputValue(),'My town')
  await save()
  const question=p.locator('#modal[open]').filter({hasText:'Changed here and in the map folder'})
  await question.waitFor()
  await p.keyboard.press('Escape');await question.waitFor({state:'hidden'})
  await p.waitForFunction(()=>/Press Check now to choose/.test(document.querySelector('#mapFolder')?.textContent))
  // It does not come back each time the window does.
  await p.waitForTimeout(5200);const seen=disk.reads
  await p.evaluate(()=>window.dispatchEvent(new Event('focus')))
  await p.waitForTimeout(800)
  assert.equal(disk.reads,seen);assert.equal(await question.count(),0)
  assert.deepEqual([by(await maps(),'t').title,marks(by(await maps(),'t'))],['My town','a,b'])

  const answer=async value=>{
    await question.waitFor()
    await question.locator('[data-answer]').first().selectOption(value)
    await question.getByRole('button',{name:'Continue'}).click()
    await question.waitFor({state:'hidden'});await idle()
  }
  await press('check');await answer('mine')
  assert.equal(marks(by(await maps(),'t')),'a,b')
  await press('check');await p.getByText('The map folder has nothing new.').waitFor()

  await put([town([mark('d','h')]),hall(mark('x'))])
  await press('check');await answer('both')
  rows=await until('both',r=>r.length===3)
  assert.deepEqual([by(rows,'t').id,marks(by(rows,'t')),marks(rows.find(r=>r.title==='My town (mine)'))],[ids[0],'d','a,b'])

  await opened('Testtown');await retitle('Mine again');await save()
  await until('saved',r=>by(r,'t').title==='Mine again')
  await put([town([mark('e','h')]),hall(mark('x'))])
  await press('check');await answer('new')
  rows=await until('new',r=>marks(by(r,'t'))==='e')
  assert.equal(by(rows,'t').history[0].title,'Mine again')

  // Not while the players look.
  await opened('Testtown')
  await p.locator('[data-map=present]').first().evaluate(b=>b.click())
  await p.locator('.atlas-presentation[open]').waitFor()
  await put([town([mark('f','h')]),hall(mark('x'))])
  await p.waitForTimeout(5200)
  await p.evaluate(()=>window.dispatchEvent(new Event('focus')))
  await p.waitForTimeout(1200)
  assert.equal(marks(by(await maps(),'t')),'e')
  await p.locator('.atlas-presentation button').first().click()
  await until('after the player view',r=>marks(by(r,'t'))==='f')

  // A restart reads nothing when nothing changed, and a change is there without a click.
  await idle();const reads=disk.reads
  await open();await idle()
  assert.equal(disk.reads,reads)
  await put([town([mark('g','h')]),hall(mark('x'))]);await open()
  await until('after a restart',r=>marks(by(r,'t'))==='g')
  await idle()

  // A damaged file, a file that went, a folder that went.
  const before=JSON.stringify(await maps())
  disk.files[file]={modified:++clock,bytes:disk.files[file].bytes.subarray(0,300)}
  await press('check');await p.getByText('cannot be read').waitFor()
  delete disk.files[file]
  await press('check');await idle()
  disk.missing=true
  await press('check');await p.locator('#mapFolder').getByText('cannot be found').waitFor({state:'attached'})
  assert.equal(JSON.stringify(await maps()),before)

  // A save that fails is not remembered as done.
  disk.missing=false;await put([town([mark('k','h')]),hall(mark('x'))])
  await p.evaluate(()=>{const put=IDBObjectStore.prototype.put;window.mend=()=>{IDBObjectStore.prototype.put=put};IDBObjectStore.prototype.put=()=>{throw Error('Disk full')}})
  await press('check');await p.waitForFunction(()=>/did not work/.test(document.querySelector('#mapFolder').textContent))
  assert.equal(JSON.stringify(await maps()),before)
  await p.evaluate(()=>window.mend());await press('check')
  await until('tried again',r=>marks(by(r,'t'))==='k');await idle()

  // A deleted map does not come back, and stopping keeps the rest.
  await p.locator(`[data-remove-map="${ids[1]}"]`).evaluate(b=>b.click())
  await until('deleted',r=>!by(r,'h'))
  await put([town([mark('m','h')]),hall(mark('n'))]);await press('check')
  rows=await until('update without it',r=>marks(by(r,'t'))==='m')
  assert.equal(by(rows,'h'),undefined);await idle()

  // A click on a place opens a map that has a file of its own, also when that file comes later.
  disk.files['province.grimoiremaps']={modified:++clock,bytes:mapFile([{id:'p',title:'Testland',chart:{...blank('Country'),shapes:[{...mark('gate','far'),points:[[20,12]],size:6}]}}])}
  await press('check')
  rows=await until('province',r=>by(r,'p'));await idle()
  await p.locator(`[data-chart="${by(rows,'p').id}"]`).first().evaluate(b=>b.click());await opened('Testland')
  await p.selectOption('#tool','select')
  const gate=async()=>p.mouse.click(...await p.locator('.atlas-stage .atlas-overlay').evaluate(s=>{const v=s.viewBox.baseVal,b=s.getBoundingClientRect();return [b.x+(20-v.x)/v.width*b.width,b.y+(12-v.y)/v.height*b.height]}))
  await gate();await p.waitForTimeout(400)
  assert.equal(await p.locator('#mapTitle').inputValue(),'Testland')
  assert.equal(await p.locator('#target option:checked').textContent(),'A map that is not here yet')
  await put([{id:'far',title:'Fartown',chart:{...blank('City'),shapes:[mark('well')]}}],'far.grimoiremaps')
  await press('check');rows=await until('its city',r=>by(r,'far')&&by(r,'p').fields.chart.shapes[0].link===by(r,'far').id);await idle()
  await opened('Testland');await p.selectOption('#tool','select');await gate();await opened('Fartown')
  assert.equal(by(rows,'far').fields.chart.parent,undefined)

  await press('stop');await p.locator('#mapFolder [data-id=link]').waitFor({state:'attached'})
  assert.deepEqual([disk.linked,(await maps()).length],['',rows.length])
  assert.deepEqual(errors,[])
  // No bridge, no button.
  const plain=await browser.newPage()
  await plain.goto('http://127.0.0.1:'+port+'/')
  await plain.locator('nav [data-id=Maps]').waitFor({state:'attached'})
  await plain.evaluate(()=>document.querySelector('nav [data-id=Maps]').click())
  await plain.locator('#mapFolder').waitFor({state:'attached'})
  assert.equal(await plain.locator('#mapFolder button').count(),0)
}finally{await browser.close();await server.close()}
