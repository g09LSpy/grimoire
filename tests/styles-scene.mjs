// node tests/styles-scene.mjs [output.svg]
import {writeFileSync} from 'node:fs'
import {blank} from '../src/features/maps/model.ts'
import {render} from '../src/features/maps/render.ts'
import {styleNames} from '../src/features/maps/styles.ts'
import {frames} from '../src/features/maps/linework.ts'
import assert from 'node:assert/strict'

export function plate(styleId,i){
  const c={...blank('Province'),cols:16,rows:10,styleId,frame:frames[1+i%5],scale:5}
  const put=(kind,points,opts={})=>c.shapes.push({kind,id:'m'+c.shapes.length,points,...opts})
  const mark=(kind,x,y,size,opts={})=>put(kind,[[x,y]],{size,...opts})
  put('land',[[-1,-1],[10,-1],[13,1.3],[11.5,2.4],[13,3.8],[10.4,5.3],[11.7,7],[8.6,7.8],[7.4,9],[3.6,8.5],[1,11],[-1,11]],{smooth:true})
  put('biome',[[1,4],[4,2],[6,3],[5,6.6],[3.5,8],[.8,7.3]],{smooth:true})
  put('river',[[5,1.7],[6.8,3.5],[6.5,5],[8.4,6.3],[8,8.6]],{smooth:true,weight:1.55})
  put('road',[[.2,5],[3.1,5.3],[6.5,5],[9.2,4.6],[11.5,4.8]],{smooth:true,weight:1.2})
  for(const [x,y,size,asset] of [[3,2,2.7,'peak-04'],[5,2.3,3.5,'ridge-08'],[7,2.4,2,'peak-14'],[2,3.7,1.8,'fir-01'],[3.5,4,1.7,'cedar-02'],[2.5,6.5,2,'oak-02'],[4,6.5,1.9,'birch-01'],[9.6,3.4,3.3,'keep-08']])mark('motif',x,y,size,{asset})
  mark('bridge',6.5,5,1.2)
  mark('ship',13.5,6,2.5,{angle:23})
  mark('label',9.6,5.8,1.38,{label:'Port Vale'})
  return c
}
const cards=Object.entries(styleNames).slice(1).map(([id,title],i)=>{
  const art=render(plate(id,i),false).replace(/id="/g,'id="'+id+'-').replace(/href="#/g,'href="#'+id+'-').replace(/url\(#/g,'url(#'+id+'-')
  return `<g transform="translate(${i%4*288+8} ${Math.floor(i/4)*256+8})">
    ${art.replace('width="512" height="320"','width="272" height="170"')}
    <path d="M92 226h88" stroke="#97805b" stroke-width="1"/>
    <text x="136" y="207" text-anchor="middle" fill="#f3deb2" font-family="Georgia,serif" font-size="17">${title}</text></g>`
})
assert.equal(cards.length,18)
const height=256*Math.ceil(cards.length/4)
const svg='<svg xmlns="http://www.w3.org/2000/svg" width="1152" height="'+height+'"><rect width="1152" height="'+height+'" fill="#241f23"/>'+cards.join('')+'</svg>'
assert.doesNotMatch(svg,/NaN|undefined/)
if(process.argv[2])writeFileSync(process.argv[2],svg)
