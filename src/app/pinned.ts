// An entry pinned beside the page, with its width slider.
import {$,btn,panel,prose} from './markup.ts'
import type {VaultRecord as Row} from '../sync/vault.ts'

export function besidePinned(body:string,pin?:Row){
  if(!pin)return body
  const width=Number(localStorage.getItem('width')||36)
  const content=prose(pin.body)+pin.notes.map(n=>prose(n.text)).join('')+
    '<input id="width" aria-label="Panel width" type="range" min="25" max="60" value="'+width+'">'+
    `<div class="actions">${btn('open','Open',pin.id)}${btn('pin','Unpin')}</div>`
  return `<div class="columns pinned"><div>${body}</div><div class="stack">${panel(pin.title,content)}</div></div>`
}

export function bindPinnedWidth(){
  const width=$<HTMLInputElement>('#width')
  if(!width)return
  const resize=()=>{
    document.body.style.setProperty('--side',width.value+'%')
    localStorage.setItem('width',width.value)
  }
  width.oninput=resize
  resize()
}
