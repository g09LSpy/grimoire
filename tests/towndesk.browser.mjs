// The desk for drawing a town: found one, draw a street with houses, change it, and undo.
import {chromium} from 'playwright'
import {preview} from 'vite'
import assert from 'node:assert/strict'
import {packSet} from '../src/features/maps/bundle.ts'
import {blank} from '../src/features/maps/model.ts'

const set=[{id:'t',title:'Bare field',chart:{...blank('Town/Village'),cols:40,rows:26,unit:'ft',scale:75,grid:false}}]
const port=Number(process.env.GRIMOIRE_TEST_PORT)||4791,errors=[],shots=process.env.GRIMOIRE_SHOTS
const browser=await chromium.launch({executablePath:process.env.CHROMIUM||undefined}),server=await preview({preview:{host:'127.0.0.1',port,strictPort:true}})
try{
  const page=await browser.newPage({viewport:{width:1500,height:920}})
  page.setDefaultTimeout(20000)
  page.on('pageerror',e=>errors.push(e.message))
  await page.goto('http://127.0.0.1:'+port+'/')
  await page.locator('nav [data-id=Maps]').click()
  await page.locator('input[type=file][accept*=grimoiremap]').first().setInputFiles({name:'x.grimoiremaps',mimeType:'application/zip',buffer:Buffer.from(await (await packSet(set)).arrayBuffer())})
  const desk=page.locator('#townDesk')
  await page.waitForFunction(()=>document.querySelector('#mapTitle')?.value==='Bare field'&&document.querySelector('#townDesk'))
  const open=()=>desk.evaluate(d=>d.open=true)
  await open()
  await desk.locator('[data-w=seed]').fill('42')
  await desk.locator('[data-town=empty]').click()
  const sharp=()=>page.locator('canvas.city-ground[data-ready=true]').waitFor({state:'attached'})
  await sharp()
  const at=async(u,v)=>{const o=page.locator('.atlas-overlay'),b=await o.boundingBox(),[l,t,w,h]=await o.evaluate(s=>{const q=s.viewBox.baseVal;return [q.x,q.y,q.width,q.height]});return [b.x+(u-l)/w*b.width,b.y+(v-t)/h*b.height]}
  const drag=async(...points)=>{
    const [first,...rest]=await Promise.all(points.map(p=>at(...p)))
    await page.mouse.move(...first);await page.mouse.down()
    for(const p of rest)await page.mouse.move(...p,{steps:8})
    await page.mouse.up()
  }
  const tool=name=>desk.locator('[data-tool="'+name+'"]').click()
  // The house under a place, by the card that a click opens.
  const card=page.locator('.town-card'),look=async(u,v)=>{await tool('');await page.mouse.click(...await at(u,v));return await card.isVisible()}
  // How many houses there are: each change is one step in the history, and a click tells what stands somewhere.
  await tool('street')
  await drag([6,13],[20,12],[34,13])
  let found=0
  for(let u=8;u<33;u+=1.25){for(const v of [11.9,13.2])if(await look(u,v+(u<20?0:-.3)))found++}
  assert.ok(found>8,'houses follow the street: '+found)
  await tool('house')
  await drag([10,20],[11.4,20])
  assert.ok(await look(10.7,20),'a house stands where it was drawn')
  assert.match(await card.textContent(),/House/)
  await tool('clear')
  await page.mouse.click(...await at(10.7,20))
  assert.equal(await look(10.7,20),false,'and can be cleared away')
  await page.locator('[data-map=undo]').first().click()
  assert.ok(await look(10.7,20),'undo brings it back')
  for(const [name,line] of [['area',[[24,18],[28,18],[28,21],[24,21]]],['wall',[[3,6],[37,6],[37,23]]],['trees',[[6,3],[30,3]]],['fields',[[22,1],[39,1],[39,5],[22,5]]],['quarter',[[6,9],[34,9],[34,16],[6,16]]],['cliff',[[2,24],[20,25]]]]){
    await tool(name);await drag(...line);await sharp()
  }
  await tool('name')
  await desk.locator('[data-w=text]').fill('Long Row')
  await page.mouse.click(...await at(20,16))
  await sharp()
  if(shots)await page.screenshot({path:shots+'/towndesk.png'})
  // Another tool takes over from the desk.
  await tool('house')
  await page.locator('#tool').evaluate(t=>{t.value='select';t.dispatchEvent(new Event('change',{bubbles:true}))})
  // A world map has no room for streets. An empty one gets a sheet that fits.
  await page.locator('[data-map=save]').first().click()
  assert.deepEqual(errors,[])
  console.log('town desk passed')
}finally{await browser.close();await server.close()}
