// The windows of the Gear chapter: how many and for how much, choosing an item, and a look at one.
import {escape as e} from '../../core/journal.ts'
import {brewOf} from '../library/catalog.ts'
import type {Item} from '../library/data.ts'
import {pageOf,sheetOf} from '../library/pages.ts'
import {textOf} from '../library/catalog.ts'
import {copper,price} from '../library/ui.ts'
import {itemFigure} from './face.ts'
import {looseId,nameOf,type Stack} from './holding.ts'
import {act,box,money,options,pickOne,tierBadge,type Store} from './parts.ts'
import {basesOf,madeFrom,versions,worthOf} from './worth.ts'

/** A window of its own above the page. It gives the keyboard back to where it was. */
function open(id:string,title:string,html:string,name=''){
  document.getElementById(id)?.remove()
  const dialog=document.createElement('dialog'),from=document.activeElement as HTMLElement|null
  // The page may be drawn again under it. The same button is then another element.
  const back=from?.dataset.gear?`[data-gear="${from.dataset.gear}"][data-key="${CSS.escape(from.dataset.key??'')}"]`:''
  dialog.id=id
  dialog.className='gear-window'+(name?' '+name:'')
  dialog.setAttribute('aria-labelledby',id+'-title')
  dialog.innerHTML=`<div class="split"><h2 id="${id}-title">${e(title)}</h2><button type="button" value="close">Close</button></div>${html}`
  dialog.addEventListener('click',ev=>{if((ev.target as Element).closest('button')?.value==='close')dialog.close()})
  dialog.onclose=()=>{
    dialog.remove()
    const to=from?.isConnected?from:back?document.querySelector<HTMLElement>(back):undefined
    to?.focus({preventScroll:true})
  }
  document.body.append(dialog)
  dialog.showModal()
  return dialog
}

// ---- How many, to whom, for how much
export type Deal={who?:string,qty:number,/** Not a number when nobody names a price. */ each:number,note:string}
export type Ask={title:string,button:string,/** Who can get it, or buy it. */ who?:{label:string,list:[string,string][],now?:string},
  /** No more than this. */ most?:number,qty?:number,each?:number|'unknown',/** A price may be left out. */ blank?:boolean,eachLabel?:string,/** One sum, such as coins that are spent. */ sum?:string,note?:string,noteLabel?:string,
  hint?:string,/** Says what the numbers come to. */ tell?:(d:Deal)=>string,done:(d:Deal)=>Promise<void>}
export function askDeal(a:Ask){
  const priced=a.each!==undefined
  const dialog=open('deal',a.title,`<form class="stack">${a.hint?`<p>${e(a.hint)}</p>`:''}<div class="form-grid">
    ${a.who?pickOne('who',a.who.label,a.who.list,a.who.now):''}
    ${a.most!==undefined||a.qty!==undefined?box('qty',a.most!==undefined&&a.most>1?`How many (of ${a.most})`:'How many',a.qty??1,{type:'number',min:0,max:a.most,step:1,inputmode:'numeric'}):''}
    ${priced?box('each',a.eachLabel??'Price each',a.each==='unknown'?'':price(a.each),{placeholder:'2 gp 5 sp'}):''}
    ${a.sum!==undefined?box('sum',a.sum,'',{placeholder:'25 gp'}):''}${a.note!==undefined?box('note',a.noteLabel??'Note',a.note,{maxlength:200}):''}</div>
    <p class="tell" aria-live="polite"></p><p class="error" role="alert"></p><div class="actions"><button type="submit" class="primary">${e(a.button)}</button></div></form>`)
  const form=dialog.querySelector('form')!,val=(name:string)=>form.querySelector<HTMLInputElement>(`[name=${name}]`)?.value??''
  const read=():Deal=>({who:val('who')||undefined,qty:val('qty')===''?a.qty===undefined&&a.most===undefined?1:NaN:Number(val('qty')),each:copper(val('each')||val('sum')||(priced||a.sum!==undefined?'':'0')),note:val('note')})
  const tell=()=>{const d=read();form.querySelector('.tell')!.textContent=a.tell&&Number.isSafeInteger(d.qty)&&Number.isFinite(d.each)?a.tell(d):''}
  form.oninput=()=>{form.querySelector('.error')!.textContent='';tell()}
  let busy=false
  form.onsubmit=ev=>{
    ev.preventDefault()
    if(busy)return
    const fail=(text:string,name:string)=>{form.querySelector('.error')!.textContent=text;form.querySelector<HTMLInputElement>(`[name=${name}]`)?.select()}
    const d=read()
    if(!Number.isSafeInteger(d.qty)||d.qty<0||a.most!==undefined&&d.qty>a.most)return fail(a.most!==undefined&&d.qty>a.most?`There ${a.most===1?'is':'are'} only ${a.most}.`:'Enter how many, as a whole number.','qty')
    const open=priced&&(d.qty===0||a.blank&&!val('each').trim())
    if(!open&&(priced||a.sum!==undefined)&&(!Number.isSafeInteger(d.each)||d.each<0))return fail('Enter an amount such as 12 gp 3 sp.',priced?'each':'sum')
    busy=true
    a.done(d).then(()=>dialog.close(),err=>{form.querySelector('.error')!.textContent=err instanceof Error?err.message:String(err)}).finally(()=>{busy=false})
  }
  tell()
  const first=form.querySelector<HTMLInputElement>('select,input')
  first?.focus()
  if(first instanceof HTMLInputElement)first.select()
}

// ---- Choosing an item
const shown=40
/** Searches the rule book and the homebrew together, homebrew first. What has no entry can be written down. */
export function chooseItem(store:Store,title:string,chosen:(s:Stack)=>Promise<void>|void,{loose=true}={}){
  const dialog=open('choose',title,`<label class="find-item"><span>Search the rule book and your homebrew</span><input type="search" name="find" autocomplete="off"></label><p class="error" role="alert"></p><ul class="choices-list"></ul>
    ${loose?`<details class="loose"><summary>Something without an entry</summary><form class="form-grid">${box('title','What is it','',{maxlength:200,placeholder:'A letter with a broken seal'})}${box('worth','Worth, if anything','',{placeholder:'25 gp'})}${box('count','How many',1,{type:'number',min:1,step:1})}<div class="actions"><button type="submit">Add it</button></div></form></details>`:''}`)
  const list=dialog.querySelector<HTMLElement>('.choices-list')!,find=dialog.querySelector<HTMLInputElement>('[name=find]')!,error=dialog.querySelector('.error')!
  let hits:Item[]=[],busy=false
  const draw=()=>{
    const words=find.value.trim().toLowerCase()
    const rank=(x:Item)=>{const t=x.title.toLowerCase();return t.startsWith(words)?0:t.includes(words)?1:2}
    hits=store.items.filter(x=>!words||textOf(x).includes(words)).map(x=>({x,at:words?rank(x):0})).sort((a,b)=>a.at-b.at).slice(0,shown).map(({x})=>x)
    list.innerHTML=hits.map((x,i)=>{
      const all=versions(x),bases=basesOf(x,equipmentOf(store))
      const which=all.length>1?`<select name="as" aria-label="Which ${e(x.title)}">${options(all.map((v):[string,string]=>[v.as??'',v.as??x.title]))}</select>`:''
      const base=bases.length>1?`<select name="base" aria-label="Made from">${options(bases.map((b):[string,string]=>[b.id,b.title]))}</select>`:''
      return `<li class="goods" data-at="${i}">${store.thumb({id:x.id,title:x.title,qty:1})}<div class="goods-words"><p class="goods-name">${e(x.title)}${tierBadge(all.length===1?all[0].tier:undefined)}</p>
        <small>${e([x.custom?'Homebrew':'',String(x.group).replace(/ \(.*/,'')].filter(Boolean).join(' · '))}</small>${which||base?`<div class="which">${which}${base}</div>`:''}</div>
        <div class="goods-figure">${all.length===1&&!base?money(worthOf(x)):''}</div><div class="goods-actions"><button type="button" value="choose" aria-label="Choose ${e(x.title)}">Choose</button></div></li>`
    }).join('')||'<li class="empty">Nothing of that name.</li>'
  }
  const done=(s:Stack)=>{
    if(busy)return
    busy=true
    Promise.resolve().then(()=>chosen(s)).then(()=>dialog.close(),err=>{error.textContent=err instanceof Error?err.message:String(err)}).finally(()=>{busy=false})
  }
  const take=(li:HTMLElement)=>done(stackFrom(store,hits[Number(li.dataset.at)],li.querySelector<HTMLSelectElement>('[name=as]')?.value,li.querySelector<HTMLSelectElement>('[name=base]')?.value))
  find.oninput=draw
  find.onkeydown=ev=>{if(ev.key==='Enter'){ev.preventDefault();const first=list.querySelector<HTMLElement>('[data-at]');if(first)take(first)}}
  list.onclick=ev=>{const b=(ev.target as Element).closest('button');if(b?.value==='choose')take(b.closest('li')!)}
  const form=dialog.querySelector('form')
  if(form)form.onsubmit=ev=>{
    ev.preventDefault()
    const v=(n:string)=>form.querySelector<HTMLInputElement>(`[name=${n}]`)!.value.trim(),worth=v('worth')?copper(v('worth')):undefined,qty=Number(v('count'))
    if(!v('title')){error.textContent='Write down what it is.';return}
    if(worth!==undefined&&!Number.isSafeInteger(worth)){error.textContent='Enter an amount such as 12 gp 3 sp.';return}
    if(!Number.isSafeInteger(qty)||qty<1){error.textContent='Enter how many, as a whole number.';return}
    done({id:looseId(),title:v('title'),qty,...worth===undefined?{}:{worth}})
  }
  draw()
  find.focus()
}
const equipmentOf=(store:Store)=>store.items.filter(x=>x.id.startsWith('equipment/'))
/** One of an item, in the strength and made from what was chosen. */
export function stackFrom(store:Pick<Store,'item'|'items'>,x:Item,as?:string,baseId?:string):Stack{
  const all=versions(x),v=all.find(o=>o.as===as)??all[0],base=baseId?store.item(baseId):undefined,made=base?madeFrom(x,v,base):v
  return {id:x.id,title:x.title,qty:1,...made.as?{as:made.as}:{},...base?{worth:worthOf(x,made)}:{}}
}

// ---- A look at an item
export function peek(store:Store,id:string,as:string|undefined,openIn:(id:string)=>void){
  const x=store.item(id)
  if(!x)return
  const row=x.custom?store.row(id):undefined
  const page=pageOf('item',sheetOf(x,brewOf(row)),{custom:!!x.custom,source:x.custom?'Homebrew':'SRD 5.2.1, Wizards of the Coast LLC, CC BY 4.0'})
  const dialog=open('peek',as&&as!==x.title?as:x.title,`<div class="peek">${itemFigure(x,store.pictureOf(x))}<div>${page}<div class="actions">${act('open-item','Open in Wares',id)}</div></div></div>`,'wide')
  dialog.querySelector<HTMLElement>('[data-gear=open-item]')!.onclick=()=>{dialog.close();openIn(id)}
}
export {nameOf}
