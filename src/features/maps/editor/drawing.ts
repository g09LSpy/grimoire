import {houses} from '../../../data/maps.ts'
import {grove} from '../arrange.ts'
import {stairsPair} from '../floors.ts'
import {keep} from '../pictures.ts'
import {simplify} from '../geometry.ts'
import {defaultRoughness} from '../shore.ts'
import type {Point,Shape} from '../model.ts'
import {brushes} from '../studio.ts'
import {relief} from '../workshop.ts'
import {rawPoint} from './camera.ts'
import {add,build,change,develop,edit} from './edits.ts'
import {applyFinish,applyRoute,bridgesFor,brushFinish,grading,revealFrom,typeOptions,usePen} from './pens.ts'
import {isLocked,isPrivateKind,isStamp,layerClosed,pen,switchedOff,unavailable,uuid,type Session} from './session.ts'
import {stampBatch} from './stampStroke.ts'

// A finished gesture: where it began and ended, and everything in between.
export type Drawn={kind:string,p:Point,q:Point,moved:boolean,trace:Point[],hit:string,ev:PointerEvent}
type Finish=(ed:Session,drawn:Drawn)=>unknown

export const isPrimitive=(kind:string)=>['rectangle','circle','ellipse'].includes(kind)
export function outline(kind:string,[a,b]:Point,[x,y]:Point):Point[]{
  if(kind==='rectangle')return [[a,b],[x,b],[x,y],[a,y],[a,b]]
  const rx=(x-a)/2,ry=kind==='circle'?Math.sign(y-b||1)*Math.abs(rx):(y-b)/2
  return Array.from({length:49},(_,i)=>[a+rx+rx*Math.cos(i*Math.PI/24),b+ry+ry*Math.sin(i*Math.PI/24)] as Point)
}
const primitive:Finish=(ed,{kind,p,q})=>{
  if(q[0]===p[0]||(q[1]===p[1]&&kind!=='circle'))return ed.message('Drag to set the shape bounds.')
  if(switchedOff(ed,'biome'))return ed.message('Unlock and show Landscape first.')
  add(ed,[{id:uuid(),kind:'biome',points:outline(kind,p,q).slice(0,-1),detail:pen(ed),...brushFinish(ed)}])
}

const sculpt:Finish=(ed,{kind,trace})=>{
  try{
    const heights=relief(ed.chart,trace,ed.num('diameter',1,30),kind==='raiseLand'?1:-1)
    build(ed,'World',ed.el('seed').value,true,heights)
  }catch(error){ed.fail(error)}
}

const soften=(s:Shape):Shape=>{
  if(s.tip==='shore')return {...s,roughness:Math.max(0,(s.roughness??defaultRoughness)-.2)}
  if(brushes.includes(s.kind))return {...s,hardness:Math.max(0,(s.hardness??1)-.2)}
  if(s.kind==='room')return s
  return {...s,smooth:true,points:s.points.map(([x,y],i,a)=>i===0||i===a.length-1?[x,y]:
    [(2*x+a[i-1][0]+a[i+1][0])/4,(2*y+a[i-1][1]+a[i+1][1])/4] as Point)}
}
const retouch:Finish=(ed,{kind,ev})=>{
  const targets=['land','room','paint','coast','biome',...(kind==='smooth'?['river','road','street']:[])]
  const id=ed.canvas.pick(rawPoint(ed,ev.clientX,ev.clientY),
    s=>!unavailable(ed,s)&&!isLocked(ed,s)&&targets.includes(s.kind))
  if(!id)return ed.message('Choose a painted area, land polygon or room.')
  const finish=brushFinish(ed)
  ed.selected.clear();ed.selected.add(id)
  edit(ed,s=>kind==='fill'?{...s,...finish,tip:s.tip}:soften(s))
}

const plant:Finish=(ed,{kind,trace})=>{
  const {num}=ed,d=pen(ed)
  const marks=grove(ed.chart,trace,kind as 'Forests'|'Mountains',num('diameter',.1,30)*d,num('spacing',.2,20)*d,d,
    ed.el('seed').value)
  if(!marks.length)return ed.message('No room for more stamps. Try a wider brush.')
  add(ed,marks.map(s=>({...s,assetVersion:1,reveal:Math.max(1,.25/d)})))
}

const linkStairs:Finish=(ed,{p})=>{
  const {chart,el}=ed
  if(!el('destination').value)return ed.message('Add another floor first.')
  if(layerClosed(ed))return ed.message('Choose a visible, unlocked layer.')
  const pair=stairsPair(p,chart.floor??0,+el('destination').value,pen(ed)).map(s=>({...s,layer:ed.active||undefined}))
  ed.selected.clear();usePen(ed,'select')
  change(ed,{shapes:chart.shapes.concat(pair)},'Link stairs')
}

const cave:Finish=(ed,{trace})=>{
  if(trace.length<3)return ed.message('Trace an enclosed cave.')
  const wallStyle=ed.el('masonry').value
  add(ed,[{kind:'cave',id:uuid(),detail:pen(ed),points:trace,wallStyle,...brushFinish(ed)}])
}
const lake:Finish=(ed,{trace})=>{
  if(trace.length<3)return ed.message('Outline the shore of your lake.')
  add(ed,[{id:uuid(),kind:'biome',points:simplify(trace,.035/ed.zoom),smooth:true,detail:pen(ed),...brushFinish(ed),
    color:'#388997',gradient:'#a4d6c6'}])
}

const roofed=['house','roof','tower','temple','stall','ship','shrine','ruin','gate','custom','windmill','lighthouse',
  'castle','tavern','motif']
const interior:Finish=(ed,{p,hit})=>{
  const base=ed.chart.shapes.find(s=>s.id===hit&&s.points.length===1&&roofed.includes(s.kind))
  develop(ed,base?.points[0]??p,true,base)
}

// Tools that do more than add one mark of their own kind.
export const special:Record<string,Finish>={
  rectangle:primitive,circle:primitive,ellipse:primitive,
  placeKey:(ed,{p})=>change(ed,{legend:true,legendPoint:p}),
  raiseLand:sculpt,lowerLand:sculpt,fill:retouch,smooth:retouch,Forests:plant,Mountains:plant,
  stairLink:linkStairs,cavern:cave,lake,settlement:(ed,{p})=>develop(ed,p,false),building:interior
}

// Settings that belong to one kind of mark.
function describe(ed:Session,s:Shape,points:Point[]){
  const {el,num}=ed,{kind}=s
  if(kind==='wall')s.wallStyle=el('masonry').value
  if(kind==='room'){
    const finish=brushFinish(ed)
    s.texture=finish.texture;s.skin=undefined;s.textureScale=finish.textureScale;s.textureAngle=finish.textureAngle
  }
  if(kind==='light'){
    s.color=el('lightColor').value;s.radius=num('radius',.1,40)
    s.intensity=num('intensity',0,1);s.lightType=el('lightType').value
  }
  if(kind==='door'){s.doorStyle=el('gateStyle').value;s.dm=['Secret','Trapped'].includes(s.doorStyle)}
  if(kind==='window')s.angle=num('rotation',-360,360)
  if(kind==='motif'){s.asset=ed.asset;s.assetVersion=1}
  applyRoute(ed,s)
  if(kind==='label'){
    Object.assign(s,typeOptions(ed))
    s.label=el('inscription').value||'Place'
    const factor=[1,1.3,1.8,2.4,2.8][el<HTMLSelectElement>('typeScale').selectedIndex]
    s.size=num('diameter',.1,30)*(points.length===1?factor:1)
    s.angle=num('rotation',-360,360);s.tracking=num('tracking',-.1,1);s.outline=el('outline').value
  }
}

function addStamps(ed:Session,s:Shape){
  const {el,num}=ed
  s.size=num('diameter',.1,30);s.angle=num('rotation',-360,360);s.shadow=el('stampShade').checked
  if(s.kind==='custom')s.art=keep(ed.image)
  const kept=stampBatch(ed,{...s,...grading(ed)},uuid)
  if(!kept.length)return ed.message('No room here. Reduce the size or disable collision avoidance.')
  add(ed,kept,false,el('depth').checked)
  if(kept.length>1)ed.message(kept.length+' stamps placed · Undo removes this batch')
}

// Houses along a new street, as far as the map reaches.
function frontage({chart}:Session,{detail=1,reveal,points}:Shape):Shape[]{
  return houses(points.map(([x,y])=>[x/detail,y/detail]))
    .map(h=>({...h,kind:'roof',detail,reveal,points:h.points.map(([x,y])=>[x*detail,y*detail] as Point)}))
    .filter(h=>h.points.every(([x,y])=>x>=0&&y>=0&&x<=chart.cols&&y<=chart.rows))
}

export function addMark(ed:Session,{kind,p,q,trace}:Drawn){
  const {el,num}=ed
  if(kind==='custom'&&!ed.image)return ed.message('Import a symbol in Stamp library first.')
  const gesture=ed.registry.get(kind)?.gesture
  const free=gesture==='stroke',two=gesture==='drag'
  if((free||two)&&kind!=='label'&&trace.length===1)return ed.message('Drag across the map to draw.')
  const points=free?simplify(trace,.05/ed.zoom):two?[p,q]:[p]
  const detail=pen(ed),reveal=revealFrom(ed,detail),weight=Math.max(.05,Math.min(30,+el('weight').value||1))
  const s:Shape={id:uuid(),kind,points,detail,reveal,weight,smooth:free&&el('curves').checked,dm:isPrivateKind(kind)}
  applyFinish(ed,s)
  s.opacity=num('alpha',1,100)/100
  if(brushes.includes(kind)){
    const finish=brushFinish(ed),{pressure,seed}=ed.stroke,shore=finish.tip==='shore'
    // Part of a coastline must not come and go with the zoom.
    return add(ed,[{...s,seed:shore?seed:undefined,reveal:shore?undefined:reveal,points:simplify(trace,.025/ed.zoom),square:el('squareBrush').checked||el('tip').value==='square',
      weight:Math.max(.1,num('diameter',.1,30)*pressure),...finish,opacity:shore?1:finish.opacity*pressure}])
  }
  describe(ed,s,points)
  if(isStamp(kind))return addStamps(ed,s)
  const extras=kind==='street'?frontage(ed,s):[]
  add(ed,[s,...extras,...bridgesFor(ed,s)])
}
