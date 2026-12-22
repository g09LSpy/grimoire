import type {Point} from '../model.ts'
import {execute,suppress,type Desk} from './context.ts'
import {resetDrag} from './handles.ts'
import {clearDraft,finishDraft} from './plot.ts'

const arrows:Record<string,Point>={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]}
const controls:Record<string,string>={d:'duplicate','[':'back',']':'front'}

function editDraft(desk:Desk,key:string){
  if(key==='enter')finishDraft(desk)
  else if(key==='escape'||desk.knots.length===1){clearDraft(desk);desk.c.message('Path cancelled')}
  else desk.knots.pop()
}
function nudge({c}:Desk,ev:KeyboardEvent){
  const [x,y]=arrows[ev.key],d=c.step()*(ev.shiftKey?10:ev.altKey?.1:1)
  c.move(x*d,y*d)
}
// Returns false for a key that belongs to someone else.
function press(desk:Desk,ev:KeyboardEvent){
  const {c}=desk,tool=c.tool.value
  const ctrl=ev.ctrlKey||ev.metaKey,plain=!ctrl&&!ev.altKey,key=ev.key.toLowerCase()
  if(desk.draft&&(['enter','escape','backspace'].includes(key)||ctrl&&key==='z'))editDraft(desk,key)
  else if(plain&&['l','r'].includes(key)){
    desk.plot.checked=true;c.usePen(key==='l'?'road':'region')
    c.message('Click each node · Enter to finish · Esc cancels')
  }else if(Object.hasOwn(arrows,ev.key)&&c.selected.size&&tool==='select')nudge(desk,ev)
  else if(ctrl&&Object.hasOwn(controls,key)){if(!ev.repeat)execute(c,controls[key])}
  else if(plain&&key==='o')c.usePen(desk.lastStamp)
  else if(plain&&key==='x'&&['coast','cutout'].includes(tool)){if(!ev.repeat)c.usePen(tool==='coast'?'cutout':'coast')}
  else return false
  return true
}

export function installShortcuts(desk:Desk){
  const {c}=desk,{stage}=c
  stage.addEventListener('keydown',ev=>{
    if(ev.isComposing||ev.defaultPrevented||ev.target!==stage)return
    if(desk.drag){
      if(ev.key==='Escape'){
        const moving=desk.drag.mode==='move'
        resetDrag(desk)
        // The editor cancels the stroke underneath a move.
        if(moving)return
      }
      suppress(ev);return
    }
    desk.queue()
    if(ev.code==='Space'){desk.holdSpace=true;return}
    if(!c.busy()&&press(desk,ev))suppress(ev)
  },true)
  stage.addEventListener('keyup',ev=>{if(ev.code==='Space'){desk.holdSpace=false;desk.queue()}})
}
