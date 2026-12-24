// Maps on a phone: they can be opened, zoomed, followed and shown, and not changed.
import {chromium} from 'playwright'
import {preview} from 'vite'
import assert from 'node:assert/strict'
import {mkdirSync} from 'node:fs'
import {pack,packSet} from '../src/features/maps/bundle.ts'
import {blank} from '../src/features/maps/model.ts'

const city=(id,x,y,more={})=>({id,kind:'city',points:[[x,y]],size:2,label:id,...more})
const set=[
  {id:'w',title:'Testworld',chart:{...blank('World'),shapes:[{id:'land',kind:'land',points:[[4,3],[36,3],[36,21],[4,21]]},
    city('Landfall',12,8,{link:'c',note:'The mayor lies'}),city('Hidden keep',28,8,{dm:true}),city('Emberton',20,17,{description:'A quiet port'})]}},
  {id:'c',title:'Landfall',chart:{...blank('City','w'),floors:[0,1],shapes:[{id:'yard',kind:'room',points:[[4,4],[36,20]]},
    {id:'steps',kind:'stairs',floor:0,destinationFloor:1,points:[[20,12]],size:2},{id:'roof',kind:'roof',points:[[30,8]],size:2},
    {id:'mist',kind:'fog',points:[[4,4],[20,20]]}]}},
  // Fog over all of it, a mark on the edge that sticks out, and a hole that belongs to a closer look.
  {id:'v',title:'Veiled',chart:{...blank('City','w'),shapes:[{id:'floor',kind:'land',points:[[0,0],[40,0],[40,24],[0,24]]},
    {id:'edge',kind:'temple',points:[[20,24]],size:3,label:'Hidden shrine'},{id:'whisper',kind:'secret',points:[[20,12]],size:2,label:'Whisper'},
    {id:'dark',kind:'fog',points:[[-3,-3],[45,30]]},{id:'hole',kind:'reveal',points:[[5,5],[9,9]],reveal:4}]}}
]
// 5,000 marks, as in the target for smooth maps.
let roll=17
const next=()=>((roll=(Math.imul(roll,1664525)+1013904223)>>>0)/4294967296),kinds=['pine','tree','house','tower','rock']
const big={...blank('World'),cols:120,rows:72,shapes:[{id:'land',kind:'land',points:[[4,4],[116,4],[116,68],[4,68]]},
  ...Array.from({length:5000},(_,i)=>({id:'m'+i,kind:kinds[i%5],points:[[next()*120,next()*72]],size:.5+next()*.6}))]}
const bytes=async(blob,name)=>({name,mimeType:'application/zip',buffer:Buffer.from(await blob.arrayBuffer())})

const port=Number(process.env.GRIMOIRE_TEST_PORT)||4762,errors=[],shots=process.env.GRIMOIRE_SHOTS
const browser=await chromium.launch({executablePath:process.env.CHROMIUM||undefined})
const server=await preview({preview:{host:'127.0.0.1',port,strictPort:true}})
try{
  const context=await browser.newContext({viewport:{width:384,height:832},deviceScaleFactor:2.8125,isMobile:true,hasTouch:true,reducedMotion:'reduce',serviceWorkers:'block',
    userAgent:'Mozilla/5.0 (Linux; Android 16; SM-S938B) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/141.0 Mobile Safari/537.36'})
  const p=await context.newPage()
  p.setDefaultTimeout(20000)
  p.on('pageerror',e=>errors.push(e.message))
  p.on('console',m=>{if(m.type()==='error')errors.push(m.text())})
  const shot=async name=>{if(shots){mkdirSync(shots,{recursive:true});await p.screenshot({path:shots+'/viewer-'+name+'.png'})}}
  await p.goto('http://127.0.0.1:'+port+'/')
  await p.locator('nav [data-id=Maps]').waitFor({state:'attached'})
  await p.evaluate(()=>document.querySelector('nav [data-id=Maps]').click())
  await p.locator('.map-empty').waitFor()
  await shot('empty')
  const ready=()=>p.locator('#atlas .atlas-stage canvas[data-ready=true]').waitFor()
  const title=name=>p.waitForFunction(name=>document.querySelector('.map-list>summary')?.textContent===name&&document.querySelector('#atlas canvas[data-ready=true]'),name)
  await p.locator('[data-open]').setInputFiles(await bytes(await packSet(set),'invented.grimoiremaps'))
  await title('Testworld')

  // None of the tools of the editor, and no way to a new map.
  assert.equal(await p.locator('#atlas :is([data-map],#tool,.atlas-tools,textarea)').count(),0)
  assert.equal(await p.locator('[data-action=classic]').count(),0)
  assert.equal(await p.locator('[data-action=new][data-id=Atlas]').count(),0)
  assert.equal(await p.locator('[data-action=new][data-id=Places]').count(),1)

  // The view fills the phone, though the map is wide.
  const room=await p.locator('.atlas-stage').boundingBox()
  assert.ok(room.height>420,'the map has the height of the phone: '+room.height)
  const box=()=>p.locator('#atlas .atlas-overlay').evaluate(s=>{const b=s.viewBox.baseVal;return [b.x,b.y,b.width,b.height]})
  const at=async(x,y)=>{const [l,t,w,h]=await box(),b=await p.locator('#atlas .atlas-overlay').boundingBox();return [b.x+(x-l)/w*b.width,b.y+(y-t)/h*b.height]}
  const tap=async(x,y)=>{await p.waitForTimeout(320);await p.touchscreen.tap(...await at(x,y))}
  const [l,t,w,h]=await box()
  assert.ok(l===0&&w===40&&t<0&&h>24,'the whole map is in view')
  await shot('map')

  // Two fingers zoom around the place between them, one moves the map. A drag is no tap.
  const cdp=await context.newCDPSession(p)
  const touch=(type,...points)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints:points.map(([x,y],id)=>({x,y,id}))})
  const [fx,fy]=await at(18,12)
  await touch('touchStart',[fx-20,fy],[fx+20,fy])
  for(let i=1;i<=10;i++)await touch('touchMove',[fx-20-i*4,fy],[fx+20+i*4,fy])
  await touch('touchEnd')
  await ready()
  const zoomed=await box(),[zx,zy]=await at(18,12)
  assert.ok(Math.abs(zoomed[2]-40/3)<.6,'three times closer: '+zoomed)
  assert.ok(Math.hypot(zx-fx,zy-fy)<12,'the place under the fingers stays there: '+[zx-fx,zy-fy])
  await touch('touchStart',[200,400]);for(let i=1;i<=8;i++)await touch('touchMove',[200-i*10,400]);await touch('touchEnd')
  const moved=await box()
  assert.ok(moved[0]>zoomed[0]+1&&Math.abs(moved[2]-zoomed[2])<1e-9)
  assert.equal(await p.locator('.map-card').isVisible(),false)
  await p.locator('#atlas [data-view=fit]').click()
  await ready()

  // A tap tells about a mark and leads to its map. Up goes back.
  await tap(12,8)
  await p.locator('.map-card').filter({hasText:'The mayor lies'}).waitFor()
  await shot('card')
  await p.locator('.map-card [data-view=map]').click()
  await title('Landfall')
  await tap(20,12)
  await p.locator('.map-card [data-view=floor]').click()
  assert.equal(await p.locator('[data-floor]').inputValue(),'1')
  await p.locator('[data-floor]').selectOption('0')
  await p.locator('#atlas .atlas-bar>[data-view=map]').first().click()
  await title('Testworld')
  await tap(28,8)
  await p.locator('.map-card').filter({hasText:'DM only'}).waitFor()

  // The players do not see what is private, and zoom in as well.
  await p.locator('#atlas [data-view=table]').click()
  const table=p.locator('.map-table')
  await table.locator('canvas[data-ready=true]').waitFor()
  assert.equal(await table.locator('canvas').getAttribute('data-count'),'3','land and two public towns')
  assert.doesNotMatch(await table.textContent(),/mayor|Hidden/)
  await table.locator('[data-view=in]').click()
  await table.locator('output').filter({hasText:'150%'}).waitFor()
  await shot('players')
  await table.locator('[data-view=close]').click()
  await table.waitFor({state:'detached'})

  // Fog hides everything under it.
  await p.locator('.map-list>summary').click()
  await shot('list')
  await p.locator('.map-list [data-view=map]').filter({hasText:'Landfall'}).click()
  await title('Landfall')
  await p.locator('#atlas [data-view=table]').click()
  await table.locator('canvas[data-ready=true]').waitFor()
  const colours=await table.locator('canvas').evaluate(c=>{
    const x=c.getContext('2d'),mid=c.height/2,part=(from,to)=>new Set(Array.from({length:40},(_,i)=>x.getImageData(Math.round(c.width*(from+(to-from)*i/40)),Math.round(mid),1,1).data.join())).size
    return [part(.15,.45),part(.55,.85)]
  })
  assert.equal(colours[0],1,'one even fog: '+colours)
  await shot('fog')
  // The Back button of the phone closes this view, not the chapter.
  await p.goBack()
  await table.waitFor({state:'detached'})
  assert.match(p.url(),/#\/maps$/)

  // Not beside the map either, and a hole that is made for a closer look stays shut.
  await p.locator('.map-list>summary').click()
  await p.locator('.map-list [data-view=map]').filter({hasText:'Veiled'}).click()
  await title('Veiled')
  await tap(20,12)
  await p.locator('.map-card').filter({hasText:'Whisper'}).filter({hasText:'DM only'}).waitFor()
  await p.locator('#atlas [data-view=table]').click()
  await table.locator('canvas[data-ready=true]').waitFor()
  const seen=await table.locator('canvas').evaluate(c=>{
    const {data}=c.getContext('2d').getImageData(0,0,c.width,c.height),top=c.height/2-c.width*12/40,colours=new Set()
    let outside=0
    for(let y=0;y<c.height;y++)for(let x=0;x<c.width;x++){
      const i=(y*c.width+x)*4,out=y<top-2||y>c.height-top+2
      if(out)outside+=data[i+3]>0
      else if(y>top+4&&y<c.height-top-4)colours.add(data.slice(i,i+3).join())
    }
    return {outside,colours:colours.size}
  })
  assert.deepEqual(seen,{outside:0,colours:1})
  await table.locator('[data-view=close]').click()
  await table.waitFor({state:'detached'})

  // A tap low on the screen opens the card, and does not press the button that comes up under the finger.
  await p.locator('.map-list>summary').click()
  await p.locator('.map-list [data-view=map]').filter({hasText:'Testworld'}).click()
  await title('Testworld')
  const [nx,ny]=await at(12,8)
  await p.locator('#atlas .atlas-stage').evaluate((s,[x,y])=>{for(let i=0;i<4;i++)s.dispatchEvent(new WheelEvent('wheel',{deltaY:-200,clientX:x,clientY:y,bubbles:true,cancelable:true}))},[nx,ny])
  await ready()
  for(let i=0;i<40&&(await box())[2]>6;i++)await p.waitForTimeout(50)
  const low=await p.locator('.atlas-stage').boundingBox(),[mx,my]=await at(12,8),bottom=low.y+low.height-45
  await touch('touchStart',[mx,my]);for(let i=1;i<=10;i++)await touch('touchMove',[mx,my+(bottom-my)*i/10]);await touch('touchEnd')
  // The map follows in the next frame.
  for(let i=0;i<40&&(await at(12,8))[1]<bottom-20;i++)await p.waitForTimeout(50)
  assert.ok((await at(12,8))[1]>low.y+low.height*.75,'the mark is low on the screen')
  await tap(12,8)
  await p.locator('.map-card').filter({hasText:'The mayor lies'}).waitFor()
  await p.waitForTimeout(400)
  assert.equal(await p.locator('.map-list>summary').textContent(),'Testworld')

  // Opened again while zoomed in, a quick move uncovers no bare paper.
  await p.locator('.map-card [data-view=shut]').click()
  await p.locator('.map-list>summary').click()
  await p.locator('.map-list [data-view=map]').filter({hasText:'Veiled'}).click()
  await title('Veiled')
  await p.locator('.map-list>summary').click()
  await p.locator('.map-list [data-view=map]').filter({hasText:'Testworld'}).click()
  await title('Testworld')
  await p.waitForTimeout(600)
  const bare=await p.evaluate(async()=>{
    const stage=document.querySelector('#atlas .atlas-stage'),cv=stage.querySelector('canvas'),b=stage.getBoundingClientRect(),x=b.x+b.width-10,y=b.y+b.height/2
    const send=(type,dx)=>stage.dispatchEvent(new PointerEvent(type,{pointerId:9,clientX:x+dx,clientY:y,bubbles:true})),capture=stage.setPointerCapture
    stage.setPointerCapture=()=>{}
    let bare=0
    send('pointerdown',0)
    for(let i=1;i<=40;i++){
      send('pointermove',-i*8);await new Promise(requestAnimationFrame)
      if(!cv.getContext('2d').getImageData(cv.width-6,cv.height>>1,1,1).data[3])bare++
    }
    send('pointerup',-320);stage.setPointerCapture=capture
    return bare
  })
  assert.equal(bare,0)

  // Nothing was changed by looking.
  const stored=await p.evaluate(async()=>{
    const db=await new Promise(done=>{const r=indexedDB.open('grimoire-dm');r.onsuccess=()=>done(r.result)})
    const rows=await new Promise(done=>{const r=db.transaction('records').objectStore('records').getAll();r.onsuccess=()=>done(r.result)})
    return rows.filter(r=>r.kind==='Atlas').map(r=>[r.title,r.revision,r.fields.chart.shapes.length,r.fields.chart.floor??0,!!r.fields.chart.hideRoofs])
  })
  assert.deepEqual(stored.sort(),[['Landfall',1,4,0,false],['Testworld',1,4,0,false],['Veiled',1,5,0,false]])
  await p.locator('.map-list>summary').click()
  await p.locator('.map-list [data-view=record]').click()
  await p.locator('#modal').waitFor()
  assert.equal(await p.locator('#modal [data-action=classic]').count(),0)
  await p.keyboard.press('Escape')

  // A big map on a processor four times slower: a pinch keeps up, and never shows bare paper.
  await p.locator('.map-list').evaluate(d=>{d.open=true})
  await p.locator('[data-open]').setInputFiles(await bytes(await pack(big),'Bigworld.grimoiremap'))
  await title('Bigworld')
  await cdp.send('Emulation.setCPUThrottlingRate',{rate:4})
  const {frames,blank}=await p.evaluate(async()=>{
    const stage=document.querySelector('#atlas .atlas-stage'),cv=stage.querySelector('canvas'),b=stage.getBoundingClientRect(),x=b.x+b.width/2,y=b.y+b.height/2
    const send=(type,id,dx)=>stage.dispatchEvent(new PointerEvent(type,{pointerId:id,clientX:x+dx,clientY:y,bubbles:true}))
    stage.setPointerCapture=()=>{}
    const frames=[];let blank=0,last=performance.now()
    send('pointerdown',1,-30);send('pointerdown',2,30)
    for(let i=0;i<120;i++){
      const d=30+(i<60?i:120-i)*2.4
      send('pointermove',1,-d);send('pointermove',2,d)
      await new Promise(requestAnimationFrame)
      const now=performance.now();frames.push(now-last);last=now
      if(i%10===5&&!cv.getContext('2d').getImageData(cv.width>>1,cv.height>>1,1,1).data[3])blank++
    }
    send('pointerup',1,-30);send('pointerup',2,30)
    return {frames,blank}
  })
  frames.sort((a,b)=>a-b)
  const [middle,slow]=[.5,.95].map(r=>Math.round(frames[Math.floor(frames.length*r)]))
  console.log('5,000 marks, 4× slower: frame '+middle+' ms, slowest 5% from '+slow+' ms, longest '+Math.round(frames.at(-1))+' ms')
  assert.equal(blank,0)
  // A machine without a graphics card needs some 60 ms for any frame here. Drawing the map afresh in between took over a second.
  assert.ok(slow<=800,'the slowest frames take '+slow+' ms')
  await ready()
  await shot('big')
  assert.deepEqual(errors,[])
}finally{await browser.close();await server.close()}
