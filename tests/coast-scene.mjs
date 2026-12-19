// node tests/coast-scene.mjs [output.svg]
import assert from 'node:assert/strict'
import {writeFileSync} from 'node:fs'
import {blank} from '../src/features/maps/model.ts'
import {render} from '../src/features/maps/render.ts'
import {styleScene,styleArt} from '../src/features/maps/styles.ts'

export function coast(){
  const c={...blank('Province'),cols:42,rows:28,ocean:true,styleId:'watercolour'}
  const put=(kind,points,opts={})=>c.shapes.push({id:'coast-'+c.shapes.length,kind,points,...opts})
  const mark=(kind,x,y,size=1,opts={})=>put(kind,[[x,y]],{size,...opts})
  const name=(label,x,y,size)=>mark('label',x,y,size,{label})
  const island=(x,y,w,h,seed)=>{
    const points=Array.from({length:92},(_,i)=>{
      const a=i*Math.PI/46,r=1+.09*Math.sin(5*a+seed)+.06*Math.sin(11*a)+.035*Math.cos(23*a+seed)
      return [x+w*r*Math.cos(a),y+h*r*Math.sin(a)]
    })
    put('land',points,{smooth:true,gradient:'#ecd8a8',color:'#d8c074'})
  }
  island(14,15,11.4,10,1)
  island(31.3,8.5,6.1,4.7,3)
  island(33.8,20.8,5.1,4.4,6)
  for(const [x,y,r] of [[9,4,.8],[5,7,.6],[24,4,1.3],[36,14,.7],[26.5,22,.8],[25,24,.46],[2,21,.58]])island(x,y,r,r*.75,x)
  for(const [x,y,w,h,texture,color] of [[12,10,14,4,'Moss','#759353'],[9,15,10,5,'Grassland','#95b161'],[16,19,10,5,'Farmland','#b9ac51'],[31,8,7,5,'Rocky','#b28c79'],[34,21,5,5,'Jungle','#6d9049']]){
    put('paint',[[x-w/4,y],[x+w/4,y]],{texture,weight:h,color,opacity:.65,hardness:.64,textureScale:.78})
  }
  put('river',[[12,9],[13,13],[15,14],[14,17],[16,18],[16,21],[13.5,25]],{smooth:true,weight:1.75})
  put('road',[[6,16],[9,17],[14.5,16],[17,14.4],[21,15],[23,18]],{smooth:true})
  for(const [x,y,size] of [[8,10,3],[10.5,9,3.8],[13,8,3.4],[12,10,3],[14.3,9.3,3.6],[17,10.5,3],[19,11,2.1],[28,8,2.4],[33,8,2.7]])mark('mountain',x,y,size)
  for(const [x,y] of [[7,12],[9,12],[8,13.4],[10,13.5],[10,15],[6.5,14],[18,18],[20,18],[19,19.5],[8,19.8],[10,20.4],[10,19]])mark('forest',x,y,1.65)
  mark('volcano',30.5,7,3.8)
  mark('castle',17,13.5,2.2)
  mark('bridge',14.3,16,1.12)
  mark('city',6,15.8,1.65)
  mark('lighthouse',23,17,1.75)
  mark('windmill',12,21,1.6)
  mark('ruin',33.7,20.5,2.35)
  for(const [x,y] of [[31.5,20],[32.5,18.9],[35.8,20.4],[36,21.6],[35.2,19]])mark('palm',x,y,1.4)
  for(const [x,y,angle] of [[28.5,14.4,34],[28,18,-28],[6,24,49],[40.5,10,20]])mark('ship',x,y,1.7,{angle})
  name('The Salt Marches',8.4,2.4,3.65)
  name('Greywatch',17.6,15.65,1.7)
  name('Duskport',6.6,17.9,1.45)
  name('Cinder Crown',31,10.7,1.9)
  name('Old Sola',33.8,23,1.75)
  name('S   E   A      O   F      G   L   A   S   S',26,26.8,1.65)
  return c
}

const chart=coast(),snapshot=JSON.stringify(chart)
const plain=blank()
assert.equal(styleScene(plain),plain)
assert.equal(styleArt(plain,'<svg/>'),'<svg/>')
const svg=render(chart,false)
assert.match(svg,/id="paper-grain"/)
assert.match(svg,/id="paper-light"/)
assert.equal(svg,render(chart,false))
assert.notEqual(svg,render({...chart,styleId:'parchment'},false))
assert.equal(JSON.stringify(chart),snapshot)
if(process.argv[2])writeFileSync(process.argv[2],svg)
