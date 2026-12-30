// What a click on a map opens, what it selects, and whether the pointer says so. Every case starts with the same map.
import {chromium} from 'playwright'
import {preview} from 'vite'
import assert from 'node:assert/strict'
import {packSet} from '../src/features/maps/bundle.ts'
import {blank} from '../src/features/maps/model.ts'
import {unfold} from './unfold.mjs'

const town={...blank('City'),grid:true,floors:[0,1],shapes:[
  {id:'steps',kind:'stairs',points:[[14,14]],size:2,destinationFloor:1},{id:'jug',kind:'barrel',points:[[14,8]],size:1,floor:1},
  {id:'inn',kind:'roof',points:[[20,12]],size:6,link:'i'},{id:'keg',kind:'barrel',points:[[19,13]],size:1},
  {id:'mill',kind:'motif',asset:'mill-01',points:[[8,6]],size:5,link:'i'},{id:'tub',kind:'barrel',points:[[8,6]],size:1},
  {id:'home',kind:'motif',asset:'cottage-01',art:'cottage-1',points:[[20,4]],size:5,link:'i'},{id:'cup',kind:'barrel',points:[[20,4]],size:1},
  {id:'yard',kind:'biome',points:[[30,8],[38,8],[38,16],[30,16]],texture:'Meadow',link:'i'},{id:'drum',kind:'barrel',points:[[34,12]],size:1},
  {id:'hill',kind:'hill',points:[[8,18]],size:5,link:'i'},{id:'cask',kind:'barrel',points:[[8,18]],size:1}]}
const file={name:'invented.grimoiremaps',mimeType:'application/zip',buffer:Buffer.from(await(await packSet([{id:'t',title:'Testford',chart:town},
  {id:'i',title:'The Test Goose',chart:{...blank('Building interior','t'),shapes:[{id:'hall',kind:'room',points:[[8,4],[32,20]]}]}}])).arrayBuffer())}

const port=Number(process.env.GRIMOIRE_TEST_PORT)||4765
const browser=await chromium.launch({executablePath:process.env.CHROMIUM||undefined})
const server=await preview({preview:{host:'127.0.0.1',port,strictPort:true}})
async function start(){
  const context=await browser.newContext({viewport:{width:1440,height:1000},reducedMotion:'reduce'})
  await unfold(context)
  const p=await context.newPage(),errors=[]
  p.setDefaultTimeout(10000)
  p.on('pageerror',e=>errors.push(e.message))
  await p.goto('http://127.0.0.1:'+port+'/')
  await p.locator('nav [data-id=Maps]').waitFor({state:'attached'})
  await p.evaluate(()=>document.querySelector('nav [data-id=Maps]').click())
  await p.waitForSelector('.atlas-stage canvas[data-ready=true]')
  const title=name=>p.waitForFunction(name=>document.querySelector('#mapTitle')?.value===name&&document.querySelector('.atlas-stage canvas')?.dataset.ready==='true',name)
  await p.locator('#bundleFile').setInputFiles(file);await title('Testford')
  await p.selectOption('#tool','select')
  assert.ok(await p.locator('#grid').isChecked()&&await p.locator('#snap').isChecked(),'the grid snaps')
  const overlay=p.locator('.atlas-stage .atlas-overlay')
  const at=(x,y)=>overlay.evaluate((s,[x,y])=>{const v=s.viewBox.baseVal,b=s.getBoundingClientRect();return [b.x+(x-v.x)/v.width*b.width,b.y+(y-v.y)/v.height*b.height]},[x,y])
  const frames=()=>p.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done))))
  const look=async()=>{await frames();return overlay.evaluate(s=>getComputedStyle(s).cursor)}
  return {p,at,look,title,errors,close:()=>context.close(),
    over:async(x,y)=>{await p.mouse.move(...await at(x,y));return look()},
    click:async(x,y)=>p.mouse.click(...await at(x,y)),
    drag:async([x,y],...steps)=>{const [a,b]=await at(x,y);await p.mouse.move(a,b);await p.mouse.down();for(const [u,v] of steps)await p.mouse.move(a+u,b+v);await p.mouse.up()},
    // Still on the same map, with this selected.
    selected:async what=>{await p.waitForTimeout(250);assert.equal(await p.locator('#mapTitle').inputValue(),'Testford');assert.match(await p.locator('#selection').textContent(),what)}}
}

const cases={
  async 'a short drag that snaps back is no click'({drag,selected}){
    await drag([19,13],[3,2],[7,3])
    await selected(/barrel/)
  },
  async 'a drag that comes back is no click'({drag,selected}){
    await drag([19,13],[30,20],[1,0])
    await selected(/barrel/)
  },
  async 'a click with a tremble over a grid line is a click'({p,drag,title}){
    await drag([20.46,11.2],[2,0]);await title('The Test Goose')
    assert.doesNotMatch(await p.locator('.studio-state').textContent(),/Unsaved/)
  },
  async 'a longer drag moves the stamp by whole cells'({drag,p,selected}){
    await drag([19,13],[20,0],[45,0]);await selected(/barrel/)
    assert.match(await p.locator('.studio-state').textContent(),/Unsaved/)
  },
  async 'a stamp on a building lets a click through'({over,click,title}){
    assert.equal(await over(19,13),'pointer');await click(19,13);await title('The Test Goose')
  },
  async 'an engraved building counts as one'({over,click,title}){
    assert.equal(await over(8,6),'pointer');await click(8,6);await title('The Test Goose')
  },
  async 'a painted building counts as one'({over,click,title}){
    assert.equal(await over(20,4),'pointer');await click(20,4);await title('The Test Goose')
  },
  async 'a stamp on a linked area is selected'({over,click,selected}){
    assert.equal(await over(34,12),'crosshair');await click(34,12);await selected(/barrel/)
  },
  async 'a stamp on a linked hill is selected'({over,click,selected}){
    assert.equal(await over(8,18),'crosshair');await click(8,18);await selected(/barrel/)
  },
  async 'a linked area itself still opens'({over,click,title}){
    assert.equal(await over(31.5,9.5),'pointer');await click(31.5,9.5);await title('The Test Goose')
  },
  async 'no hand while unsaved changes keep every map shut'({p,over,click,selected}){
    await p.locator('#compass').evaluate(b=>b.click())
    assert.equal(await over(20,11),'crosshair');assert.equal(await over(19,13),'crosshair')
    await click(20,11);await p.waitForTimeout(250);assert.equal(await p.locator('#mapTitle').inputValue(),'Testford')
    await click(19,13);await selected(/barrel/)
  },
  async 'another floor is a look and no change'({p,at,click,title}){
    const floor=n=>p.waitForFunction(n=>document.querySelector('#floor').value===n,n),state=p.locator('.studio-state'),steps=p.locator('#historyStep option')
    const saved=()=>p.evaluate(()=>new Promise(done=>{const open=indexedDB.open('grimoire-dm');open.onsuccess=()=>{const db=open.result,all=db.transaction('records').objectStore('records').getAll();all.onsuccess=()=>{db.close();done(all.result.find(r=>r.title==='Testford').revision)}}}))
    const choose=n=>p.locator('#floor').evaluate((s,n)=>{s.value=n;s.dispatchEvent(new Event('change',{bubbles:true}))},n)
    const first=await saved()
    await click(14,14);await floor('1');await choose('0');await floor('0');await choose('1')
    assert.doesNotMatch(await state.textContent(),/Unsaved/);assert.equal(await steps.count(),1)
    await p.locator('[data-map=save]').first().evaluate(b=>b.click());await p.waitForTimeout(250);assert.equal(await saved(),first)
    // An edit there counts, and can be undone from another floor.
    const [x,y]=await at(14,8);await p.mouse.move(x,y);await p.mouse.down();await p.mouse.move(x+20,y);await p.mouse.move(x+45,y);await p.mouse.up()
    await p.waitForFunction(()=>/Unsaved/.test(document.querySelector('.studio-state').textContent));assert.equal(await steps.count(),2)
    await choose('0');await p.locator('[data-map=undo]').first().evaluate(b=>b.click())
    await p.waitForFunction(()=>document.querySelector('#historyStep').value==='0');await floor('0')
    await p.locator('[data-map=redo]').first().evaluate(b=>b.click());await p.locator('[data-map=save]').first().evaluate(b=>b.click())
    await p.waitForFunction(()=>/No changes/.test(document.querySelector('.studio-state')?.textContent));assert.equal(await saved(),first+1)
    // And with nothing changed the map can be left.
    await choose('1');await choose('0');await click(20,11);await title('The Test Goose')
  },
  async 'no hand over a stamp that is selected'({p,over,click,selected}){
    await p.keyboard.down('Shift');await click(19,13);await p.keyboard.up('Shift')
    assert.equal(await over(19.1,13.1),'crosshair');await click(19.1,13.1);await selected(/barrel/)
    assert.equal(await over(20,11),'pointer')
  },
  async 'no hand while Shift is held, also when the mouse rests'({p,over,look}){
    await p.locator('.atlas-stage').focus()
    assert.equal(await over(20,11),'pointer')
    await p.keyboard.down('Shift');assert.equal(await look(),'crosshair')
    await p.keyboard.up('Shift');assert.equal(await look(),'pointer')
  }
}
const failed=[]
try{
  for(const [name,run] of Object.entries(cases)){
    const page=await start()
    try{await run(page);assert.deepEqual(page.errors,[]);console.log('ok   '+name)}catch(error){failed.push(name);console.log('FAIL '+name+'\n'+String(error.message).split('\n').slice(0,6).join('\n'))}
    await page.close()
  }
}finally{await browser.close();await server.close()}
if(failed.length)throw Error(failed.length+' failed')
