// CPU regression probe. No display, SVG decoder or GPU rasterization is timed.
import {performance} from 'node:perf_hooks'
import assert from 'node:assert/strict'
import {surface} from '../src/features/maps/canvas.ts'
import {blank} from '../src/features/maps/model.ts'
import {makeIndex} from '../src/features/maps/geometry.ts'

let requests=0
const ctx=new Proxy({}, {get:()=>noop})
function noop(){}
globalThis.document={createElement:()=>({getContext:()=>ctx,style:{},dataset:{},setAttribute:noop})}
globalThis.window={devicePixelRatio:1}
globalThis.ResizeObserver=class{observe(){}}
globalThis.Image=class{async decode(){requests++}}
const percentile=(a,p)=>+a.slice().sort((x,y)=>x-y)[Math.floor((a.length-1)*p)].toFixed(3)

async function benchmark(count,width,height){
  const stage={clientWidth:width,clientHeight:height,prepend(c){this.canvas=c},querySelector:()=>null}
  const engine=surface(stage)
  let state=17
  const rng=()=>((state=Math.imul(state,1664525)+1013904223>>>0)/4294967296)
  const chart={...blank(),cols:120,rows:72,shapes:Array.from({length:count},(_,i)=>({
    kind:['pine','tree','house','roof','tower','rock'][i%6],id:String(i),
    points:[[rng()*120,rng()*72]],size:.5+rng()*.6,angle:rng()*90
  }))}
  const idx=makeIndex(chart.shapes)
  const elapsed=async(scene,box,key)=>{
    const t=performance.now()
    engine.draw(scene,box,'#ead392',1,key)
    await new Promise(resolve=>setImmediate(resolve))
    assert.equal(stage.canvas.dataset.ready,'true')
    return performance.now()-t
  }
  const cold=[]
  for(let i=0;i<5;i++)cold.push(await elapsed(chart,[0,0,120,72],'new-'+i))
  const warm=[],pick=[],query=[]
  for(let i=0;i<210;i++){
    const x=24+Math.sin(i/30)*12
    const rect=[x,12,x+72,55.2]
    let start=performance.now()
    const visible=idx(rect,1)
    const q=performance.now()-start
    assert.ok(visible.length<count&&visible.length>0)
    const d=await elapsed(chart,rect,'pan')
    start=performance.now()
    for(let n=0;n<10;n++)engine.pick([x+n*6,20+n*2],()=>true)
    if(i>=30){pick.push((performance.now()-start)/10);warm.push(d);query.push(q)}
  }
  const before=requests
  for(let i=0;i<6;i++)await elapsed({...chart,shapes:chart.shapes.slice()},[24,12,96,55.2],'pan')
  const refreshedTiles=requests-before
  assert.equal(refreshedTiles,0,'An equivalent culling result should reuse cached pixels')
  const marker={id:'probe',kind:'tower',points:[[60,33]]}
  await elapsed({...chart,shapes:[...chart.shapes,marker]},[24,12,96,55.2],'pan')
  assert.ok(requests>before,'A newly visible mark must invalidate its tiles')
  assert.equal(engine.pick([60,33],()=>true),'probe')
  console.log({count,width,height,coldMedianMs:percentile(cold,.5),cachedPanP95Ms:percentile(warm,.95),
    pickP95Ms:percentile(pick,.95),queryP95Ms:percentile(query,.95),refreshedTiles})
}
console.log('Node CPU only, mock canvas and image decoder. Timing excludes native rendering and display.')
await benchmark(1500,900,540)
await benchmark(5000,1600,960)
