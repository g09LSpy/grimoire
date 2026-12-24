import {branded,familyOf} from '../pictures.ts'
import {tipFor} from '../tips.ts'
import {compact,packs} from '../packs.ts'
import {palette} from '../palette.ts'
import {crossings} from '../linework.ts'
import type {Point,Shape} from '../model.ts'
import {publicShapes} from '../render.ts'
import {highlight} from './camera.ts'
import {add,edit} from './edits.ts'
import {brushing,inZoom,isPrivateKind,isStamp,onFloor,pen,switchedOff,uuid,type Session} from './session.ts'

const styledRoutes=['road','river','street','rampart','border']
const inked=['land','biome','room','river','road','border','label','street','wall']

const paintedLand=(asset:string)=>['Mountains','Trees'].includes(familyOf(branded(asset))?.group??'')
// Relief engravings overlap and vary more than other stamps.
function suggestSpacing(ed:Session,name:string){
  const {el}=ed,relief=name==='motif'&&(ed.asset.startsWith('relief-')||paintedLand(ed.asset))
  if(relief===ed.paintingRelief)return
  ed.paintingRelief=relief
  el('spacing').value=relief?'.45':'.8'
  el('jitter').value=relief?'35':'0'
  el('sizeJitter').value=relief?'18':'0'
  el('mix').checked=relief
}
// Land and paint each keep their own brush, ground and size, so that changing between them loses nothing.
const landTools=['coast','cutout']
function changeKit(ed:Session,name:string){
  const family=landTools.includes(name)?'land':['paint','erase'].includes(name)?'paint':''
  if(!family||family===ed.kit.now)return
  const names=['tip','texture','diameter'],{inkChanged}=ed
  ed.kit[ed.kit.now]=names.map(id=>ed.el(id).value)
  ed.kit.now=family as 'land'|'paint'
  names.forEach((id,i)=>{
    const field=ed.el(id),value=ed.kit[ed.kit.now][i]
    if(field.value===value)return
    field.value=value
    field.dispatchEvent(new Event('change',{bubbles:true}))
  })
  // Only a colour or ground that the DM chose replaces the default of a new mark.
  ed.inkChanged=inkChanged
}
// Most sizes in use are small, so the slider gives those the most room.
export function showSize({el}:Session){
  const slide=el('diameterSlide'),size=+el('diameter').value||.1
  slide.value=String(Math.round(1000*Math.sqrt(Math.max(0,size-.1)/29.9))/10)
  slide.setAttribute('aria-valuetext',size+' cells')
}
export function usePen(ed:Session,name:string){
  const {el,root,stage}=ed
  changeKit(ed,name)
  ed.tool.value=name
  if(isStamp(name))suggestSpacing(ed,name)
  if(brushing(ed))el<HTMLDetailsElement>('workshop').open=true
  showSize(ed)
  el('penTip').textContent=brushing(ed)?'Drag or tap. Shift-wheel changes diameter. Erase removes paint. Land − cuts land.':
    isStamp(name)?'Tap for one stamp or drag to paint a trail. Reduce spacing to overlap marks.':
    'Drag to draw or select. Shift-click extends a selection.'
  root.querySelectorAll<HTMLButtonElement>('[data-pen]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.pen===name)))
  stage.focus({preventScroll:true})
  highlight(ed)
  ed.message('Active tool · '+name)
}

// Spread means a radius for Brush and a sideways offset otherwise. Keep both.
function rememberSpread({el}:Session){
  let brushRadius='1.3',trailSpread='0',wide=false
  el('placement').addEventListener('change',()=>{
    const field=el('spread')
    if(wide)brushRadius=field.value
    else trailSpread=field.value
    wide=el('placement').value==='Brush'
    field.value=wide?brushRadius:trailSpread
    field.min=wide?'.1':'0'
    el('spreadTitle').textContent=wide?'Radius':'Spread'
  })
}
export function installShelves(ed:Session){
  ed.library=packs(ed.el('packs'),png=>{
    ed.image=png;usePen(ed,'custom')
    // A smaller copy goes on the map, so that a map full of photographs still saves quickly.
    compact(png).then(small=>{if(ed.image===png)ed.image=small}).catch(()=>{})
  },ed.message)
  ed.chooseStamp=palette(ed.el('stampShelf'),(k,id)=>{
    const before=familyOf(branded(ed.asset)),next=familyOf(branded(id))
    if(id)ed.asset=id
    // A painted table is three cells long and a chair less than one: start each family at its own size.
    if(next&&next!==before)ed.el('diameter').value=String(next.size)
    else if(!next&&before&&+ed.el('diameter').value===before.size)ed.el('diameter').value='1'
    usePen(ed,k)
  })
  rememberSpread(ed)
}
export function watchInk(ed:Session){
  ed.el('ink').addEventListener('input',()=>{ed.inkChanged=true})
  ed.el('texture').addEventListener('change',()=>{ed.inkChanged=true})
  const slide=ed.el('diameterSlide'),size=ed.el('diameter')
  slide.addEventListener('input',()=>{size.value=String(Math.round(10*(.1+29.9*(+slide.value/100)**2))/10);slide.setAttribute('aria-valuetext',size.value+' cells')})
  for(const event of ['input','change'])size.addEventListener(event,()=>showSize(ed))
}

// Change the selection while selecting, and the tool setting otherwise.
export function adjust(ed:Session,key:string,d:number){
  const {el,tool}=ed,select=tool.value==='select'&&ed.selected.size
  if(key==='rotation'&&select)return edit(ed,s=>({...s,angle:((s.angle||0)+d)%360}))
  if(key==='diameter'&&select)return edit(ed,s=>({...s,size:Math.min(30,Math.max(.1,(s.size||1)+d))}))
  if(key==='alpha'&&select)return edit(ed,s=>({...s,opacity:Math.min(1,Math.max(.01,(s.opacity??1)+d/100))}))
  const field=el(key)
  field.value=String(key==='rotation'?(+field.value+d)%360:
    Math.min(+field.max,Math.max(+field.min,Math.round((+field.value+d)*10)/10)))
  if(key==='diameter')showSize(ed)
  ed.message(tool.value+' · '+key+' '+field.value)
}

export const grading=({num}:Session)=>({
  hue:num('toneHue',-180,180),saturation:num('toneSat',0,200)/100,
  brightness:num('toneBright',0,200)/100,contrast:num('toneContrast',0,200)/100
})
export const typeOptions=({el}:Session)=>({
  bold:el('typeBold').checked,italic:el('typeItalic').checked,halo:el('typeHalo').checked,
  align:el('typeAlign').value as Shape['align']
})
export function brushFinish({el,num,tool}:Session){
  const tip=tipFor(el('tip').value,tool.value),shore=tip==='shore'
  return {
    roughness:shore?num('coastRough',0,1):undefined,
    color:el('ink').value,texture:el('texture').value,skin:undefined,tip:tip==='square'?undefined:tip,
    textureScale:num('textureScale',.1,10),textureAngle:num('textureAngle',-360,360),
    gradient:el('useGradient').checked?el('gradient').value:undefined,hardness:shore?undefined:num('hardness',0,1),scatter:shore?undefined:num('scatter',0,1),
    // Land in one piece cannot be see-through in parts. The layer has an opacity for all of it.
    opacity:shore?1:num('alpha',1,100)/100*num('flow',.05,1)
  }
}
// New marks keep their own default colour until the ink is changed.
export function applyFinish(ed:Session,s:Shape){
  if(['land','biome','room'].includes(s.kind)){
    s.texture=ed.el('texture').value
    s.textureScale=ed.num('textureScale',.1,10);s.textureAngle=ed.num('textureAngle',-360,360)
  }
  if(ed.inkChanged&&inked.includes(s.kind))s.color=ed.el('ink').value
}
export function applyRoute({el}:Session,s:Shape){
  if(styledRoutes.includes(s.kind)&&el('routeStyle').value!=='Default')s.routeStyle=el('routeStyle').value
}
export function bridgesFor(ed:Session,s:Shape){
  if(!ed.el('bridges').checked||!['road','street'].includes(s.kind))return []
  return crossings(s,publicShapes(ed.chart.shapes,ed.chart.sheets).filter(m=>onFloor(ed,m)&&inZoom(ed,m)))
}
export const revealFrom=(ed:Session,detail:number)=>
  Math.max(1,Math.min(65536,+ed.el('minimum').value||.25/detail))

// Add a path that was plotted node by node.
export function addPath(ed:Session,points:Point[],kind:string){
  if(switchedOff(ed,kind))return ed.message('Show and unlock the layer first.')
  const path:Shape={id:uuid(),kind,points,weight:ed.num('weight',.05,30),opacity:ed.num('alpha',1,100)/100,
    smooth:ed.el('curves').checked,detail:pen(ed),reveal:revealFrom(ed,pen(ed)),dm:isPrivateKind(kind)}
  applyFinish(ed,path)
  if(kind==='wall')path.wallStyle=ed.el('masonry').value
  applyRoute(ed,path)
  add(ed,[path,...bridgesFor(ed,path)])
}
