// The linked lore folder, with a stand-in for the Windows side: the first question, updates, both sides changed, deleting.
import {chromium} from 'playwright'
import {preview} from 'vite'
import assert from 'node:assert/strict'

const disk={linked:'',files:{},reads:0}
let clock=1000
const put=(name,text)=>{disk.files[name]={modified:++clock,bytes:Buffer.from(text)}}
const native={
  list:()=>({path:disk.linked,missing:false,files:disk.linked?Object.entries(disk.files).map(([name,f])=>({name,size:f.bytes.length,modified:f.modified})):[]}),
  read(name){disk.reads++;return {path:'',missing:false,files:[],data:disk.files[name].bytes.toString('base64')}},
  pick(){disk.linked='C:\\Invented\\lore';return native.list()},
  unlink(){disk.linked='';return native.list()}
}
const port=Number(process.env.GRIMOIRE_TEST_PORT)||4763
const browser=await chromium.launch({executablePath:process.env.CHROMIUM||undefined})
const server=await preview({preview:{host:'127.0.0.1',port,strictPort:true}}),errors=[]
try{
  const p=await (await browser.newContext({reducedMotion:'reduce',viewport:{width:1500,height:950},serviceWorkers:'block',
    userAgent:'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/141.0.0.0 Safari/537.36'})).newPage()
  p.setDefaultTimeout(15000)
  p.on('pageerror',e=>errors.push(e.message))
  await p.exposeFunction('nativeFolder',(op,name)=>native[op](name))
  await p.addInitScript(()=>{
    window.__TAURI_INTERNALS__={async invoke(command,args){
      if(command==='vault_io')return {path:'',version:0,stamp:'',history:[]}
      if(command==='lore_folder')return window.nativeFolder(args.op,args.name)
      throw Error('Unexpected native call: '+command)
    }}
  })
  const go=tab=>p.evaluate(tab=>document.querySelector(`nav [data-id=${tab}]`).click(),tab)
  const open=async()=>{
    await p.goto('http://tauri.localhost:'+port+'/')
    await p.locator('nav [data-id=Vault]').waitFor({state:'attached'})
    await go('Vault');await p.locator('#loreFolder button').first().waitFor()
  }
  const press=id=>p.locator(`#loreFolder [data-id=${id}]`).click()
  const records=()=>p.evaluate(async()=>{
    const db=await new Promise(done=>{const r=indexedDB.open('grimoire-dm');r.onsuccess=()=>done(r.result)})
    const rows=await new Promise(done=>{const r=db.transaction('records').objectStore('records').getAll();r.onsuccess=()=>done(r.result)})
    db.close();return rows.filter(r=>r.kind!=='Campaign')
  })
  const until=async(what,test)=>{for(let i=0;i<100;i++){const rows=await records();if(test(rows))return rows;await p.waitForTimeout(100)}throw Error('Never happened: '+what)}
  const idle=()=>p.waitForFunction(()=>/Last checked/.test(document.querySelector('#loreFolder')?.textContent))
  const box=p.locator('#modal[open]')

  // Without a campaign there is nothing to add to.
  await open();await press('link');await p.getByText('Make a campaign first').waitFor()
  assert.equal(disk.linked,'')
  await p.locator('[data-action=import]').first().click()
  await box.locator('#name').fill('Invented campaign')
  await box.locator('#paste').fill('# NPC: The ferryman\nHe rows.\n\n# Quest: Low water\nMy own version.')
  await box.getByRole('button',{name:'Review entries'}).click()
  await box.getByRole('button',{name:'Add selected entries'}).click();await box.waitFor({state:'hidden'})
  const first=await until('import',r=>r.length===2),man=first.find(r=>r.kind==='NPCs').id

  put('npcs/ferryman.md','# NPC: The ferryman\nHe rows.\n')
  put('quests/water.md','# Quest: Low water\nThe river sinks.\n')
  put('gate.md','# Place: River gate\nOld stones.\n')
  await go('Vault');await press('link')
  // Only the new one is shown. Closing the question brings nothing in.
  await box.getByText('River gate').waitFor();assert.equal(await box.getByText('The ferryman').count(),0)
  if(process.env.GRIMOIRE_SHOTS)await p.screenshot({path:process.env.GRIMOIRE_SHOTS+'/lore-first.png'})
  await p.keyboard.press('Escape');await p.getByText('Changes are waiting').waitFor()
  assert.equal((await records()).length,2)
  await press('check');await box.getByRole('button',{name:'Bring in'}).click()
  await box.getByText('Low water').waitFor()
  await box.locator('[data-answer]').selectOption('new');await box.getByRole('button',{name:'Continue'}).click()
  let rows=await until('first sync',r=>r.length===3&&r.some(x=>x.body==='The river sinks.'));await idle()
  assert.equal(rows.find(r=>r.kind==='NPCs').id,man)
  if(process.env.GRIMOIRE_SHOTS)await p.locator('#loreFolder').screenshot({path:process.env.GRIMOIRE_SHOTS+'/lore-panel.png'})

  // Coming back to the window brings changes and new files in, without a question, on the page that is open.
  await go('NPCs');await p.waitForTimeout(5200)
  put('npcs/ferryman.md','# NPC: The ferryman\nHe rows and sings.\n');put('npcs/deep/miller.md','# NPC: The miller\nFlour.\n')
  await p.evaluate(()=>window.dispatchEvent(new Event('focus')))
  rows=await until('update',r=>r.length===4&&r.find(x=>x.id===man).body==='He rows and sings.')
  await p.locator('#page').getByText('The miller').first().waitFor()

  // A restart reads nothing. An entry deleted here stays away when its file changes.
  const reads=disk.reads;await open();await idle();assert.equal(disk.reads,reads)
  await p.evaluate(id=>{const b=document.createElement('button');b.dataset.action='open';b.dataset.id=id;document.body.append(b);b.click();b.remove()},rows.find(r=>r.title==='The miller').id)
  await box.locator('[data-action=remove]').click()
  await box.getByRole('button',{name:'Delete',exact:true}).click()
  await until('deleted',r=>r.length===3)
  put('npcs/deep/miller.md','# NPC: The miller\nMore flour.\n')
  await go('Vault');await press('check');await idle()
  assert.equal((await records()).length,3)
  await press('stop');await p.locator('#loreFolder [data-id=link]').waitFor()
  assert.deepEqual([disk.linked,(await records()).length,errors],['',3,[]])
}finally{await browser.close();await server.close()}
