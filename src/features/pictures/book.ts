// All pictures in one place: what the DM chose, and every painting of the app that could be replaced.
import {escape as e} from '../../core/journal.ts'
import type {VaultRecord as Row} from '../../sync/vault.ts'
import {isReplaced,shown,type Plate} from '../../ui/art.ts'
import {pictureOf} from '../campaign/ui.ts'
import {artId,artKey,chosenPictures,findPlates,groupOf,groups,plateName,type Group} from './own.ts'

const step=60
const place={group:'chapters' as Group|'yours',query:'',shown:step}
const tile=(key:string,name:string,src:string|undefined,group:string,mine:boolean)=>
  `<li><button type="button" data-action="picture" data-id="${e(key)}" data-group="${group}">${src?`<img src="${e(src)}" alt="" loading="lazy" decoding="async">`:''}
    <span>${e(name)}</span>${mine?'<span class="badge">Yours</span>':''}</button></li>`
const plateTile=(p:Plate)=>tile(artKey(p.id),plateName(p),shown(p).file,groupOf(p),isReplaced(p.id))

function results(rows:Row[]){
  const words=place.query.trim().toLowerCase()
  if(place.group!=='yours')return findPlates(place.group,words).map(p=>()=>plateTile(p))
  return chosenPictures(rows).filter(k=>k.title.toLowerCase().includes(words)).map(k=>()=>{
    const id=artId(k.key),p=id?findPlates('','').find(x=>x.id===id):undefined
    return p?plateTile(p):tile(k.key,k.title,pictureOf(k.row),k.key.startsWith('monsters/')?'creatures':'yours',true)
  })
}
export function bookView(rows:Row[]){
  const mine=chosenPictures(rows).length
  const button=(id:string,name:string,count:number)=>`<button type="button" data-book="${id}"${place.group===id?' aria-current="true"':''}>${name}<span class="count">${count}</span></button>`
  return `<section class="picture-book"><p>Press a picture to put your own in its place, or to take another one of the app. Everything you change is part of this campaign, and goes along in every backup.
    Creatures, items, people and notes have the same button on their own page.</p>
    <nav class="tabs" aria-label="Groups of pictures">${button('yours','Yours',mine)}${groups.map(([id,name])=>button(id,name,findPlates(id,'').length)).join('')}</nav>
    <label class="find-picture">Search<input type="search" id="book-query" value="${e(place.query)}" autocomplete="off" placeholder="Name, or what it shows"></label>
    <div id="book"></div></section>`
}
export function mountBook(root:HTMLElement,rows:Row[]){
  const book=root.querySelector<HTMLElement>('#book')
  if(!book)return
  const draw=()=>{
    const all=results(rows),left=all.length-place.shown
    book.innerHTML=all.length?`<ul class="tiles">${all.slice(0,place.shown).map(tile=>tile()).join('')}</ul>${left>0?`<div class="actions"><button type="button" data-book="more">Show more (${left} left)</button></div>`:''}`:
      `<p class="empty">${place.group==='yours'&&!place.query?'You have not changed a picture yet.':'No picture of the app by that name. Something without a picture gets one on its own page.'}</p>`
  }
  draw()
  root.querySelector<HTMLInputElement>('#book-query')!.oninput=ev=>{
    place.query=(ev.target as HTMLInputElement).value
    place.shown=step
    draw()
  }
  root.querySelector<HTMLElement>('.picture-book')!.onclick=ev=>{
    const button=(ev.target as Element).closest<HTMLElement>('[data-book]'),id=button?.dataset.book
    if(!id)return
    if(id==='more'){
      const from=place.shown
      place.shown+=step
      draw()
      book.querySelectorAll<HTMLElement>('.tiles button')[from]?.focus()
      return
    }
    Object.assign(place,{group:id,shown:step})
    for(const b of root.querySelectorAll('[data-book][aria-current]'))b.removeAttribute('aria-current')
    button!.setAttribute('aria-current','true')
    draw()
  }
}
