// node tests/atlas-scene.mjs [output.svg] — deterministic render fixture. No vault access.
import assert from 'node:assert/strict'
import {writeFileSync} from 'node:fs'
import {settlement} from '../src/data/settlement.ts'
import {blank,chartOf} from '../src/features/maps/model.ts'
import {render} from '../src/features/maps/render.ts'

export function harbour(){
  const chart={...blank('City'),cols:42,rows:28,background:'#c5c37c',
    sheets:[{id:'quay',name:'Town'},{id:'watch',name:'Watch',hidden:true}]}
  const put=(kind,points,opts={})=>chart.shapes.push({id:'atlas-'+chart.shapes.length,kind,points,...opts})
  put('paint',[[0,9],[42,9]],{weight:22,texture:'Meadow',color:'#b6b974',opacity:.34})
  put('paint',[[0,24],[42,24]],{weight:8,texture:'Water',color:'#32707b'})
  let state=109
  const random=()=>((state=(Math.imul(state,1664525)+1013904223)>>>0)/4294967296)
  for(let i=0;i<630;i++){
    const x=random()*42,y=random()*19.4
    if(Math.hypot((x-21)/18.6,(y-11.4)/10.3)<1.07||Math.abs(y-11.4)<.9||
       (x<10&&y<4)||(Math.hypot(x-38,y-18)<2.1))continue
    put(random()<.44?'pine':'tree',[[x,y]],{angle:random()*360,size:.55+random()*.85})
  }
  const town=settlement('Amberfleet','Harbour')
  const titles=town.filter(s=>s.kind==='label').map(s=>s.points[0])
  for(const s of town){
    // Leave room for place names when printing at the native scale.
    const [u,v]=s.points[0]
    if(['roof','tree','pine','shrine','temple'].includes(s.kind)&&
      titles.some(([x,y])=>Math.abs(x-u)<2.33&&Math.abs(y-.15-v)<.64))continue
    chart.shapes.push({...s,layer:'quay',points:s.points.map(([x,y])=>[x+21,y+14])})
  }
  put('lighthouse',[[38,17.9]],{layer:'quay',size:2.75})
  put('label',[[4.9,2.1]],{label:'Amberfleet',size:2.95,color:'#423229'})
  put('label',[[4.9,3.2]],{label:'THE   OUTER   HARBOUR',size:1.04})
  put('label',[[0,0]],{label:'hidden watch',layer:'watch'})
  put('pin',[[38,17.9]],{label:'private watch',dm:true})
  return chartOf({fields:{chart}},[])
}

const svg=render(harbour(),false)
assert.equal(svg,render(harbour(),false))
assert.doesNotMatch(svg,/hidden watch|private watch|NaN|undefined/)
for(const name of ['roof','ship','temple','lighthouse'])assert.ok(svg.includes('href="#glyph-'+name+'"'))
if(process.argv[2])writeFileSync(process.argv[2],svg)
