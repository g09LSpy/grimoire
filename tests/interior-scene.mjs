// node tests/interior-scene.mjs [output.svg]
import assert from 'node:assert/strict'
import {writeFileSync} from 'node:fs'
import {blank,chartOf} from '../src/features/maps/model.ts'
import {render} from '../src/features/maps/render.ts'
import {furnish,themes} from '../src/features/maps/furnish.ts'
import {frames} from '../src/features/maps/linework.ts'

export function archive(){
  const c={...blank('Dungeon level'),cols:36,rows:24,styleId:'parchment',background:'#332e32',
    grid:true,gridColor:'#281d26',gridOpacity:.25,mapHeading:'The Sunken Archive',
    compass:true,scaleBar:true,frame:frames[3]}
  const put=(kind,points,opts={})=>{
    const s={kind,points,...opts,id:'archive-'+c.shapes.length}
    c.shapes.push(s)
    return s
  }
  const mark=(kind,x,y,size,opts={})=>put(kind,[[x,y]],{size,...opts})
  const light=(x,y,radius,color='#ffb739')=>mark('light',x,y,1,{lightType:'Point',radius,color,intensity:.78})
  const label=(title,x,y,size=1.13)=>mark('label',x,y,size,{label:title,tracking:.065,color:'#ffe6b4',outline:'#30202c'})
  put('paint',[[0,12],[36,12]],{texture:'Hatching',textureScale:1,weight:29,color:'#3a383c'})
  const caverns=[[21.4,11],[23,10],[24.4,9],[24,7],[25.5,5],[28.7,4.4],[30.4,5.8],
    [32.1,5.4],[33.5,7.3],[32.9,10],[34.1,12],[33.2,14.4],[33.6,17],
    [31,19.5],[28,20],[26,18.3],[24.2,18.7],[23.7,16],[24.2,14],[21.4,13]]
  put('cave',caverns,{wallStyle:'Stone',texture:'Rocky',color:'#857e75',smooth:true})
  const chambers=[
    ['Library',2,3,10,10,'Timber','#cc9c6c'],
    ['Shrine',11,3,21,10,'Marble','#d1c9ae'],
    ['Barracks',2,14,10,21,'Timber','#bc895d'],
    ['Treasury',11,14,21,21,'Cobblestone','#bc9e71']
  ]
  put('room',[[2,10],[22,14]],{texture:'Stone',color:'#978676'})
  for(const [name,x,y,u,v,texture,color] of chambers){
    const room=put('room',[[x,y],[u,v]],{texture,color,wallStyle:'Stone'})
    const theme=themes.find(k=>k.toLowerCase()===name.toLowerCase())
    assert.ok(theme,'Missing theme '+name)
    const items=furnish(room,theme,'Salt Ledger '+name+(theme==='shrine'?'5':''))
    assert.ok(items.length>1)
    for(const s of items)put(s.kind,s.points,s)
    for(const ys of [y,v])put('wall',[[x,ys],[u,ys]],{wallStyle:'Stone'})
    for(const xs of [x,u])put('wall',[[xs,y],[xs,v]],{wallStyle:'Stone'})
    const mid=(x+u)/2
    mark('door',mid,y===3?v:y,1.66,{doorStyle:'Wood'})
    for(const xs of [x+1.6,u-1.6])mark('window',xs,y===3?y:v,1.4)
    label(name.toUpperCase(),mid,y===3?2.45:21.7)
  }
  put('wall',[[2,10],[2,14]],{wallStyle:'Stone'})
  mark('stairs',3.3,12,2.1,{angle:90})
  for(const x of [5,10.5,15,20])for(const y of [10.6,13.4]){
    light(x,y,2.7)
    mark('brazier',x,y,.77)
  }
  mark('door',21.9,12,2.4,{doorStyle:'Wood',angle:90})
  for(const [x,y,size] of [[25.5,7.1,1.25],[27.2,5.8,.85],[29,6,1],[32.4,9,.95],[25,15.9,.85],
    [31.3,17.1,1.38],[29.5,18.7,.74],[26.8,17.1,1.12],[32.1,13.8,.71]]){
    mark('rock',x,y,size)
    mark('rock',x-.61,y+.37,size*.43)
  }
  for(const [x,y] of [[25.6,8.2],[32,14.7],[29.3,17.9],[31.7,7.3]]){
    light(x,y,3,'#83e3ff')
    mark('crystal',x,y,1.2)
  }
  light(28.6,12,5,'#71dce6')
  mark('portal',28.6,12,3.8)
  label('THE TIDE GATE',28.45,15,1.18)
  label('P A S S A G E',12,12.25,1.05)
  label('VAULT   •   LEVEL II',29.5,22.2,1.1)
  return chartOf({fields:{chart:c}},[])
}

const svg=render(archive(),false)
assert.equal(svg,render(archive(),false))
assert.doesNotMatch(svg,/NaN|undefined|data-id=/)
assert.match(svg,/The Sunken Archive/)
assert.match(svg,/glyph-portal/)
if(process.argv[2])writeFileSync(process.argv[2],svg)
