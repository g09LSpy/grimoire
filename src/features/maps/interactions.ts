import {catalogue} from './catalogue.ts'
import {createDesk,execute,suppress,type Context,type Desk} from './interactions/context.ts'
import {cursorPainter} from './interactions/cursor.ts'
import {drawHandles,installDrag,refresh} from './interactions/handles.ts'
import {openMenu} from './interactions/menu.ts'
import {finishDraft,installPlotSwitch} from './interactions/plot.ts'
import {installShortcuts} from './interactions/shortcuts.ts'
export {angleSnap,frameFor,transformed} from './interactions/transform.ts'

// Alt and the wheel step through the variants of the stamp in hand.
function nextVariant({c}:Desk,ev:WheelEvent){
  const current=catalogue.find(s=>s.id===c.asset())
  if(!current)return
  const list=catalogue.filter(s=>s.family===current.family&&s.category===current.category)
  const i=(list.indexOf(current)+list.length+(ev.deltaY<0?1:-1))%list.length
  c.setAsset(list[i].id);c.message('Stamp · '+list[i].name)
}

function installPointerExtras(desk:Desk){
  const {c}=desk,{stage,tool}=c
  stage.addEventListener('pointerleave',()=>{desk.hover=undefined;desk.queue()})
  stage.addEventListener('blur',()=>{desk.holdSpace=false;desk.hover=undefined;desk.queue()})
  for(const type of ['keydown','keyup'] as const)c.root.addEventListener(type,ev=>{
    if(ev.key!=='Shift'&&ev.key!=='Alt')return
    desk.modified=ev.shiftKey||ev.altKey;desk.queue()
  },true)
  stage.addEventListener('contextmenu',ev=>{
    suppress(ev)
    if(ev.button!==2&&!c.busy()&&!desk.drag)openMenu(c,ev)
  },true)
  stage.addEventListener('dblclick',ev=>{
    if(desk.draft&&!c.busy()){finishDraft(desk);return}
    if(tool.value==='select'&&c.selected.size&&c.selected.has(c.pickAt(ev))&&!c.busy())execute(c,'focus')
  })
  stage.addEventListener('wheel',ev=>{
    if(desk.drag){suppress(ev);return}
    if(ev.altKey&&!ev.ctrlKey&&!ev.shiftKey&&tool.value==='motif'&&!c.busy()){suppress(ev);nextVariant(desk,ev)}
    desk.queue()
  },{capture:true,passive:false})
}

// Mouse work on top of the plain editor gestures. Most listeners capture, so
// that they can claim an event before the editor sees it.
export function installInteractions(c:Context){
  const desk=createDesk(c),redraw=cursorPainter(desk)
  let raf=0
  desk.queue=()=>{if(!raf)raf=requestAnimationFrame(()=>{raf=0;redraw()})}
  installPlotSwitch(desk)
  const observer=new MutationObserver(()=>{if(!desk.drag&&desk.frame)drawHandles(desk);desk.queue()})
  observer.observe(desk.svg,{attributes:true,attributeFilter:['viewBox']})
  installDrag(desk)
  installPointerExtras(desk)
  installShortcuts(desk)
  refresh(desk)
  return {refresh:()=>refresh(desk)}
}
