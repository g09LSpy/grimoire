import {publicShapes} from '../render.ts'
import {change,edit,updateSheet,visitFloor} from './edits.ts'
import {activeSheet,layerClosed,uuid,type Session} from './session.ts'

export type Actions=Record<string,(ed:Session,key:string)=>unknown>

function newLayer(ed:Session){
  const sheets=ed.chart.sheets??[],name=ed.el('sheetName').value.trim()
  ed.active=uuid()
  if(ed.solo.checked)ed.selected.clear()
  change(ed,{sheets:[...sheets,{id:ed.active,name:name||'Layer '+(sheets.length+1)}]})
}
function renameLayer(ed:Session){
  const name=ed.el('sheetName').value.trim()
  if(ed.active&&name)updateSheet(ed,{name})
}
// The copy keeps groups and sites together, but not links to other records.
function cloneLayer(ed:Session){
  const layer=activeSheet(ed),{shapes,sheets}=ed.chart
  if(!layer)return
  const part=shapes.filter(s=>s.layer===ed.active&&s.kind!=='party')
  const ids=new Map(part.map(s=>[s.id,uuid()]))
  const groups=new Map(part.filter(s=>s.group).map(s=>[s.group,uuid()]))
  const visible=new Set(publicShapes(shapes,sheets)),id=ed.active=uuid()
  const copies=part.map(s=>({...s,layer:id,id:ids.get(s.id)!,group:groups.get(s.group),site:ids.get(s.site??''),
    dm:s.dm||!visible.has(s),link:undefined,pinId:undefined}))
  ed.selected.clear()
  change(ed,{sheets:[...sheets??[],{...layer,id,name:layer.name+' copy'}],shapes:[...shapes,...copies]},'Duplicate layer')
}
function reorderLayer(ed:Session,key:string){
  const sheets=[...ed.chart.sheets??[]],i=sheets.findIndex(s=>s.id===ed.active),j=i+(key==='raise'?1:-1)
  if(i<0||!sheets[j])return
  ;[sheets[i],sheets[j]]=[sheets[j],sheets[i]]
  change(ed,{sheets})
}
function mergeBase(ed:Session){
  const {active:id,chart}=ed
  if(!id||layerClosed(ed))return ed.message('Show and unlock the layer first.')
  ed.active=''
  change(ed,{
    sheets:chart.sheets?.filter(l=>l.id!==id),
    shapes:chart.shapes.map(s=>s.layer===id?{...s,layer:undefined}:s)
  })
}
function assign(ed:Session){
  if(layerClosed(ed))return ed.message('Choose a visible, unlocked layer.')
  edit(ed,s=>({...s,layer:ed.active||undefined}))
}

export const layerActions:Actions={
  newLayer,renameLayer,cloneLayer,assign,mergeBase,raise:reorderLayer,lower:reorderLayer,
  above:ed=>visitFloor(ed,Math.max(...ed.chart.floors??[0])+1),
  below:ed=>visitFloor(ed,Math.min(...ed.chart.floors??[0])-1)
}
