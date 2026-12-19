// node tests/linked-scene.mjs [output.svg]
// Reproduce both ends of a saved link with one private and one public annotation.
import assert from 'node:assert/strict'
import {writeFileSync} from 'node:fs'
import {blank,chartOf} from '../src/features/maps/model.ts'
import {makeIndex} from '../src/features/maps/geometry.ts'
import {render,publicShapes} from '../src/features/maps/render.ts'
import {furnish} from '../src/features/maps/furnish.ts'
import {frames} from '../src/features/maps/linework.ts'

function scene(level,title,id,parent){
  const chart={...blank(level,parent),cols:18,rows:24,styleId:'parchment',scaleBar:true,
    frame:frames[5],mapHeading:title,grid:false}
  const put=(kind,points,opts={})=>{
    const mark={...opts,id:id+'-'+chart.shapes.length,kind,points}
    chart.shapes.push(mark)
    return mark
  }
  const at=(kind,x,y,size,opts={})=>put(kind,[[x,y]],{size,...opts})
  const label=(title,x,y,size=1.45)=>at('label',x,y,size,{label:title})
  return {chart,put,at,label,row:{id,kind:'Atlas',title,fields:{chart}}}
}

export function linked(){
  const town=scene('Street','I. Mossbridge','bridge')
  const inn=scene('Building interior','II. The Red Stag','stag','bridge')
  const {put,at,label}=town
  town.chart.background='#c4c487'
  town.chart.scale=30
  put('paint',[[9,0],[9,24]],{weight:21,texture:'Grassland',color:'#b8b878',textureScale:.84})
  put('river',[[14,0],[12,4],[12,7],[13,10],[13,14],[10,18],[9,21],[6,25]],{smooth:true,weight:14})
  put('road',[[0,14],[4,13],[8,13.4],[13,12],[18,11]],{routeStyle:'Dirt',weight:4.7,smooth:true})
  put('road',[[5,13],[5,9],[7,4.7],[5,0]],{routeStyle:'Dirt',weight:3.3,smooth:true})
  put('road',[[8,13.4],[7,17.4],[4,19],[0,20]],{routeStyle:'Dirt',weight:3.5,smooth:true})
  at('bridge',13,12,4.22,{angle:-13})
  let state=456
  const rng=()=>((state=Math.imul(state,1664525)+1013904223>>>0)/4294967296)
  for(const [x,y,w,h] of [[15.8,5.4,1.3,3],[2.5,4.3,1.5,1.5],[14.5,20.7,2.1,2.2],[3,16.9,1.7,.8]]){
    for(let i=0;i<18;i++)at(i%3?'tree':'pine',x+w*(rng()*2-1),y+h*(rng()*2-1),.8+rng()*.8)
  }
  for(const [x,y,angle] of [[2.6,7,12],[2.45,9.1,5],[2.4,11.3,-10],[8.4,3.8,19],[2.8,15.2,-19],[5.3,15.2,12],[16,8.6,-14],[16.1,13.9,-8],[14.9,16.6,30]]){
    at('roof',x,y,2.2,{angle,color:['#8a482f','#856a46','#616761'][Math.floor(rng()*3)]})
  }
  const exterior=at('tavern',8.5,9.1,3.3,{link:inn.row.id,until:7,note:'A hidden passage'})
  at('pin',8.5,7.2,1.6,{entityId:'place-stag',revealed:true,description:'A warm hearth'})
  at('label',8.5,9,1.2,{label:'Private cellar',site:exterior.id,reveal:7,dm:true})
  label('The Red Stag',8.15,11.87,1.46)
  label('The Ford',12.1,14.55)
  label('South Lane',5.5,20.55,1.34)
  inn.chart.background='#504036'
  inn.chart.grid=true
  inn.chart.gridOpacity=.24
  inn.chart.scale=5
  const tap=inn.put('room',[[1.5,3],[16.5,16.5]],{color:'#c2986c',texture:'Timber'})
  for(const item of furnish(tap,'tavern','Stag'))inn.put(item.kind,item.points,item)
  inn.put('room',[[1.5,16.5],[8.5,21]],{color:'#b5a589',texture:'Stone'})
  inn.put('room',[[8.5,16.5],[16.5,21]],{color:'#bc8962',texture:'Timber'})
  for(const [x,y,u,v] of [[1.5,3,16.5,3],[1.5,3,1.5,21],[16.5,3,16.5,21],[1.5,21,16.5,21],[1.5,16.5,16.5,16.5],[8.5,16.5,8.5,21]]){
    inn.put('wall',[[x,y],[u,v]],{wallStyle:'Stone'})
  }
  for(const x of [5,12.5])inn.at('door',x,16.5,2,{doorStyle:'Wood'})
  inn.at('door',1.5,12.3,2,{angle:90,doorStyle:'Wood'})
  inn.at('stairs',14.3,18.75,2.8)
  for(const x of [2.8,4.3,5.8])inn.at('barrel',x,19.7,1.5)
  inn.at('token',9,11.6,1.1,{entityId:'person-42',sessionTag:'Hidden session',note:'DM secret'})
  inn.label('Mara',9,13,1.48)
  inn.label('Stores',5,18.42,1.29)
  inn.label('Lodgings',10.98,19,1.22)
  inn.at('pin',11,6,1,{dm:true,label:'Stolen deed'})
  const rows=[town.row,inn.row]
  const parent=chartOf(rows[0],rows),child=chartOf(rows[1],rows)
  assert.equal(parent.shapes.find(s=>s.id===exterior.id).link,rows[1].id)
  assert.equal(child.parent,rows[0].id)
  const query=makeIndex(parent.shapes)
  const detail=z=>query([0,0,18,24],z)
  assert.ok(detail(1).some(s=>s.kind==='tavern'))
  assert.ok(!detail(7).some(s=>s.kind==='tavern'))
  assert.ok(detail(7).some(s=>s.label==='Private cellar'))
  assert.ok(!publicShapes(parent.shapes).some(s=>s.label==='Private cellar'))
  assert.ok(publicShapes(parent.shapes).some(s=>s.entityId==='place-stag'))
  assert.ok(!publicShapes(child.shapes).some(s=>s.kind==='pin'))
  return [{...parent,shapes:detail(1)},child]
}

function compare(){
  const maps=linked().map((chart,i)=>{
    const prefix=i?'inn-':'lane-'
    const art=render(chart,false).replace(/id="/g,'id="'+prefix).replace(/href="#/g,'href="#'+prefix).replace(/url\(#/g,'url(#'+prefix)
    return art.replace('<svg ','<svg x="'+(i*576)+'" ')
  })
  return '<svg xmlns="http://www.w3.org/2000/svg" width="1152" height="768">'+maps.join('')+'</svg>'
}
const svg=compare()
assert.equal(svg,compare())
assert.doesNotMatch(svg,/Private cellar|A hidden passage|Stolen deed|Hidden session|person-42|DM secret|data-id=|NaN|undefined/)
assert.match(svg,/Mossbridge/)
assert.match(svg,/lane-glyph-pin/)
assert.match(svg,/Mara/)
if(process.argv[2])writeFileSync(process.argv[2],svg)
