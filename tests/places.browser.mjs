// Finding a place on another map, and the list of broken links and missing stamps. On the laptop and on a phone.
import {chromium} from 'playwright'
import {preview} from 'vite'
import assert from 'node:assert/strict'
import {packSet} from '../src/features/maps/bundle.ts'
import {emptyPlan} from '../src/features/maps/city/plan.ts'
import {blank} from '../src/features/maps/model.ts'

const city={...emptyPlan(),houses:[{id:'h1',name:'The Test Bakery',info:'Smells of ink',b:[[30,16,.3,.4,0,16,0]]}]}
const file={name:'invented.grimoiremaps',mimeType:'application/zip',buffer:Buffer.from(await (await packSet([
  {id:'l',title:'Testland',chart:{...blank('Country'),shapes:[{id:'t1',kind:'city',points:[[8,6]],size:2,label:'Testford',link:'t'},{id:'art',kind:'motif',asset:'mill-01',art:'nothing-9',points:[[20,12]]}]}},
  {id:'t',title:'Testford',chart:{...blank('City','l'),floors:[0,1],city,shapes:[{id:'lamp',kind:'pin',points:[[6,18]],floor:1,label:'Attic lamp'},{id:'up',kind:'stairs',points:[[6,8]],destinationFloor:4}]}}
])).arrayBuffer())}
const port=Number(process.env.GRIMOIRE_TEST_PORT)||4768,errors=[]
const browser=await chromium.launch({executablePath:process.env.CHROMIUM||undefined}),server=await preview({preview:{host:'127.0.0.1',port,strictPort:true}})
async function start(options,input){
  const p=await (await browser.newContext({reducedMotion:'reduce',serviceWorkers:'block',...options})).newPage()
  p.setDefaultTimeout(15000);p.on('pageerror',e=>errors.push(e.message))
  await p.goto('http://127.0.0.1:'+port+'/');await p.locator('nav [data-id=Maps]').waitFor({state:'attached'})
  await p.evaluate(()=>document.querySelector('nav [data-id=Maps]').click())
  await p.locator(input).first().setInputFiles(file)
  return p
}
const centre=(p)=>p.locator('#atlas .atlas-overlay').evaluate(s=>{const v=s.viewBox.baseVal;return [v.x+v.width/2,v.y+v.height/2,v.width]})
try{
  {
    const p=await start({viewport:{width:1440,height:1000}},'#bundleFile'),title=n=>p.waitForFunction(n=>document.querySelector('#mapTitle')?.value===n,n)
    const find=async q=>{await p.locator('.atlas-stage').focus();await p.keyboard.press('Control+k');await p.locator('dialog[open] input[type=search]').fill(q)}
    await title('Testland')
    await find('bakery');assert.equal(await p.locator('dialog[open] [role=group] button').first().textContent(),'Place · The Test Bakery · on Testford')
    await p.keyboard.press('Enter');await title('Testford')
    await p.locator('.town-card').getByText('Smells of ink').waitFor()
    const [x,y,w]=await centre(p);assert.ok(Math.hypot(x-30,y-16)<2&&w<30,'the house is in view, not '+[x,y,w])
    assert.match(await p.locator('.studio-state').textContent(),/No changes/)
    // On another floor of this map.
    await find('attic');await p.keyboard.press('Enter')
    await p.waitForFunction(()=>document.querySelector('#floor').value==='1');assert.match(await p.locator('#selection').textContent(),/pin/i)
    // Unsaved work stays, and the place is not kept for later.
    await p.locator('#mapTitle').evaluate(i=>{i.value='Mine';i.dispatchEvent(new Event('input',{bubbles:true}))})
    await find('Testford on');const other=p.locator('dialog[open] [role=group] button').filter({hasText:'on Testland'})
    await other.first().click();assert.equal(await p.locator('#mapTitle').inputValue(),'Mine')
    await p.locator('[data-map=save]').first().evaluate(b=>b.click());await p.waitForFunction(()=>/No changes/.test(document.querySelector('.studio-state')?.textContent??''))
    // The list, and the way to what is wrong on the other map.
    await p.locator('[data-map=checkMaps]').evaluate(b=>b.click())
    const list=p.locator('dialog[aria-label="Links and stamps"]')
    assert.match((await list.locator('[data-fault]').allTextContents()).join(' | '),/nothing-9.*floor 4|floor 4.*nothing-9/)
    await list.locator('[data-fault]').filter({hasText:'nothing-9'}).click();await title('Testland')
    await p.locator('#selection').getByText(/mill|motif/i).first().waitFor()
  }
  {
    const p=await start({viewport:{width:384,height:832},isMobile:true,hasTouch:true,userAgent:'Mozilla/5.0 (Linux; Android 16) AppleWebKit/537.36 Chrome/141.0 Mobile Safari/537.36'},'[data-open]')
    const title=n=>p.waitForFunction(n=>document.querySelector('.map-list>summary')?.textContent===n,n)
    await title('Testland');await p.locator('.map-list>summary').tap();await p.locator('[data-find]').fill('bakery')
    await p.locator('[data-found] button').tap();await title('Testford')
    await p.locator('.map-card').getByText('Smells of ink').waitFor()
    await p.locator('.map-list>summary').tap();await p.locator('[data-find]').fill('attic');await p.locator('[data-found] button').tap()
    await p.locator('.map-card').getByText('Attic lamp').waitFor();assert.equal(await p.locator('[data-floor]').inputValue(),'1')
    await p.getByRole('button',{name:'↑ Testland'}).tap();await title('Testland')
  }
  assert.deepEqual(errors,[])
  console.log('PASS finding places and the list of what is broken')
}finally{await browser.close();server.httpServer.close()}
process.exit(0)
