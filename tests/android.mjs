// On a running emulator: bring in a campaign, save a pack, update in place, and find the campaign again.
// Usage: node tests/android.mjs folder, which holds first.apk, update.apk and foreign.apk. Run by CI on demand.
import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
import fs from 'node:fs'
import {join} from 'node:path'
import {_android as android} from 'playwright'
import {entry,revise} from '../src/core/journal.ts'
import {version} from '../src/core/version.ts'
import {blank} from '../src/features/maps/model.ts'
import {exportPack,importPack} from '../src/packs/pack.ts'
import {exchange,nothing} from '../src/sync/exchange.ts'
import {peer} from './peer.mjs'

const apks=process.argv[2],shots=process.env.GRIMOIRE_SHOTS||'screenshots',pkg='io.github.g09lspy.grimoire'
fs.mkdirSync(shots,{recursive:true})
const adbPath=join(process.env.ANDROID_HOME,'platform-tools/adb')
const adb=(...args)=>execFileSync(adbPath,args,{encoding:'utf8',timeout:120000,maxBuffer:1<<28,stdio:['ignore','pipe','pipe']})
const wait=ms=>new Promise(done=>setTimeout(done,ms))
const shot=name=>fs.writeFileSync(join(shots,name+'.png'),execFileSync(adbPath,['exec-out','screencap','-p'],{maxBuffer:1<<28}))
async function until(what,find,ms=60000){
  const end=Date.now()+ms
  for(;;){
    let last
    try{const found=await find();if(found)return found}catch(err){last=err}
    if(Date.now()>end)throw Error('No '+what+(last?': '+last.message:''))
    await wait(700)
  }
}
/** Taps something of Android itself, such as the file dialog, by its text or description. */
async function tap(text,ms){
  const [x,y]=await until('“'+text+'” on the screen',()=>{
    adb('shell','uiautomator','dump','/sdcard/screen.xml')
    const nodes=adb('shell','cat','/sdcard/screen.xml').match(/<node [^>]*>/g)??[]
    const node=nodes.find(n=>[/ text="([^"]*)"/,/ content-desc="([^"]*)"/].some(part=>text.test(part.exec(n)?.[1]??''))&&/ enabled="true"/.test(n))
    const box=node&&/bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"/.exec(node)?.slice(1).map(Number)
    return box&&[(box[0]+box[2])>>1,(box[1]+box[3])>>1]
  },ms)
  adb('shell','input','tap',String(x),String(y))
}

/** The file dialog may open on its list of recent files. */
async function tapInDownloads(text){
  try{return await tap(text,8000)}catch{}
  await tap(/^Show roots$/)
  await wait(1000)
  await tap(/^Downloads?$/)
  await wait(1000)
  await tap(text)
}

// A page that hangs would hold the test for an hour.
const within=(what,work,ms=90000)=>{
  let timer
  return Promise.race([work,new Promise((_,no)=>{timer=setTimeout(()=>no(Error('No answer: '+what)),ms)})]).finally(()=>clearTimeout(timer))
}

let device
async function open(){
  await within('closing',device?.close()).catch(()=>{})
  adb('shell','am','force-stop',pkg)
  adb('shell','monkey','-p',pkg,'-c','android.intent.category.LAUNCHER','1')
  ;[device]=await android.devices()
  device.setDefaultTimeout(60000)
  const page=await (await device.webView({pkg})).page()
  page.setDefaultTimeout(60000)
  page.on('pageerror',err=>console.log('page error: '+err.message))
  await page.locator('body[data-tab]').waitFor()
  return page
}
/** Right after a restart the connection can lead to the window that was just closed, and that never answers. */
async function start(){
  for(let attempt=1;;attempt++){
    try{return await within('the app',open(),75000)}catch(err){
      if(attempt===3)throw err
      console.log('Starting again: '+err.message)
    }
  }
}
const act=(page,name)=>page.evaluate(action=>{
  const b=document.createElement('button');b.dataset.action=action;document.body.append(b);b.click();b.remove()
},name)
const stored=page=>within('reading the vault',page.evaluate(()=>new Promise((done,fail)=>{
  const open=indexedDB.open('grimoire-dm')
  open.onerror=()=>fail(open.error)
  open.onsuccess=()=>{
    const q=open.result.transaction('records').objectStore('records').getAll()
    q.onsuccess=()=>{open.result.close();done(JSON.stringify(q.result.sort((a,b)=>a.id<b.id?-1:1)))}
  }
})))

// An invented campaign with a map that needs the large form of a pack.
const image='data:image/png;base64,iVBORw0KGgo'+'A'.repeat(3*1024*1024+1)
const chart=n=>({...blank('World'),shapes:[{id:'u',kind:'custom',points:[[20,12]],image,imageWidth:40,imageHeight:24},{id:'n',kind:'pin',points:[[n,3]],label:'Edit '+n}]})
const campaign={...entry('Campaign','The Drowned Bell'),id:'c1',campaignId:'c1'}
let map={...entry('Atlas','Isle','',{chart:chart(0)}),id:'m1',campaignId:'c1'}
for(let i=1;i<=12;i++)map=revise(map,{fields:{chart:chart(i)}})
const records=[campaign,map,{...entry('NPCs','Mother Teal','Knows the way below.'),id:'n1',campaignId:'c1'}]
fs.writeFileSync(join(shots,'campaign.grimoirepack'),Buffer.from(await (await exportPack({records,assets:[]})).arrayBuffer()))

let step='install',line
try{
  adb('install',join(apks,'first.apk'))
  adb('shell','mkdir','-p','/sdcard/Download')
  adb('push',join(shots,'campaign.grimoirepack'),'/sdcard/Download/campaign.grimoirepack')
  let page=await start()
  shot('1-first-start')

  step='import through the file chooser of Android'
  await act(page,'import')
  await page.locator('#source').click()
  await tapInDownloads(/^campaign\.grimoirepack$/)
  await page.waitForFunction(()=>document.querySelector('#source').files.length===1)
  await page.getByRole('button',{name:'Review entries'}).click()
  await page.getByRole('button',{name:'Add selected entries'}).click()
  await page.waitForFunction(()=>!document.querySelector('#modal').open)
  shot('2-imported')
  const before=await stored(page)
  assert.equal(JSON.parse(before).length,3)
  assert.equal(JSON.parse(before).find(r=>r.kind==='Atlas').history.length,12)
  console.log('ok   '+step)

  step='look at a map and show it to the players'
  await page.evaluate(()=>document.querySelector('nav [data-id=Maps]').click())
  await page.locator('#atlas canvas[data-ready=true]').waitFor()
  assert.equal(await page.locator('#tool').count(),0)
  shot('2b-map')
  await page.locator('#atlas [data-view=table]').click()
  await page.locator('.map-table canvas[data-ready=true]').waitFor()
  shot('2c-players')
  adb('shell','input','keyevent','4')
  await page.locator('.map-table').waitFor({state:'detached'})
  assert.equal(await page.evaluate(()=>location.hash),'#/maps')
  assert.equal(await stored(page),before)
  console.log('ok   '+step)

  step='cancel a save'
  await act(page,'full')
  await until('the save dialog',()=>adb('shell','dumpsys','activity','activities').match(/ResumedActivity.*documentsui/i))
  adb('shell','input','keyevent','4')
  await page.waitForFunction(()=>/Nothing was saved/.test(document.querySelector('#notice').textContent))
  console.log('ok   '+step)

  step='save a full pack where the DM chooses'
  await act(page,'full')
  await tapInDownloads(/^save$/i)
  await page.waitForFunction(()=>/Saved and checked/.test(document.querySelector('#notice').textContent))
  shot('3-saved')
  const name=adb('shell','ls','/sdcard/Download').split(/\s+/).find(f=>/^Grimoire-\d+\.grimoirepack/.test(f))
  assert.ok(name,'the pack is in Download')
  adb('pull','/sdcard/Download/'+name,join(shots,'saved.grimoirepack'))
  const copy=await importPack(new Blob([fs.readFileSync(join(shots,'saved.grimoirepack'))]))
  assert.equal(JSON.stringify(copy.records.sort((a,b)=>a.id<b.id?-1:1)),before)
  console.log('ok   '+step)

  step='refuse an update with another signature and keep the data'
  assert.throws(()=>adb('install','-r',join(apks,'foreign.apk')),/INSTALL_FAILED_UPDATE_INCOMPATIBLE/)
  console.log('ok   '+step)

  step='update in place and keep the data'
  adb('install','-r',join(apks,'update.apk'))
  assert.match(adb('shell','dumpsys','package',pkg),/versionName=0\.9\.2/)
  page=await start()
  assert.equal(await stored(page),before)
  await page.getByText('The Drowned Bell').first().waitFor()
  shot('4-after-update')
  console.log('ok   '+step)

  // The laptop is played here, with the same connection and the same comparison as the real one.
  step='pair with a laptop and sync'
  adb('forward','tcp:47621','tcp:47621')
  line=peer('127.0.0.1')
  const laptop={vault:{records:[campaign,entry('Quests','Raise the bell')],assets:[],version:1},memory:nothing()}
  const device={side:'laptop',version,read:()=>laptop,hold:()=>true,release(){},
    async save(vault,memory){if(vault)laptop.vault={...vault,version:vault.version+1};laptop.memory=memory}}
  const same=async()=>assert.deepEqual(JSON.parse(await stored(page)).map(r=>JSON.stringify(r)),
    [...laptop.vault.records].sort((a,b)=>a.id<b.id?-1:1).map(r=>JSON.stringify(r)))
  const pairing=async code=>{
    await page.locator('#pair-code').fill(code)
    await page.locator('#pair-go').click()
  }
  await page.evaluate(()=>document.querySelector('nav [data-id=Vault]').click())
  await page.locator('[data-action=sync-pair]').click()
  await pairing('1111 2222')
  await assert.rejects(line.meet('11112223',30000),/code/)
  await page.locator('#pair-status').filter({hasText:'not the code'}).waitFor()
  await pairing('1111 2222')
  await until('the phone',()=>line.meet('11112222',2000))
  await within('the sync',exchange(line,device),240000)
  await line.close()
  await page.locator('#sync-status').filter({hasText:'Last synced'}).waitFor()
  await same()
  assert.equal(laptop.vault.records.length,4)
  shot('5-synced')
  console.log('ok   '+step)

  step='sync again after a restart, with changes on both'
  for(const words of ['Changed on the laptop','and again','a third time','and the last']){
    laptop.vault.records=laptop.vault.records.map(r=>r.title==='Raise the bell'?revise(r,{body:words}):r)
    page=await start()
    await until('the phone',()=>line.meet('-',2000))
    await within('the sync',exchange(line,device),240000)
    await line.close()
    await until('the change',async()=>(await stored(page)).includes(words))
    await same()
  }
  console.log('ok   '+step)
}catch(err){
  console.log('FAIL '+step+'\n'+err.stack)
  try{
    adb('shell','uiautomator','dump','/sdcard/screen.xml')
    console.log('On the screen: '+[...adb('shell','cat','/sdcard/screen.xml').matchAll(/ text="([^"]+)"/g)].map(m=>m[1]).join(' | '))
    console.log(adb('logcat','-d','-t','4000').split('\n').filter(l=>/grimoire|Tauri|chromium| E AndroidRuntime/i.test(l)).slice(-60).join('\n'))
  }catch(err){console.log('No screen: '+err.message)}
  try{shot('failed');fs.writeFileSync(join(shots,'logcat.txt'),adb('logcat','-d','-t','3000'))}catch{}
  process.exitCode=1
}finally{
  line?.end()
  await within('closing',device?.close(),10000).catch(()=>{})
}
// Nothing that is left over may keep the test alive.
process.exit()
