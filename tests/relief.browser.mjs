import {chromium} from 'playwright'
import {preview} from 'vite'
import assert from 'node:assert/strict'
import {mkdir} from 'node:fs/promises'
const port=Number(process.env.GRIMOIRE_TEST_PORT)||4746
const browser=await chromium.launch({executablePath:process.env.CHROMIUM||undefined})
const server=await preview({preview:{host:'127.0.0.1',port:port,strictPort:true}})
const p=await browser.newPage({viewport:{width:1440,height:910},reducedMotion:'reduce'})
p.setDefaultTimeout(7500)
const errors=[]
p.on('pageerror',err=>errors.push(err.message))
p.on('console',m=>{if(m.type()==='error')errors.push(m.text())})
const el=s=>p.locator(s)
const click=s=>el(s).click()
const ready=()=>el('.atlas-stage canvas[data-ready=true]').first().waitFor()
const tick=()=>p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))))
const count=async()=>{await ready();return Number(await el('.atlas-stage canvas').first().getAttribute('data-count'))}
const capture=async name=>{
  await tick()
  await p.screenshot({path:'screenshots/relief-'+name+'.png'})
}
try{
  await mkdir('screenshots',{recursive:true})
  await p.goto('http://127.0.0.1:'+port+'/')
  await click('nav [data-id=Maps]')
  await click('[data-map="expand"]')
  await ready()
  await click('[data-studio-tool=stamps]')
  const taiga='[data-stamp=relief-taiga-01]'
  // The painted stamps come first, so the drawn ones are found by name or group.
  await el('#stampShelf input[type=search]').fill('taiga')
  await click(taiga)
  await capture('shelf')
  assert.equal(await el('#tool').inputValue(),'motif')
  assert.equal(await el('#placement').inputValue(),'Trail')
  await click('[data-family="Relief/taiga"]')
  assert.equal(await el('.impressions [data-stamp]').count(),8)
  await click('[data-stamp=relief-taiga-04]')
  await click('.stamp-index button')
  await el('#stampPresets').getByText('Dense').click()
  assert.equal(+await el('#spacing').inputValue(),.3)
  await el('#diameter').fill('2')
  const box=await el('.atlas-stage').boundingBox()
  const x=box.x+box.width*.34,y=box.y+box.height*.38
  const drag=async(dx,dy)=>{
    await p.mouse.move(x,y);await p.mouse.down()
    await p.mouse.move(x+dx,y+dy,{steps:10})
    await tick()
    const marks=await el('#trace use').evaluateAll(nodes=>nodes.map(el=>[el.getAttribute('href'),el.getAttribute('transform')]))
    await p.mouse.up()
    await ready()
    return marks
  }
  for(const mode of ['Trail','Line','Brush','Area','Single']){
    await el('#placement').selectOption(mode)
    const marks=await drag(210,130)
    if(mode==='Brush'){
      assert.ok(marks.length>50)
      await capture('band')
    }
    assert.equal(await count(),marks.length)
    if(mode==='Single')assert.equal(marks.length,1)
    else{
      assert.ok(marks.length>5)
      assert.ok(new Set(marks.map(([id])=>id)).size>1)
      assert.ok(marks.every(([,t])=>t.includes('rotate(0)')))
    }
    await click('[data-map=undo]')
    assert.equal(await count(),0)
  }
  await click('[data-studio-tool=paint]')
  await p.getByLabel('Texture list').selectOption('Nature')
  assert.equal(await el('.studio-swatches button').count(),12)
  await click('[data-texture="Wild grass"]')
  await el('#diameter').fill('5')
  await drag(240,110)
  assert.equal(await count(),1)
  await capture('brushes')
  await click('[data-map=undo]')
  await click('[data-map=save]')
  await click('[data-map=wizard]')
  await el('#sceneType').selectOption({label:'Mountain valley'})
  await click('#mapWizard button[type=submit]')
  await p.waitForFunction(()=>document.querySelector('#mapTitle')?.value==='Thornmere')
  assert.ok(await count()>130)
  await click('[data-studio-tool=stamps]')
  await p.mouse.move(10,10)
  await capture('valley')
  await p.reload()
  await click('nav [data-id=Maps]')
  await p.getByText('Map tree',{exact:true}).click()
  await el('.atlas-tree').getByRole('button',{name:'Thornmere',exact:true}).click()
  await p.waitForFunction(()=>document.querySelector('#mapTitle')?.value==='Thornmere')
  assert.ok(await count()>130)
  assert.deepEqual(errors,[])
  console.log('Relief families, live stamp placement, brush, undo, valley and reload passed')
}catch(e){
  console.log(errors.slice(0,3))
  await capture('failure')
  throw e
}finally{
  await browser.close()
  await new Promise(resolve=>server.httpServer.close(resolve))
}
