import type {VaultRecord as Row} from '../../sync/vault.ts'
import {surface} from './canvas.ts'
import {installHouses} from './city/card.ts'
import {installTownDesk} from './city/tools.ts'
import {installCommands} from './commands.ts'
import {parentLocator} from './detail.ts'
import {openAtlas,type Atlas} from './editor/atlas.ts'
import {cameras,focusOn,followRoom,highlight,onMap,moveCamera,panBy,pickAt,rawPoint,showCursor} from './editor/camera.ts'
import {add,change,edit,move,pick,visitFloor} from './editor/edits.ts'
import {installControls,installKeys} from './editor/events.ts'
import {inspect,paint,sheetUI} from './editor/inspector.ts'
import {rememberLayer} from './editor/lastLayer.ts'
import {linkAt} from './editor/links.ts'
import {run} from './editor/mapActions.ts'
import {canPaste} from './editor/markActions.ts'
import {mapButton} from './editor/markup.ts'
import {goTo} from './editor/faults.ts'
import {addPath,adjust,installShelves,usePen,watchInk} from './editor/pens.ts'
import {arrival,frameOf,placesOf} from './editor/places.ts'
import {installPointer,installWheel,snapPoint} from './editor/pointer.ts'
import * as state from './editor/session.ts'
import {template} from './editor/template.ts'
import {entities} from './entities.ts'
import {installInteractions} from './interactions.ts'
import {installLayout} from './layout.ts'
import type {Shape} from './model.ts'
import {navigatorMap} from './navigator.ts'
import {organize} from './organization.ts'
import {drafts} from './timeline.ts'
import {setupParameters} from './workshop.ts'
import {enhanceWorkspace} from './workspace.ts'

type Session=state.Session

function showUnreadable(root:HTMLElement,atlas:Atlas,host:state.Host){
  root.innerHTML='<p>Cannot edit this map safely. Original retained in journal.</p>'+
    atlas.maps.filter(m=>atlas.charts.has(m.id)).map(m=>mapButton(atlas,m)).join('')
  root.querySelectorAll<HTMLButtonElement>('button').forEach(b=>b.onclick=()=>host.navigate(b.dataset.chart!))
}

function connectCanvas(ed:Session){
  ed.stage.innerHTML='<svg xmlns="http://www.w3.org/2000/svg" class="atlas-overlay"></svg>'
  ed.canvas=surface(ed.stage)
  followRoom(ed)
  ed.overview=navigatorMap(ed.el('lookout'),(x,y)=>moveCamera(ed,x,y,ed.zoom))
}

function connectRecords(ed:Session){
  const {records,row,charts,chart}=ed.atlas,parent=charts.get(chart.parent??'')
  ed.refreshEntities=entities(ed.el('entityPanel'),records,{
    chart:()=>ed.chart,chosen:()=>state.chosen(ed),edit:fn=>edit(ed,fn),add:items=>add(ed,items),center:()=>[ed.cx,ed.cy],
    show:r=>ed.dirty?ed.message('Save the map before opening a record.'):ed.host.show(r),message:ed.message
  })
  if(chart.parent&&parent)parentLocator(ed.el('locator'),parent,row.id).catch(ed.fail)
}

// Select a mark from a list and bring it into view.
function reveal(ed:Session,s:Shape,extend=false){
  if(!extend)ed.selected.clear()
  pick(ed,s.id,extend&&ed.selected.has(s.id));focusOn(ed,s);highlight(ed);inspect(ed)
}
function connectOrganizer(ed:Session){
  const disabled=(s:Shape)=>state.unavailable(ed,s)||state.isHidden(ed,s)||state.isLocked(ed,s)
  ed.refreshStack=organize(ed.root,()=>ed.chart,()=>ed.active,id=>{ed.active=id;rememberLayer(ed);sheetUI(ed)},
    sheets=>change(ed,{sheets},'Reorder layers'),(s,extend)=>reveal(ed,s,extend),disabled)
}
function cue(ed:Session,ev?:PointerEvent){
  // Not over a handle of the selection, and not while a click would only say that the map must be saved first.
  const free=ev&&!ed.dirty&&!ed.el('multi').checked&&!(ev.target as Element).closest('[data-transform]')
  const over=!!free&&!!linkAt(ed,pickAt(ed,ev),rawPoint(ed,ev.clientX,ev.clientY))
  if(over===!!ed.overLink)return
  ed.overLink=over;showCursor(ed)
}
/** Bring a place into view: a mark is selected, a house shows its card. */
function visit(ed:Session,id:string,houses:{show:(id:string)=>void}){
  const mark=ed.chart.shapes.find(s=>s.id===id),frame=frameOf(ed.chart,id)
  if(!frame)return
  if(mark&&(mark.floor??0)!==(ed.chart.floor??0))visitFloor(ed,mark.floor??0)
  // A town is drawn on the ground floor only.
  if(!mark&&ed.chart.floor&&(ed.chart.floors??[0]).includes(0))visitFloor(ed,0)
  // What is hidden or locked is shown where it is, and not selected.
  if(mark&&!state.unavailable(ed,mark)&&!state.isHidden(ed,mark)&&!state.isLocked(ed,mark))reveal(ed,mark)
  else if(mark)focusOn(ed,mark)
  else{focusOn(ed,frame);houses.show(id)}
}

/** Named places for the search, on this map or on all others. */
function finds(ed:Session,here:boolean){
  const {row}=ed.atlas,known=ed.atlas.charts
  // What is on this map now, saved or not.
  const charts=here?new Map([[row.id,ed.chart]]):known,maps=here?[row]:ed.atlas.maps.filter(m=>m!==row)
  return placesOf({maps,charts}).map(({map,id,name})=>({label:here?'Find · '+name:'Place · '+name+' · on '+map.title,run:()=>goTo(ed,map.id,id)}))
}

function connectStudio(ed:Session){
  const {root,stage,tool,selected,stroke}=ed
  enhanceWorkspace(root,{
    point:(x,y)=>rawPoint(ed,x,y),selected:()=>selected.size,dirty:()=>ed.dirty,library:ed.library,say:ed.message
  })
  ed.gestures=installInteractions({
    root,stage,tool,selected,stamp:state.isStamp,message:ed.message,fail:ed.fail,setAsset:ed.chooseStamp,canPaste,
    chart:()=>ed.chart,asset:()=>ed.asset,image:()=>ed.image,busy:()=>ed.saving||stroke.pointer!==-1||!!stroke.pan,
    point:ev=>snapPoint(ed,ev),rawPoint:(x,y)=>rawPoint(ed,x,y),onMap:ev=>onMap(ed,ev),pickAt:ev=>pickAt(ed,ev),cue:ev=>cue(ed,ev),chosen:()=>state.chosen(ed),
    step:()=>state.step(ed),pen:()=>state.pen(ed),brush:()=>state.brushing(ed),
    pick:id=>pick(ed,id),usePen:kind=>usePen(ed,kind),adjust:(key,d)=>adjust(ed,key,d),
    move:(x,y)=>move(ed,x,y),panBy:(x,y)=>panBy(ed,x,y),addPath:(points,kind)=>addPath(ed,points,kind),
    run:action=>run(ed,action),edit:fn=>edit(ed,fn),inspect:()=>inspect(ed),highlight:()=>highlight(ed)
  })
}

function offerDraft(ed:Session){
  const {row}=ed.atlas
  ed.recovery.load().then(draft=>{
    if(!draft||ed.dirty||!ed.root.isConnected)return
    const box=ed.el('recovery')
    ed.pending=draft;box.hidden=false
    box.querySelector('span')!.textContent='Local draft · '+new Date(draft.at).toLocaleString()+
      (draft.revision!==row.revision?' · Based on an older revision. Review before saving.':'')
  }).catch(()=>ed.message('Draft recovery unavailable.'))
}

// The order below matters: it fixes the order of the listeners on the canvas.
export function mount(root:HTMLElement,records:Row[],id:string,host:state.Host){
  const atlas=openAtlas(records,id),{row,maps}=atlas
  if(!atlas.readable)return showUnreadable(root,atlas,host)
  root.className='atlas'
  root.innerHTML=template(atlas)
  setupParameters(root)
  const ed=state.createSession(root,atlas,host),{stage}=ed
  ed.recovery=drafts((ed.campaignId??'local')+'/'+(maps.length?row.id:'first'),
    ()=>ed.message('Draft storage unavailable. Use Save map.'))
  connectCanvas(ed)
  installShelves(ed)
  stage.tabIndex=0
  stage.setAttribute('aria-label','Atlas canvas')
  installKeys(ed)
  connectRecords(ed)
  watchInk(ed)
  installWheel(ed)
  installControls(ed)
  installPointer(ed)
  if(matchMedia('(max-width: 700px)').matches)root.querySelectorAll('details').forEach(d=>d.open=d.id==='workshop')
  connectOrganizer(ed)
  const last=cameras.get(row.id)
  if(last)[ed.cx,ed.cy,ed.zoom]=last
  host.onRefresh?.(()=>{cameras.set(row.id,[ed.cx,ed.cy,ed.zoom])})
  paint(ed)
  const town=installTownDesk(ed)
  installLayout(root)
  const stack=root.querySelector('[data-objects]')?.closest('details')
  if(stack)ed.el('sheets').after(stack)
  installCommands(root,()=>finds(ed,true),()=>finds(ed,false))
  connectStudio(ed)
  // Undo can take the first town away, or bring it back, and changes the house that is open.
  const houses=installHouses(ed),follow=ed.refreshStack
  ed.refreshStack=()=>{follow();town.draw();houses.refresh()}
  // A drawn town is there to walk through. Drawing is one key away.
  if(ed.chart.city)usePen(ed,'pan')
  ed.visit=id=>visit(ed,id,houses)
  const to=arrival(row.id)
  if(to)ed.visit(to)
  offerDraft(ed)
  if(row.fields.lines&&!row.fields.chart)
    ed.message('Legacy overlay · marks are private. Unsupported symbols use pins. Original data retained.')
}
