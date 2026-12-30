import {illustrate} from '../scenery.ts'
import {interior,settlement} from '../../../data/settlement.ts'
import {migrateChart,type Chart,type Point,type Shape,type Sheet} from '../model.ts'
import {dress,withPictures} from '../pictures.ts'
import {stackRelief} from '../studio.ts'
import {generatePatch} from '../workshop.ts'
import {focusOn} from './camera.ts'
import {paint} from './inspector.ts'
import {rememberLayer} from './lastLayer.ts'
import {family,isHidden,isLocked,layerClosed,pen,unavailable,uuid,type Session} from './session.ts'

// Every change to the chart passes through change() or seek(), so that history,
// the recovery draft and the controls always follow.
export function mark(ed:Session){
  ed.dirty=true;ed.host.dirty(true)
  // Never overwrite a recovered draft while it waits for a decision.
  if(!ed.pending)ed.recovery.put({title:ed.el('mapTitle').value,chart:ed.chart,at:Date.now(),revision:ed.atlas.row.revision})
}
export function change(ed:Session,patch:Partial<Chart>,label?:string){
  const n=(patch.shapes?.length??ed.chart.shapes.length)-ed.chart.shapes.length
  const name=label??(n>0?'Place '+n+' · '+ed.tool.value:n<0?'Remove '+(-n):patch.shapes?'Edit marks':Object.keys(patch).join(', '))
  if(patch.shapes){
    const shapes=patch.shapes.map(dress),{pictures}=withPictures({...ed.chart,shapes})
    patch={...patch,shapes,...(pictures===ed.chart.pictures?{}:{pictures})}
  }
  ed.chart=ed.history.apply(patch,name);rememberLayer(ed);mark(ed);paint(ed)
}
export function seek(ed:Session,index:number){
  const previous=ed.history.cursor
  ed.chart=ed.history.go(index)
  if(previous!==ed.history.cursor){ed.selected.clear();mark(ed);paint(ed)}
}

export function edit(ed:Session,fn:(s:Shape)=>Shape){
  if(ed.selected.size)change(ed,{shapes:ed.chart.shapes.map(s=>ed.selected.has(s.id)?fn(s):s)})
}
export function add(ed:Session,items:Shape[],selectAll=false,sortDepth=false){
  if(layerClosed(ed))return ed.message('Choose a visible, unlocked layer.')
  const {chart,selected}=ed
  items=items.map(s=>({...dress(s),layer:ed.active||undefined,floor:chart.floor??0}))
  selected.clear()
  if(items.length===1||selectAll)for(const item of items)selected.add(item.id)
  // The party is in one place at a time.
  const rest=items.some(s=>s.kind==='party')?chart.shapes.filter(s=>s.kind!=='party'):chart.shapes
  change(ed,{shapes:sortDepth?stackRelief(rest,items):rest.concat(items)})
}
export function move(ed:Session,dx:number,dy:number){
  const ids=family(ed),{shapes}=ed.chart
  if(shapes.some(s=>ids.has(s.id)&&unavailable(ed,s)))return ed.message('Show and unlock all linked layers first.')
  change(ed,{shapes:shapes.map(s=>ids.has(s.id)?{...s,points:s.points.map(([x,y])=>[x+dx,y+dy] as Point)}:s)})
}
export function pick(ed:Session,id:string,remove=false){
  const {shapes}=ed.chart,item=shapes.find(s=>s.id===id)
  const members=item?.group?
    shapes.filter(s=>s.group===item.group&&!unavailable(ed,s)&&!isHidden(ed,s)&&!isLocked(ed,s)):[item]
  for(const s of members)if(s)remove?ed.selected.delete(s.id):ed.selected.add(s.id)
}

export function updateSheet(ed:Session,patch:Partial<Sheet>){
  ed.selected.clear()
  change(ed,{sheets:ed.chart.sheets?.map(l=>l.id===ed.active?{...l,...patch}:l)})
}
export function visitFloor(ed:Session,floor:number){
  ed.selected.clear()
  const floors=ed.chart.floors??[0]
  if(!floors.includes(floor))return change(ed,{floor,floors:[...floors,floor]},'Add floor '+floor)
  ed.chart=ed.history.visit(floor);paint(ed)
}

export function build(ed:Session,kind:string,seed:string,replace=false,heights?:number[]){
  if(layerClosed(ed))return ed.message('Choose a visible, unlocked layer.')
  const next=generatePatch(ed.chart,kind,seed,k=>ed.el(k).value,ed.active||undefined,replace,heights)
  if(next.shapes){
    // Only what is new. The marks of the DM stay as they are.
    const before=new Set(ed.chart.shapes.map(s=>s.id))
    const fresh=illustrate(next.shapes.filter(s=>!before.has(s.id)),ed.chart.styleId)
    let n=0
    next.shapes=next.shapes.map(s=>before.has(s.id)?s:fresh[n++])
  }
  migrateChart({...ed.chart,...next})
  ed.selected.clear();change(ed,next,'Generate '+kind)
}

// Put a settlement or an interior inside a landmark, or start a new landmark.
export function develop(ed:Session,center:Point,inside:boolean,base?:Shape){
  const {chart}=ed,seed=ed.el('seed').value.trim()||'Briar'
  if(base?.until){focusOn(ed,base);return}
  const size=base?(base.detail||1)*(base.size||1):pen(ed)
  const detail=size/(inside?30:24)
  if(detail<.00002)return ed.message('This is the finest detail level.')
  const until=Math.max((base?.reveal||1)*1.1,.24/detail)
  if(!base&&layerClosed(ed))return ed.message('Choose a visible, unlocked layer.')
  const site=base||{id:uuid(),kind:inside?'roof':'city',points:[center],label:seed,detail:size,reveal:Math.max(1,.2/size)}
  const anchor:Shape={floor:chart.floor??0,layer:base?base.layer:ed.active||undefined,...site,until}
  const items=inside?interior(seed):settlement(seed,ed.el('style').value)
  const transform=(p:Point):Point=>[center[0]+p[0]*detail,center[1]+p[1]*detail]
  const {floor,layer}=anchor
  const children=items.map(s=>({
    ...s,points:s.points.map(transform),id:uuid(),site:anchor.id,floor,layer,detail,reveal:until,dm:anchor.dm||s.dm
  }))
  const shapes=base?chart.shapes.map(s=>s===base?anchor:s):[...chart.shapes,anchor]
  ed.selected.clear();ed.tool.value='select';change(ed,{shapes:shapes.concat(children)})
  focusOn(ed,anchor);ed.message('Detail added · '+items.length+' editable marks. Zoom out for the overview.')
}
