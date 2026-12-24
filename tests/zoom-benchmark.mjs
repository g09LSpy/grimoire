// Wheel zoom in the real editor with 5,000 marks: time between animation
// frames and time spent in long tasks. Compare two builds on a quiet machine.
// Usage: node tests/zoom-benchmark.mjs <dist> [other dist] [rounds]
// MAP=chart.json measures a map of your own, kept outside the repository, in place of the invented marks.
// AT=x,y points at a place on it, in cells, and DEPTH=900 zooms that far in. It then also times how long each depth takes to
// become sharp, from a cold start.
import {chromium} from 'playwright'
import {preview} from 'vite'
import {readFileSync,writeFileSync} from 'node:fs'
import {resolve} from 'node:path'

const args=process.argv.slice(2)
const rounds=/^\d+$/.test(args.at(-1))?Number(args.pop()):3
const port=Number(process.env.GRIMOIRE_TEST_PORT)||4790
const pick=(list,r)=>Number([...list].sort((a,b)=>a-b)[Math.floor((list.length-1)*r)].toFixed(1))
const maps=p=>p.locator('nav [data-id="Maps"]').first().click()
const ready=p=>p.waitForSelector('.atlas-stage canvas[data-ready="true"]',{timeout:60000})

// Fill the saved map with invented marks, straight in the vault.
async function seed({count,chart}){
  const db=await new Promise(done=>{const r=indexedDB.open('grimoire-dm');r.onsuccess=()=>done(r.result)})
  const store=db.transaction('records','readwrite').objectStore('records')
  const rows=await new Promise(done=>{const r=store.getAll();r.onsuccess=()=>done(r.result)})
  const row=rows.find(r=>r.kind==='Atlas'),kinds=['pine','tree','house','roof','tower','rock']
  let state=17
  const roll=()=>((state=(Math.imul(state,1664525)+1013904223)>>>0)/4294967296)
  row.fields.chart=chart??{...row.fields.chart,cols:120,rows:72,shapes:Array.from({length:count},(_,i)=>({
    id:'m'+i,kind:kinds[i%6],points:[[roll()*120,roll()*72]],size:.5+roll()*.6,angle:roll()*90
  }))}
  store.put(row,row.id)
  await new Promise(done=>{store.transaction.oncomplete=done})
  db.close()
}

async function open(browser,url){
  const p=await browser.newPage({viewport:{width:1920,height:1080},reducedMotion:'reduce',serviceWorkers:'block'})
  await p.goto(url)
  await maps(p);await ready(p)
  await p.locator('[data-map="save"]').click()
  await p.locator('#notice').filter({hasText:'Atlas saved'}).waitFor()
  await p.evaluate(seed,{count:5000,chart:process.env.MAP&&JSON.parse(readFileSync(process.env.MAP,'utf8'))||undefined})
  await p.reload();await maps(p);await ready(p)
  await p.locator('[data-map="expand"]').click();await ready(p)
  return p
}

// Zoom in to about 9x and out again. A trackpad sends a small step for every
// frame. A mouse wheel sends big steps at its own pace, here 20 a second.
async function pointer(p){
  const box=await p.locator('.atlas-overlay').boundingBox()
  if(!process.env.AT)return {x:box.x+box.width*.6,y:box.y+box.height*.4}
  const [x,y]=process.env.AT.split(',').map(Number),{cols,rows}=JSON.parse(readFileSync(process.env.MAP,'utf8'))
  return {x:box.x+box.width*x/cols,y:box.y+box.height*y/rows}
}
// Jump to four times the zoom, again and again, and wait each time until the map is sharp.
async function depths(p,at,most){
  return p.evaluate(async({x,y,most})=>{
    const svg=document.querySelector('.atlas-overlay'),canvas=document.querySelector('.atlas-stage canvas'),out={}
    const next=()=>new Promise(done=>requestAnimationFrame(done))
    const wheel=power=>{for(let left=Math.abs(power);left>1e-9;left-=1)svg.dispatchEvent(new WheelEvent('wheel',{deltaY:-Math.sign(power)*Math.min(1,left)*400,clientX:x,clientY:y,bubbles:true,cancelable:true}))}
    for(let zoom=4;zoom<=most;zoom*=4){
      const start=performance.now()
      wheel(Math.log(4));await next();await next()
      while(canvas.dataset.ready!=='true')await next()
      out[zoom+'x']=Math.round(performance.now()-start)
    }
    wheel(-Math.log(most)-1);await next();await next()
    while(canvas.dataset.ready!=='true')await next()
    return out
  },{...at,most})
}
async function measure(p,input){
  const at=await pointer(p),depth=Number(process.env.DEPTH)||0
  return p.evaluate(async({x,y,input,depth})=>{
    const svg=document.querySelector('.atlas-overlay'),canvas=document.querySelector('.atlas-stage canvas')
    const next=()=>new Promise(done=>requestAnimationFrame(done))
    const first=Number(canvas.dataset.rasters),gaps=[]
    let long=0
    const watch=new PerformanceObserver(list=>{for(const task of list.getEntries())long+=task.duration})
    watch.observe({type:'longtask'})
    let previous=await next()
    const start=previous
    const wheel=deltaY=>svg.dispatchEvent(new WheelEvent('wheel',{deltaY,clientX:x,clientY:y,bubbles:true,cancelable:true}))
    const step=input==='mouse'?110:20,count=depth?2*Math.round(Math.log(depth)/(step*.0025)):input==='mouse'?16:90
    let sent=0
    const turn=()=>{wheel(sent++<count/2?-step:step)}
    const timer=input==='mouse'?setInterval(()=>{if(sent<count)turn()},50):0
    while(sent<count){
      if(!timer)turn()
      const now=await next()
      gaps.push(now-previous);previous=now
    }
    clearInterval(timer)
    const last=performance.now()
    while(canvas.dataset.ready!=='true')await next()
    const settled=performance.now()-last
    await new Promise(done=>setTimeout(done,100))
    watch.disconnect()
    return {gaps,long,settled,total:previous-start,tiles:Number(canvas.dataset.rasters)-first}
  },{...at,input,depth})
}

const browser=await chromium.launch({executablePath:process.env.CHROMIUM||undefined}),servers=[],pages=[]
try{
  for(const [i,dir] of args.entries()){
    servers.push(await preview({logLevel:'error',build:{outDir:resolve(dir)},preview:{host:'127.0.0.1',port:port+i,strictPort:true}}))
    pages.push(await open(browser,'http://127.0.0.1:'+(port+i)+'/'))
  }
  if(process.env.DEPTH)for(const [i,p] of pages.entries()){
    await p.bringToFront()
    console.log('sharp after, ms',args[i],await depths(p,await pointer(p),Number(process.env.DEPTH)))
  }
  for(const input of ['trackpad','mouse']){
    const samples=args.map(()=>[])
    for(let round=0;round<=rounds;round++)for(const [i,p] of pages.entries()){
      await p.bringToFront()
      if(process.env.PROFILE&&round===1){
        const client=await p.context().newCDPSession(p)
        await client.send('Profiler.enable');await client.send('Profiler.start')
        await measure(p,input)
        writeFileSync(process.env.PROFILE+i+'.cpuprofile',JSON.stringify((await client.send('Profiler.stop')).profile))
      }
      const sample=await measure(p,input)
      // The first round warms up caches and the compiler.
      if(round)samples[i].push(sample)
    }
    for(const [i,list] of samples.entries()){
      const gaps=list.flatMap(s=>s.gaps),mean=key=>Math.round(list.reduce((n,s)=>n+s[key],0)/list.length)
      console.log(input,args[i],{fps:Number((1000*gaps.length/gaps.reduce((a,b)=>a+b)).toFixed(1)),medianMs:pick(gaps,.5),p95Ms:pick(gaps,.95),
        worstMs:pick(gaps,1),longTaskMs:mean('long'),tilesDrawn:mean('tiles'),settleMs:mean('settled'),frames:gaps.length})
    }
  }
}finally{
  await browser.close()
  for(const s of servers)await s.close()
}
