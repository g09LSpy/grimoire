// A set of linked maps in one file: open it, follow the links by clicking, save it again, and zoom without empty frames.
import {chromium} from 'playwright'
import {preview} from 'vite'
import assert from 'node:assert/strict'
import {readFileSync,mkdtempSync,rmSync,writeFileSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {packSet,unpackMaps} from '../src/features/maps/bundle.ts'
import {blank} from '../src/features/maps/model.ts'

const at=(id,x,y,more={})=>({id,kind:'city',points:[[x,y]],size:3,label:id,...more})
const ring=Array.from({length:700},(_,i)=>{const a=i*Math.PI/350,r=8+Math.sin(9*a)+.4*Math.sin(61*a);return [20+1.6*r*Math.cos(a),12+r*Math.sin(a)]})
const set=[
  {id:'w',title:'Testworld',chart:{...blank('World'),coastline:true,shapes:[{id:'land',kind:'land',points:ring},
    ...Array.from({length:400},(_,i)=>({id:'t'+i,kind:'tree',points:[[8+i*7.3%24,6+i*3.1%12]],size:.5})),at('Landfall',20,12,{link:'c'})]}},
  {id:'c',title:'Landfall',chart:{...blank('Country','w'),shapes:[at('Harbour',12,9,{link:'t'})]}},
  {id:'t',title:'Harbour',chart:{...blank('City','c'),shapes:[at('Well',20,12)]}}
]
const port=Number(process.env.GRIMOIRE_TEST_PORT)||4761,folder=mkdtempSync(join(tmpdir(),'grimoire-set-')),file=join(folder,'invented.grimoiremaps')
const browser=await chromium.launch({executablePath:process.env.CHROMIUM||undefined})
const server=await preview({preview:{host:'127.0.0.1',port,strictPort:true}}),errors=[]
try{
  writeFileSync(file,Buffer.from(await (await packSet(set)).arrayBuffer()))
  const p=await (await browser.newContext({reducedMotion:'reduce',viewport:{width:1500,height:950},acceptDownloads:true})).newPage()
  p.setDefaultTimeout(15000)
  p.on('pageerror',e=>errors.push(e.message))
  p.on('console',m=>{if(m.type()==='error')errors.push(m.text())})
  p.on('dialog',d=>d.accept())
  await p.goto('http://127.0.0.1:'+port+'/')
  await p.locator('nav [data-id=Maps]').waitFor({state:'attached'})
  await p.evaluate(()=>document.querySelector('nav [data-id=Maps]').click())
  const canvas=p.locator('.atlas-stage canvas[data-ready=true]').first()
  await canvas.waitFor()
  const title=name=>p.waitForFunction(name=>document.querySelector('#mapTitle')?.value===name&&document.querySelector('.atlas-stage canvas[data-ready=true]'),name)
  const press=async(x,y)=>{
    const b=await canvas.boundingBox()
    await p.mouse.click(b.x+b.width*x/40,b.y+b.height*y/24)
  }
  await p.locator('#bundleFile').setInputFiles(file)
  await title('Testworld')
  assert.equal(await p.locator('[data-chart]').count()>=3,true,'all maps are in the list')

  // Zooming keeps a picture on screen at every step, and ends sharp.
  const blanks=await p.evaluate(async()=>{
    const svg=document.querySelector('.atlas-overlay'),cv=document.querySelector('.atlas-stage canvas'),b=svg.getBoundingClientRect()
    let blank=0
    for(let i=0;i<60;i++){
      svg.dispatchEvent(new WheelEvent('wheel',{deltaY:i<30?-60:60,clientX:b.x+b.width/2,clientY:b.y+b.height/2,bubbles:true,cancelable:true}))
      await new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done)))
      const [,,,alpha]=cv.getContext('2d').getImageData(cv.width>>1,cv.height>>1,1,1).data,[,,,side]=cv.getContext('2d').getImageData(9,9,1,1).data
      if(!alpha||!side)blank++
    }
    return blank
  })
  assert.equal(blanks,0)
  await p.locator('[data-map=fit]').first().evaluate(b=>b.click())
  await p.waitForFunction(()=>document.querySelector('#zoom').textContent==='100%'&&document.querySelector('.atlas-stage canvas[data-ready=true]'))

  await press(20,12);await title('Landfall')
  await press(12,9);await title('Harbour')

  await p.locator('[data-chart]').filter({hasText:'Testworld'}).first().evaluate(b=>b.click())
  await title('Testworld')
  const [saved]=await Promise.all([p.waitForEvent('download'),p.locator('[data-map=bundleSet]').evaluate(b=>b.click())])
  assert.match(saved.suggestedFilename(),/\.grimoiremaps$/)
  const back=await unpackMaps(new Blob([readFileSync(await saved.path())]))
  assert.deepEqual(back.map(m=>m.title),['Testworld','Landfall','Harbour'])
  assert.equal(back[0].chart.shapes.find(s=>s.label==='Landfall').link,back[1].id)
  assert.equal(back[1].chart.shapes[0].link,back[2].id)
  assert.deepEqual(errors,[])
}finally{
  await browser.close();await server.close();rmSync(folder,{recursive:true,force:true})
}
