// A painted town, invented: it opens, is clicked, changes its light and its look, and survives a lost graphics card.
// Without a graphics card, as on most build machines, the same town must be drawn and work the same.
// GRIMOIRE_GPU=1 asks for the real card and 0 for none. GRIMOIRE_SHOTS=<folder> keeps pictures.
import {chromium} from 'playwright'
import {preview} from 'vite'
import assert from 'node:assert/strict'
import {packSet,unpackMaps} from '../src/features/maps/bundle.ts'
import {blank} from '../src/features/maps/model.ts'
import {found} from '../src/features/maps/city/found.ts'
import {readFileSync} from 'node:fs'

const cols=56,rows=36,scale=60,town=found({seed:'fern',size:'town',river:true,wall:true},cols,rows,scale)
const plan={...town,painted:{light:'day'},cliffs:[{id:'ledge',k:'rock',p:[[6,5],[14,7],[22,5]],w:.4}],
  houses:[...town.houses,{id:'inn',name:'The Loud Goose',info:'Good soup',note:'The host is a wizard',big:true,keep:true,b:[[48,31,.9,1.5,0,30,0]],paint:{accent:[[.8,.2,.2]],cover:'copper'}},
    {id:'lair',name:'Mole Tower',note:'Nobody may know',dm:true,big:true,b:[[52,32,1.2,1.2,0,70,2]],paint:{landmark:'watchtower'}}]}
const set=[{id:'t',title:'Fernhollow',chart:{...blank('City'),cols,rows,unit:'ft',scale,grid:false,city:plan,shapes:[]}}]
const port=Number(process.env.GRIMOIRE_TEST_PORT)||4790,errors=[],shots=process.env.GRIMOIRE_SHOTS
const args=process.env.GRIMOIRE_GPU==='0'?['--disable-gpu','--use-angle=swiftshader']:process.env.GRIMOIRE_GPU?['--use-angle=d3d11','--ignore-gpu-blocklist','--enable-gpu','--force_high_performance_gpu']:[]
const browser=await chromium.launch({executablePath:process.env.CHROMIUM||undefined,args}),server=await preview({preview:{host:'127.0.0.1',port,strictPort:true}})
try{
  const page=await browser.newPage({viewport:{width:1400,height:900},acceptDownloads:true})
  page.setDefaultTimeout(20000)
  page.on('pageerror',e=>errors.push(e.message))
  // The painter works on a canvas that is not in the page. Keep hold of it, to take its context away later. And keep what is written on a map.
  await page.addInitScript(()=>{
    const get=HTMLCanvasElement.prototype.getContext;window.painters=[]
    HTMLCanvasElement.prototype.getContext=function(kind,...o){const c=get.call(this,kind,...o);if(kind==='webgl2'&&c&&!painters.includes(c))painters.push(c);return c}
    const fill=CanvasRenderingContext2D.prototype.fillText;window.said=''
    CanvasRenderingContext2D.prototype.fillText=function(t,...o){if(this.canvas.closest?.('dialog'))said+=t;return fill.call(this,t,...o)}
  })
  await page.goto('http://127.0.0.1:'+port+'/')
  await page.locator('nav [data-id=Maps]').click()
  const loaded=()=>page.evaluate(()=>performance.getEntriesByType('resource').some(r=>/\/view-/.test(r.name)))
  assert.equal(await loaded(),false,'the painter is not fetched before a town needs it')
  await page.locator('input[type=file][accept*=grimoiremap]').first().setInputFiles({name:'x.grimoiremaps',mimeType:'application/zip',buffer:Buffer.from(await (await packSet(set)).arrayBuffer())})
  const shown=async(look,root='#atlas')=>{await page.waitForFunction(([look,root])=>{const c=document.querySelector(root+' canvas.city-ground');return c?.dataset.ready==='true'&&c.dataset.look!=='waiting'&&(!look||c.dataset.look===look)},[look,root]);return page.locator(root+' canvas.city-ground').getAttribute('data-look')}
  const look=await shown(),stage=page.locator('#atlas .atlas-stage'),lamp=page.locator('#atlas .town-light'),shot=async name=>{if(shots){await page.waitForTimeout(400);await shown();await stage.screenshot({path:shots+'/'+name+'.png'})}}
  if(process.env.GRIMOIRE_GPU)assert.equal(look,process.env.GRIMOIRE_GPU==='0'?'drawn':'painted')
  await shot('town-day')
  const at=(u,v)=>page.locator('#atlas .atlas-overlay').evaluate((s,[u,v])=>{const p=new DOMPoint(u,v).matrixTransform(s.getScreenCTM());return [p.x,p.y]},[u,v])
  const card=page.locator('#atlas .town-card'),desk=page.locator('#townDesk')
  // A click on the roof. Painted, the roof stands north of the foot; drawn, it lies on it.
  const open=async()=>{await page.mouse.click(...await at(48,look==='painted'?30.62:31));await card.waitFor()}
  await open()
  assert.match(await card.textContent(),/The Loud Goose.*Good soup.*The host is a wizard/s)
  if(look==='painted'){
    await page.mouse.click(...await at(52,31.2))
    assert.match(await card.textContent(),/Mole Tower.*Nobody may know/s,'a landmark opens by its tower')
    // The light while playing is not a change of the map.
    const lit=light=>page.waitForFunction(l=>document.querySelector(`#atlas .town-light [data-light=${l}]`).getAttribute('aria-pressed')==='true',light)
    for(const light of ['night','parchment']){
      await lamp.locator(`[data-light=${light}]`).click();await lit(light)
      await page.waitForTimeout(150);await shown('painted');await shot('town-'+light)
    }
    // By keyboard, too.
    await lamp.locator('[data-light=day]').focus();await page.keyboard.press('Enter')
    await lit('day')
    await page.waitForTimeout(150);await shown('painted')
    // The card is taken away and comes back.
    await page.evaluate(()=>{window.gone=painters.at(-1).getExtension('WEBGL_lose_context');gone.loseContext()})
    await shown('drawn')
    assert.equal(await lamp.isVisible(),false)
    await page.evaluate(()=>gone.restoreContext())
    await shown('painted')
  }else assert.equal(await lamp.isVisible(),false,'no light to choose where the town is drawn')
  // The look is a choice at the desk, with undo.
  if(!await desk.evaluate(d=>d.open))await desk.locator('summary').click()
  await desk.locator('[data-look=drawn]').evaluate(b=>b.click())
  await shown('drawn')
  assert.equal(await desk.locator('[data-lit]').isVisible(),false)
  await shot('town-drawn')
  await page.locator('[data-map=undo]').first().evaluate(b=>b.click())
  await shown(look)
  assert.equal(await desk.locator('[data-look=painted]').getAttribute('aria-pressed'),'true')
  await desk.locator('[data-light=night]').evaluate(b=>b.click())
  await page.waitForTimeout(150);await shown(look)
  // The map goes out with its new light and with everything else as it came.
  const file=page.waitForEvent('download')
  await page.locator('[data-map=save]').first().evaluate(b=>{document.querySelector('.atlas-stage').dataset.before='yes';b.click()})
  await page.waitForFunction(()=>document.querySelector('.atlas-stage')&&!document.querySelector('[data-before]')&&!document.querySelector('#atlas')?.inert)
  await shown(look)
  await page.locator('[data-map=bundleSet]').first().evaluate(b=>b.click())
  const [map]=await unpackMaps(new Blob([readFileSync(await (await file).path())]))
  assert.deepEqual(map.chart.city,{...plan,painted:{light:'night'}})
  // Players follow the light, and never hear of what is hidden.
  await page.locator('[data-map=present]').first().evaluate(b=>b.click())
  await shown(look,'dialog.map-table')
  if(shots){await page.waitForTimeout(500);await page.screenshot({path:shots+'/town-player.png'})}
  if(look==='painted')assert.equal(await page.locator('dialog.map-table [data-light=night]').getAttribute('aria-pressed'),'true')
  const told=await page.evaluate(()=>said+document.querySelector('dialog.map-table').outerHTML)
  assert.match(told,/Loud Goose/);assert.doesNotMatch(told,/Mole|Nobody|wizard|lair/)
  await page.locator('dialog.map-table [data-view=close]').click()
  // A closed view gives its painter back, a frame or so later. One that is kept lets this time out.
  await page.waitForFunction(n=>painters.filter(p=>!p.isContextLost()).length===n,look==='painted'?1:0)
  assert.deepEqual(errors,[])
  console.log('painted town passed, '+look)
}finally{await browser.close();await server.close()}
