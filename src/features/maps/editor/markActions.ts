import {arrange} from '../arrange.ts'
import {furnish} from '../furnish.ts'
import {bounds,worldPoints} from '../geometry.ts'
import type {Point,Shape} from '../model.ts'
import {connectPaths} from '../organization.ts'
import {stampKinds} from '../palette.ts'
import {brand} from '../pictures.ts'
import {groundKinds,publicShapes} from '../render.ts'
import {focusOn,highlight} from './camera.ts'
import {add,change,develop,edit} from './edits.ts'
import type {Actions} from './layerActions.ts'
import {grading,typeOptions} from './pens.ts'
import {chosen,family,onFloor,step,unavailable,uuid,type Session} from './session.ts'

// Shared by every map, so that marks can be carried from one to another.
let clipboard:Shape[]=[]
export const canPaste=()=>!!clipboard.length

function copy(ed:Session){
  const {shapes,sheets}=ed.chart,ids=family(ed),visible=new Set(publicShapes(shapes,sheets))
  clipboard=shapes.filter(s=>ids.has(s.id)&&s.kind!=='party').map(s=>visible.has(s)?s:{...s,dm:true})
  ed.message(clipboard.length+' copied')
}
function paste(ed:Session){
  const ids=new Map(clipboard.map(s=>[s.id,uuid()]))
  const groups=new Map(clipboard.filter(s=>s.group).map(s=>[s.group,uuid()]))
  const d=step(ed),shift=(s:Shape)=>s.points.map(([x,y])=>[x+d,y+d] as Point)
  if(canPaste())add(ed,clipboard.map(s=>({...s,id:ids.get(s.id)!,group:groups.get(s.group),site:ids.get(s.site||''),
    pinId:undefined,link:undefined,points:shift(s)})),true)
}
function remove(ed:Session){
  const ids=family(ed),{shapes}=ed.chart
  if(shapes.some(s=>ids.has(s.id)&&unavailable(ed,s)))return ed.message('Show and unlock all linked layers first.')
  if(ids.size>ed.selected.size&&!confirm('Delete this landmark and all its detail?'))return
  ed.selected.clear();change(ed,{shapes:shapes.filter(s=>!ids.has(s.id))})
}

function group(ed:Session,key:string){
  if(key==='group'&&ed.selected.size<2)return ed.message('Select two or more marks.')
  const group=key==='group'?uuid():undefined
  edit(ed,s=>({...s,group}))
}
function restack(ed:Session,key:string){
  if(!ed.selected.size)return
  const rest=ed.chart.shapes.filter(s=>!ed.selected.has(s.id))
  change(ed,{shapes:key==='front'?rest.concat(chosen(ed)):chosen(ed).concat(rest)})
}
// One place up or down among the marks of the same layer that touch the selection.
function nudge(ed:Session,key:string){
  const [mark]=chosen(ed)
  if(ed.selected.size!==1)return ed.message('Select one mark.')
  if(!ed.chart.sheets?.find(l=>l.id===mark.layer)?.free||groundKinds.has(mark.kind))
    return ed.message('Only marks in a layer with “Stack by hand” can go up or down one place.')
  const box=bounds(mark),list=ed.chart.shapes,at=list.indexOf(mark),up=key==='raiseMark'
  const near=(s:Shape)=>{const b=bounds(s);return (s.layer??'')===(mark.layer??'')&&onFloor(ed,s)&&b[0]<=box[2]&&b[2]>=box[0]&&b[1]<=box[3]&&b[3]>=box[1]}
  const next=up?list.findIndex((s,i)=>i>at&&near(s)):list.findLastIndex((s,i)=>i<at&&near(s))
  if(next<0)return ed.message(up?'Nothing lies on it.':'Nothing lies below it.')
  const rest=list.filter(s=>s!==mark)
  rest.splice(next,0,mark)
  change(ed,{shapes:rest},up?'Raise a mark':'Lower a mark')
}
const flip=(ed:Session,key:string)=>edit(ed,s=>s.points.length===1?{...s,[key]:!s[key as 'flipX'|'flipY']}:s)
const resize=(ed:Session,key:string)=>
  edit(ed,s=>({...s,size:Math.min(20,Math.max(.1,(s.size||1)*(key==='grow'?1.25:.8)))}))
function arrangeMarks(ed:Session){
  const {el,num,selected}=ed,marks=chosen(ed)
  if(!selected.size)return ed.message('Select marks to arrange.')
  if(marks.some(s=>s.site||s.until||s.kind==='party'))return ed.message('Arrange independent marks only.')
  const pattern=el('arrangement').value
  const result=arrange(marks,pattern,num('arrayGap',.05,100)*step(ed),Math.round(num('copies',1,100)))
  const replacements=new Map(result.map(s=>[s.id,s]))
  const shapes=ed.chart.shapes.map(s=>replacements.get(s.id)??s)
  const extras=result.filter(s=>!selected.has(s.id))
  for(const s of extras)selected.add(s.id)
  change(ed,{shapes:shapes.concat(extras)},pattern)
}

function finishPath(ed:Session){
  const {el,num}=ed,route=el('routeStyle').value
  edit(ed,s=>s.kind==='label'?{...s,...typeOptions(ed),tracking:num('tracking',-.1,1),outline:el('outline').value}:
    {...s,routeStyle:route==='Default'?undefined:route})
}
function styleSelection(ed:Session){
  const {el,num}=ed
  edit(ed,s=>({...s,color:el('ink').value,font:el('face').value,opacity:num('alpha',1,100)/100,shadow:el('stampShade').checked}))
}
function changeMix(ed:Session,key:string){
  const {mix,tool}=ed
  if(key==='clearMix')mix.clear()
  else if(tool.value==='motif')mix.add(ed.asset)
  else return ed.message('Choose a numbered engraving in the stamp library.')
  ed.el('mixNames').textContent=[...mix].map(id=>id.replace(brand,'')).join(' · ')
}
function replaceArt(ed:Session){
  const kind=ed.tool.value
  if(kind!=='motif'&&!stampKinds.includes(kind))return ed.message('Choose a stamp in the library first.')
  edit(ed,s=>s.kind==='motif'||stampKinds.includes(s.kind)?
    {...s,kind,art:undefined,asset:kind==='motif'?ed.asset:undefined,assetVersion:1}:s)
}

function furnishRoom(ed:Session,key:string){
  const {chart,el}=ed,room=chosen(ed)[0]
  if(ed.selected.size!==1||room?.kind!=='room')return ed.message('Select a single room to furnish.')
  const old=new Set(chart.shapes.filter(s=>s.site===room.id&&s.furnished).map(s=>s.id))
  const keep=(s:Shape)=>s.site&&old.has(s.site)||old.has(s.id)&&(unavailable(ed,s)||s.note||s.pinId||s.link)
  if(chart.shapes.some(keep))return ed.message('Keep existing linked or annotated furnishings. Use a new room.')
  ed.roomRoll=key==='rerollRoom'?ed.roomRoll+1:0
  const theme=el('themeRoom').value,batch=furnish(room,theme,el('seed').value+ed.roomRoll)
  if(!batch.length)return ed.message('Enlarge the room to fit furnishings.')
  change(ed,{shapes:chart.shapes.filter(s=>!old.has(s.id)).concat(batch)},'Furnish '+theme)
}
function coverRoom(ed:Session,key:string){
  const room=chosen(ed)[0]
  if(room?.kind!=='room')return ed.message('Select a room first.')
  const {points,angle,size,detail}=room
  add(ed,[{id:uuid(),kind:key==='fogRoom'?'fog':'reveal',points,angle,size,detail,dm:true,site:room.id}])
}
function developMark(ed:Session,key:string){
  const s=chosen(ed)[0]
  if(s&&s.points.length===1)return develop(ed,s.points[0],key==='floor',s)
  ed.message('Choose a single symbol for this action.')
}

const splittable=['road','river','wall','border','rampart','corridor']
function splitPath(ed:Session){
  const a=chosen(ed)[0],n=ed.activeNode
  if(ed.selected.size!==1||!splittable.includes(a.kind)||n<=0||n>=a.points.length-1)
    return ed.message('Choose a middle node on a line.')
  const pts=worldPoints(a),part={...a,size:1,angle:0}
  ed.activeNode=-1
  // The first half keeps the name, notes and links.
  const second={...part,id:uuid(),points:pts.slice(n),note:undefined,label:undefined,link:undefined,pinId:undefined,entityId:undefined}
  change(ed,{shapes:ed.chart.shapes.flatMap(s=>s===a?[{...part,points:pts.slice(0,n+1)},second]:s)},'Split line')
}
function joinPaths(ed:Session){
  const lines=chosen(ed),shapes=connectPaths(ed.chart,lines)
  ed.selected.delete(lines[1].id);ed.activeNode=-1
  change(ed,{shapes},'Join lines')
}
function changeNodes(ed:Session,key:string){
  const s=chosen(ed)[0],n=ed.activeNode
  if(!s||n<0||!s.points[n])return ed.message('Select a node first.')
  const points=[...s.points],i=Math.min(n,points.length-2)
  if(key==='insert'){
    const [x,y]=points[i],[u,v]=points[i+1]
    points.splice(i+1,0,[(x+u)/2,(y+v)/2]);ed.activeNode=i+1
  }else if(points.length>2){points.splice(n,1);ed.activeNode=-1}
  else return ed.message('Keep at least two nodes.')
  edit(ed,s=>({...s,points}))
}

export const markActions:Actions={
  copy,paste,delete:remove,group,ungroup:group,front:restack,back:restack,raiseMark:nudge,lowerMark:nudge,flipX:flip,flipY:flip,grow:resize,shrink:resize,
  arrange:arrangeMarks,finishPath,styleSelection,addMix:changeMix,clearMix:changeMix,replaceArt,
  furnish:furnishRoom,rerollRoom:furnishRoom,fogRoom:coverRoom,clearRoom:coverRoom,develop:developMark,floor:developMark,
  splitPath,joinPaths,insert:changeNodes,removeNode:changeNodes,
  nodes(ed){ed.tool.value='nodes';ed.activeNode=-1;highlight(ed)},
  swing:ed=>edit(ed,s=>s.kind==='door'?{...s,doorStyle:s.doorStyle??'Wood',open:!s.open}:s),
  tokenStats:ed=>edit(ed,s=>s.kind==='token'?
    {...s,initiative:ed.num('initiative',-100,1000),radius:ed.num('vision',1,100)}:s),
  grade:ed=>edit(ed,s=>({...s,...grading(ed)})),
  curve:ed=>edit(ed,s=>({...s,smooth:!s.smooth})),
  applyWidth:ed=>edit(ed,s=>({...s,weight:Math.max(.05,Math.min(30,+ed.el('weight').value||1))})),
  rotate:ed=>edit(ed,s=>({...s,angle:((s.angle||0)+15)%360})),
  paint:ed=>edit(ed,s=>({...s,color:ed.el('ink').value})),
  focus(ed){const s=chosen(ed)[0];if(s)focusOn(ed,s);else ed.message('Select a mark first.')}
}
