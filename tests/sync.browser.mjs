// The laptop and the phone, each in a browser of its own. The connection between them is played by this test.
import {chromium} from 'playwright'
import {preview} from 'vite'
import assert from 'node:assert/strict'
import {mkdirSync} from 'node:fs'

const port=Number(process.env.GRIMOIRE_TEST_PORT)||4763,shots=process.env.GRIMOIRE_SHOTS,errors=[]
// Both ends of the line, and what the native side of each app remembers.
const wire={paired:{laptop:false,phone:false},waiting:{},queues:{laptop:[],phone:[]},hears:{},open:false,messages:0,cutAt:Infinity}
const other=side=>side==='laptop'?'phone':'laptop'
function hangUp(){
  wire.open=false
  for(const side of ['laptop','phone']){wire.queues[side]=[];wire.hears[side]?.no('Connection lost');delete wire.hears[side]}
}
async function native(side,name,args){
  if(name==='sync_status')return [wire.paired[side],side==='phone'?['192.168.43.1']:[]]
  if(name==='sync_code')return wire.code='12345678'
  if(name==='sync_forget'){wire.paired[side]=false;return}
  if(name==='sync_close'){if(wire.open)hangUp();return}
  if(name==='sync_meet'){
    const theirs=wire.waiting[other(side)]
    const fits=theirs&&!wire.open&&(args.code||theirs.args.code?!!args.code&&!!theirs.args.code:args.eager||theirs.args.eager)
    if(fits){
      delete wire.waiting[other(side)]
      if(args.code!==theirs.args.code){theirs.no('code');throw 'code'}
      wire.paired.laptop=wire.paired.phone=wire.open=true;wire.messages=0
      theirs.yes(true)
      return true
    }
    return new Promise((yes,no)=>{
      const me=wire.waiting[side]={args,yes,no}
      setTimeout(()=>{if(wire.waiting[side]===me){delete wire.waiting[side];yes(false)}},Math.min(args.milliseconds,400))
    })
  }
  if(name==='sync_send'){
    if(!wire.open)throw 'Not connected'
    if(++wire.messages>wire.cutAt){hangUp();throw 'Connection lost'}
    const to=other(side),hears=wire.hears[to]
    delete wire.hears[to]
    if(hears)hears.yes(args.data);else wire.queues[to].push(args.data)
    return
  }
  if(name==='sync_receive'){
    if(wire.queues[side].length)return wire.queues[side].shift()
    if(!wire.open)throw 'Not connected'
    return new Promise((yes,no)=>{wire.hears[side]={yes,no}})
  }
  throw Error('Unexpected '+name)
}
const agents={laptop:'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/141.0 Safari/537.36',
  phone:'Mozilla/5.0 (Linux; Android 16; SM-S938B) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/141.0 Mobile Safari/537.36'}
const browser=await chromium.launch({executablePath:process.env.CHROMIUM||undefined})
const server=await preview({preview:{host:'127.0.0.1',port,strictPort:true}})
try{
  async function device(side){
    const context=await browser.newContext({reducedMotion:'reduce',serviceWorkers:'block',userAgent:agents[side],
      ...(side==='phone'?{viewport:{width:384,height:832},isMobile:true,hasTouch:true}:{viewport:{width:1360,height:880}})})
    await context.exposeFunction('nativeSync',(name,args)=>native(side,name,args).then(value=>({value}),err=>({err:String(err)})))
    await context.addInitScript(()=>{window.__TAURI_INTERNALS__={invoke:async(name,args)=>{const {value,err}=await window.nativeSync(name,args??{});if(err)throw err;return value}}})
    const p=await context.newPage()
    p.setDefaultTimeout(15000)
    p.on('pageerror',e=>errors.push(side+': '+e.message))
    p.on('console',m=>{if(m.type()==='error')errors.push(side+': '+m.text())})
    await p.goto('http://127.0.0.1:'+port+'/')
    await p.locator('nav [data-id=Vault]').waitFor({state:'attached'})
    return p
  }
  const laptop=await device('laptop'),phone=await device('phone')
  const shot=async(p,name)=>{if(shots){mkdirSync(shots,{recursive:true});await p.screenshot({path:shots+'/sync-'+name+'.png'})}}
  const go=(p,tab)=>p.evaluate(tab=>document.querySelector(`nav [data-id="${tab}"]`).click(),tab)
  const stored=p=>p.evaluate(()=>new Promise(done=>{
    const open=indexedDB.open('grimoire-dm')
    open.onsuccess=()=>{const q=open.result.transaction('records').objectStore('records').getAll();q.onsuccess=()=>{open.result.close();done(q.result)}}
  }))
  const named=async(p,title)=>(await stored(p)).find(r=>r.title===title)
  const until=async(what,check)=>{
    for(const end=Date.now()+15000;;){if(await check())return;if(Date.now()>end)throw Error('No '+what);await new Promise(done=>setTimeout(done,150))}
  }
  const equal=()=>until('equal vaults',async()=>{
    const [a,b]=await Promise.all([stored(laptop),stored(phone)]),text=rows=>JSON.stringify(rows.map(r=>JSON.stringify(r)).sort())
    return text(a)===text(b)
  })
  async function make(p,tab,title,body=''){
    await go(p,tab)
    await p.evaluate(tab=>{const b=document.createElement('button');b.dataset.action='new';b.dataset.id=tab;document.body.append(b);b.click();b.remove()},tab)
    await p.locator('#title').fill(title)
    if(body)await p.locator('#body').fill(body)
    await p.locator('#modal [type=submit]').click()
    await p.locator('#modal').waitFor({state:'hidden'})
  }
  async function write(p,title,body){
    const {id}=await named(p,title)
    await p.evaluate(id=>{const b=document.createElement('button');b.dataset.action='edit';b.dataset.id=id;document.body.append(b);b.click();b.remove()},id)
    await p.locator('#body').fill(body)
    await p.locator('#modal [type=submit]').click()
    await p.locator('#modal').waitFor({state:'hidden'})
  }

  await laptop.locator('[data-action=start]').first().click()
  await laptop.locator('#title').fill('The Drowned Bell')
  await laptop.locator('#modal [type=submit]').click()
  await laptop.locator('#modal').waitFor({state:'hidden'})
  await make(laptop,'Notes','Harbour','Fog at dawn')

  // Pair with a wrong code first.
  await go(laptop,'Vault');await go(phone,'Vault')
  await laptop.locator('[data-action=sync-pair]').click()
  await laptop.locator('#pair-code').filter({hasText:'1234 5678'}).waitFor()
  await shot(laptop,'pair-laptop')
  await phone.locator('[data-action=sync-pair]').click()
  await phone.locator('#pair-address').filter({hasText:'192.168.43.1'}).waitFor()
  await phone.locator('#pair-code').fill('1234 5670')
  await phone.locator('#pair-go').click()
  await phone.locator('#pair-status').filter({hasText:'not the code'}).waitFor()
  await phone.locator('#pair-code').fill('1234 5678')
  await shot(phone,'pair-phone')
  await phone.locator('#pair-go').click()
  await phone.locator('#modal').waitFor({state:'hidden'})
  await laptop.locator('#modal').waitFor({state:'hidden'})
  await equal()
  assert.equal((await stored(phone)).length,2)
  await phone.locator('#sync-status').filter({hasText:'Last synced'}).waitFor()
  await shot(phone,'panel')

  // Something new on both, at once.
  await make(phone,'Notes','From the phone');await make(laptop,'Notes','From the laptop')
  await go(phone,'Vault');await phone.locator('[data-action=sync-now]').click()
  await equal()
  assert.equal((await stored(laptop)).length,4)

  // The connection breaks after the laptop saved. The next sync puts it right.
  await write(phone,'From the phone','written on the way');await write(laptop,'From the laptop','written at home')
  wire.cutAt=wire.messages=0
  await go(laptop,'Vault')
  for(const cut of [2,5,6,7]){
    wire.cutAt=cut
    await laptop.locator('[data-action=sync-now]').click()
    await until('a broken sync',async()=>!wire.open&&(wire.messages>=cut||/Not synced/.test(await laptop.locator('#sync-status').textContent())))
  }
  wire.cutAt=Infinity
  await phone.reload();await phone.locator('nav [data-id=Vault]').waitFor({state:'attached'})
  await equal()
  assert.equal((await named(laptop,'From the phone')).body,'written on the way')
  assert.equal((await named(phone,'From the laptop')).body,'written at home')

  // The same text changed on both: the DM chooses, and the other text stays in the history.
  await write(phone,'Harbour','Ships burn');await write(laptop,'Harbour','The bell rings')
  await go(phone,'Vault');await phone.locator('[data-action=sync-now]').click()
  await phone.locator('[data-action=sync-choose]').waitFor()
  await until('an own version on each',async()=>(await named(laptop,'Harbour')).body==='The bell rings'&&(await named(phone,'Harbour')).body==='Ships burn')
  await shot(phone,'question-panel')
  await phone.locator('[data-action=sync-choose]').click()
  const choice=phone.locator('.sync-choice')
  await choice.filter({hasText:'The bell rings'}).filter({hasText:'Ships burn'}).waitFor()
  await shot(phone,'question')
  await choice.locator('input[value=laptop]').check()
  await phone.locator('#modal [type=submit]').click()
  await phone.locator('#modal').waitFor({state:'hidden'})
  await equal()
  const harbour=await named(phone,'Harbour')
  assert.equal(harbour.body,'The bell rings')
  assert.ok(harbour.history.some(h=>h.body==='Ships burn'))
  await laptop.locator('[data-action=sync-choose]').waitFor({state:'detached'})

  // Deleted here, changed there. Then deleted on both.
  const {id}=await named(laptop,'From the phone')
  await laptop.evaluate(id=>{const b=document.createElement('button');b.dataset.action='remove';b.dataset.id=id;document.body.append(b);b.click();b.remove()},id)
  await laptop.locator('#modal [type=submit]').click()
  await laptop.locator('#modal').waitFor({state:'hidden'})
  await write(phone,'From the phone','still in use')
  await go(laptop,'Vault');await laptop.locator('[data-action=sync-now]').click()
  await laptop.locator('[data-action=sync-choose]').click()
  await laptop.locator('#modal').filter({hasText:'deleted on the laptop, and changed on the phone'}).waitFor()
  await shot(laptop,'deleted')
  await laptop.locator('#modal input[value=no]').check()
  await laptop.locator('#modal [type=submit]').click()
  await equal()
  assert.equal(await named(phone,'From the phone'),undefined)

  // A form that is open is never pulled away.
  await write(laptop,'Harbour','Quiet again')
  await go(phone,'Notes')
  await phone.evaluate(()=>{const b=document.createElement('button');b.dataset.action='new';b.dataset.id='Notes';document.body.append(b);b.click();b.remove()})
  await phone.locator('#title').fill('Half a thought')
  await go(laptop,'Vault');await laptop.locator('[data-action=sync-now]').click()
  await phone.waitForTimeout(2500)
  assert.equal(await phone.locator('#title').inputValue(),'Half a thought')
  await phone.locator('#modal [type=submit]').click()
  await phone.locator('#modal').waitFor({state:'hidden'})
  await go(phone,'Vault');await phone.locator('[data-action=sync-now]').click()
  await equal()
  assert.ok(await named(laptop,'Half a thought'))

  // The backups from before a sync can be restored, and at most five are kept.
  const backups=phone.locator('.row').filter({hasText:'Before sync'})
  assert.ok(await backups.count()>=3&&await backups.count()<=5)
  await backups.first().locator('button').click()
  await phone.locator('#modal').filter({hasText:'At the next sync'}).waitFor()
  await phone.locator('#modal [type=submit]').click()
  await phone.locator('#modal').waitFor({state:'hidden'})
  assert.ok(await named(phone,'Half a thought'),'it was there before that sync')
  await phone.locator('[data-action=sync-now]').click()
  await equal()

  await laptop.locator('[data-action=sync-forget]').click()
  await laptop.locator('#modal [type=submit]').click()
  await laptop.locator('[data-action=sync-pair]').waitFor()
  assert.deepEqual(errors,[])
}finally{await browser.close();await server.close()}
