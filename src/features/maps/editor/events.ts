import {reparent} from '../hierarchy.ts'
import {focusOn,pickAt} from './camera.ts'
import {mark,pick} from './edits.ts'
import {fieldChanged} from './fields.ts'
import {inspect} from './inspector.ts'
import {removeMap,run} from './mapActions.ts'
import {adjust,usePen} from './pens.ts'
import {navigate} from './save.ts'
import type {Session} from './session.ts'

const penKeys:Record<string,string>={b:'paint',m:'coast',t:'label',v:'select'}
const plainKeys:Record<string,string>={delete:'delete',h:'flipX',j:'flipY'}
const controlKeys=(shift:boolean):Record<string,string>=>
  ({z:shift?'redo':'undo',y:'redo',c:'copy',v:'paste',g:shift?'ungroup':'group',s:'save'})

function cancelStroke(ed:Session){
  ed.stroke.pointer=-1;ed.stroke.pan=undefined;ed.el('trace')?.remove()
  ed.selected.clear();inspect(ed);usePen(ed,'select')
}
function openStamps({el}:Session){
  el<HTMLDetailsElement>('stamps').open=true;el('stampShelf').querySelector('input')!.focus()
}

// Shortcuts of the whole editor. The canvas adds its own in interactions/.
export function installKeys(ed:Session){
  const {root,stage,stroke}=ed
  stage.oncontextmenu=ev=>{
    ev.preventDefault()
    const id=pickAt(ed,ev)
    if(!id)return
    if(!ed.selected.has(id)){ed.selected.clear();pick(ed,id)}
    usePen(ed,'select');inspect(ed)
    ed.el('inspector').scrollIntoView({block:'nearest'})
  }
  root.onkeydown=ev=>{
    if(ev.defaultPrevented)return
    if((ev.target as Element).closest('dialog,input,textarea,select,[contenteditable]')||ed.saving)return
    const key=ev.key.toLowerCase(),ctrl=ev.ctrlKey||ev.metaKey
    if(key==='escape')return cancelStroke(ed)
    if(stroke.pointer!==-1||stroke.pan)return
    const action=(ctrl?controlKeys(ev.shiftKey):plainKeys)[key]
    if(action)run(ed,action).catch(ed.fail)
    else if(ctrl)return
    else if(penKeys[key])usePen(ed,penKeys[key])
    else if(key==='f')openStamps(ed)
    else if(['w','s'].includes(key))adjust(ed,'diameter',(key==='w'?1:-1)*(ev.shiftKey?1:.1))
    else if(['e','d'].includes(key))adjust(ed,'alpha',(key==='e'?1:-1)*(ev.shiftKey?10:1))
    else if([',','.','<','>'].includes(key))adjust(ed,'rotation',('>.'.includes(key)?1:-1)*(ev.altKey?1:15))
    else return
    ev.preventDefault()
  }
}

// Drag a saved map onto another to move its whole branch there.
function installBranchDrag(ed:Session){
  const {root}=ed,{records,row,index}=ed.atlas,type='application/x-atlas-map'
  const chartAt=(ev:Event)=>(ev.target as HTMLElement).closest<HTMLElement>('[data-chart]')
  root.ondragstart=ev=>{
    const from=chartAt(ev)?.dataset.chart
    if(from)ev.dataTransfer?.setData(type,from)
  }
  root.ondragover=ev=>{if(chartAt(ev))ev.preventDefault()}
  root.ondrop=ev=>{
    ev.preventDefault()
    const to=chartAt(ev)?.dataset.chart,from=ev.dataTransfer?.getData(type)
    if(!from||!to||!index.has(from)||!index.has(to)||from===to||ed.saving)return
    if(ed.dirty)return ed.message('Save the map before moving a branch.')
    try{ed.host.save(reparent(records,from,to),row.id).catch(ed.fail)}catch(error){ed.fail(error)}
  }
}

// Clicks and changes bubble to the root, so buttons can be redrawn freely.
export function installControls(ed:Session){
  const {root}=ed
  installBranchDrag(ed)
  root.onclick=ev=>{
    const b=(ev.target as Element).closest('button')
    if(!b||ed.saving)return
    const {pen,site,chart,map,removeMap:doomed}=b.dataset
    if(pen){usePen(ed,pen);return}
    if(site){const s=ed.chart.shapes.find(s=>s.id===site);if(s)focusOn(ed,s);return}
    if(doomed){removeMap(ed,doomed).catch(ed.fail);return}
    if(chart)navigate(ed,chart)
    if(map)run(ed,map).catch(ed.fail)
  }
  root.oninput=ev=>{
    if((ev.target as HTMLElement).id!=='mapTitle')return
    mark(ed);ed.message('Editing map name')
    root.querySelectorAll('[data-chart][aria-current]').forEach(n=>n.textContent=ed.el('mapTitle').value)
  }
  root.onchange=ev=>{fieldChanged(ed,ev.target as HTMLInputElement)}
}
