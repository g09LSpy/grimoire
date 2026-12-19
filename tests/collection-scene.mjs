// node tests/collection-scene.mjs [output.svg]
import assert from 'node:assert/strict'
import {writeFileSync} from 'node:fs'
import {blank,chartOf} from '../src/features/maps/model.ts'
import {render} from '../src/features/maps/render.ts'
import {crossings,frames} from '../src/features/maps/linework.ts'

export function pass(){
  const c={...blank('Province'),cols:42,rows:28,styleId:'parchment',background:'#ead59d',
    mapHeading:'The Vale of Amber',compass:true,scaleBar:true,frame:frames[1]}
  const put=(kind,points,opts={})=>{
    const s={id:'vale-'+c.shapes.length,kind,points,...opts}
    c.shapes.push(s)
    return s
  }
  const stamp=(asset,x,y,size,color='#983f2c')=>put('motif',[[x,y]],{asset,size,color})
  const name=(label,x,y,size,color='#402b20')=>put('label',[[x,y]],{label,size,color})
  function wash(x,y,w,h,color,texture,phase=0){
    const points=Array.from({length:54},(_,i)=>{
      const a=i*Math.PI/27,r=1+.1*Math.sin(5*a+phase)+.055*Math.cos(12*a+phase)
      return [x+w*r*Math.cos(a),y+h*r*Math.sin(a)]
    })
    put('biome',points,{smooth:true,color,texture,textureScale:.88,opacity:.57})
  }
  wash(9,8,10,5,'#be9c76','Rocky')
  wash(28,6,9,4,'#aaa47f','Hatching',1)
  wash(6,19,7,5,'#949e51','Moss')
  wash(34,17,7,4.6,'#7c934d','Grassland',2)
  wash(16,21,3.8,3.1,'#c7a250','Farmland')
  wash(27,14,4.6,2.4,'#bd9f53','Farmland',1)
  wash(30,26,10,3.6,'#2f899d','Water',1)
  const river=[[11,7],[14,9.5],[18,10.5],[17,13],[19.5,15],[19,19],[22.5,21],[23.65,23.05]]
  put('river',river,{routeStyle:'River taper',smooth:true,weight:1.55})
  put('river',[[27,5],[24,8],[21,8.6],[18,10.5]],{smooth:true,weight:.85})
  const road=put('road',[[0,14],[4,12.7],[9,14.7],[14,13.8],[17,13],[22,13.2],[27,11.4],[32,11.8],[42,9]],{smooth:true,routeStyle:'Paved'})
  put('road',[[8,14.5],[12,16],[13,19],[16,21],[13,25],[14,28]],{smooth:true,routeStyle:'Dirt'})
  put('road',[[24.8,12.4],[25.2,15.8],[27,17.4],[27,19],[30,22.4]],{smooth:true,routeStyle:'Trail'})
  put('road',[[27,11.5],[27.5,8.3],[25,7.6],[24,5.1],[18,4.5],[14,6.6]],{smooth:true,routeStyle:'Ancient'})
  for(const bridge of crossings(road,c.shapes))put('bridge',bridge.points,{size:1.55,angle:bridge.angle})
  for(const [x,y,size,id] of [[3,5,3,7],[5.3,5.9,4,4],[8.4,6.8,4.3,1],[9.3,5,4.6,3],[11.4,6.2,4.8,28],[14,6.9,3.2,5],[16,7.6,2.1,8],
    [4.6,8.3,2.8,11],[7.1,9.4,2.9,19],[10.5,9.3,3.6,23],[26.8,5.1,3.5,1],[29.5,5.6,4.3,7],[32.5,6.3,3.6,5],[34.9,6.7,2.5,10]]){
    stamp((id%2?'ridge':'peak')+'-'+String(id).padStart(2,'0'),x,y,size)
  }
  let seed=327
  const rnd=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
  const forest=(cx,cy,w,h,trees)=>{
    for(let j=-h;j<=h;j++)for(let i=-w;i<=w;i++){
      if(i*i/(w*w)+j*j/(h*h)>1.05||rnd()<.09)continue
      stamp(trees[Math.floor(rnd()*trees.length)]+'-'+String(Math.floor(48*rnd()+1)).padStart(2,'0'),
        cx+i+.42*(j%2)+.32*rnd(),cy+.8*j+.3*rnd(),1.1+.55*rnd())
    }
  }
  forest(5.6,19,4,4,['oak','birch'])
  forest(34.7,16.9,5,5,['fir','cedar'])
  forest(22.5,18,1,2,['fir'])
  stamp('fir-01',39.8,18.3,1.3)
  stamp('oak-02',10.2,20.8,1.4)
  for(const [x,y,id] of [[7.2,13.7,'cottage-07'],[8.6,13,'hall-06'],[9.9,13.65,'cottage-19'],
    [14.5,20.8,'cottage-05'],[16.8,20.2,'mill-02'],[26,10.9,'cottage-23'],[28,10.6,'hall-04'],[30,10.4,'mill-11']])stamp(id,x,y,1.9)
  stamp('keep-01',21.7,11.7,3.65)
  stamp('keep-08',24.5,12,2.2)
  put('lighthouse',[[30,21.5]],{size:2.1})
  put('ship',[[28,25]],{size:1.6,angle:28})
  name('Eastgate',22.7,14.6,2.2)
  name('Tarn',8.4,15.55,1.8)
  name('Millcroft',16,22.65,1.85)
  name('D O W N S',30.1,8.9,1.48)
  name('Hearth Point',30,23.5,1.6)
  name('Autumn Wood',5.7,24,1.86)
  name('Frostwood',35,17.6,2)
  name('W E S T E R N   F E L L S',8,2.7,1.44)
  return chartOf({fields:{chart:c}},[])
}

const chart=pass()
const svg=render(chart,false)
assert.equal(svg,render(pass(),false))
assert.doesNotMatch(svg,/NaN|undefined|data-id=/)
assert.match(svg,/The Vale of Amber/)
assert.ok(chart.shapes.some(s=>s.kind==='bridge'))
assert.ok(new Set(chart.shapes.filter(s=>s.asset).map(s=>s.asset)).size>70)
if(process.argv[2])writeFileSync(process.argv[2],svg)
