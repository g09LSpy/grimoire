// Run separately from the CPU-only benchmark. Chromium timing includes frame
// delivery and actual canvas compositing. This is a renderer probe, not editor FPS.
import {chromium} from 'playwright'
import {createServer} from 'vite'
import assert from 'node:assert/strict'
const port=Number(process.env.GRIMOIRE_TEST_PORT)||4719
const browser=await chromium.launch({executablePath:process.env.CHROMIUM || undefined})
const server=await createServer({server:{host:'127.0.0.1',port:port,strictPort:true,hmr:false},publicDir:false})
try{
  await server.listen()
  const page=await browser.newPage({viewport:{width:1920,height:1080}})
  await page.goto('http://127.0.0.1:'+port+'/src/features/maps/canvas.ts')
  await page.setContent('<style>body{margin:0}main{position:relative;width:1600px;height:900px;overflow:hidden}</style><main></main>')
  for(const count of [5000,20000]){
    const sample=await page.evaluate(async count=>{
      const {surface}=await import('/src/features/maps/canvas.ts')
      const {blank}=await import('/src/features/maps/model.ts')
      const stage=document.querySelector('main')
      stage.replaceChildren()
      const view=surface(stage),canvas=stage.querySelector('canvas')
      let state=17
      const roll=()=>((state=(Math.imul(state,1664525)+1013904223)>>>0)/4294967296)
      const scene={...blank(),cols:112,rows:63,shapes:Array.from({length:count},(_,i)=>({
        id:String(i),kind:['pine','tree','house','roof','tower','rock'][i%6],
        points:[[23+roll()*66,13+roll()*37]],size:.34+roll()*.35,angle:roll()*90
      }))}
      const next=()=>new Promise(resolve=>requestAnimationFrame(resolve))
      const wait=async()=>{
        for(let i=0;i<500;i++){
          if(canvas.dataset.ready==='true')return
          if(canvas.dataset.ready==='error')break
          await next()
        }
        throw Error('Tiles did not decode')
      }
      const draw=(x,id)=>view.draw(scene,[x,9,x+80,54],'#ead392',1,id,true)
      const start=performance.now()
      draw(16,'open')
      await wait()
      const cold=performance.now()-start
      const initial=Number(canvas.dataset.rasters)
      scene.shapes=scene.shapes.concat({id:'extra',kind:'tower',points:[[60,33]]})
      const changeStart=performance.now()
      draw(16,'add')
      await wait()
      const edit=performance.now()-changeStart,dirty=Number(canvas.dataset.rasters)-initial
      const frames=[],work=[]
      let previous=await next()
      for(let i=0;i<150;i++){
        const start=performance.now()
        draw(16+4*Math.sin(i/10),'add')
        const elapsed=performance.now()-start
        const timestamp=await next()
        if(i>=30){frames.push(timestamp-previous);work.push(elapsed)}
        previous=timestamp
      }
      const p=(a,r)=>Number(a.sort((a,b)=>a-b)[Math.floor((a.length-1)*r)].toFixed(2))
      return {count,initial,dirty,coldMs:Math.round(cold),editMs:Math.round(edit),
        frameMedianMs:p(frames,.5),frameP95Ms:p(frames,.95),drawP95Ms:p(work,.95),
        jsHeapMiB:Math.round(performance.memory.usedJSHeapSize/1048576)}
    },count)
    console.log(browser.version(),sample)
    assert.ok(sample.initial>1&&sample.dirty>0&&sample.dirty<sample.initial)
  }
}finally{
  await server.close()
  await browser.close()
}
