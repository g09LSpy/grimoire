// What the parts of the Gear chapter share: the entries as they are now, and small pieces of markup. Data in, HTML out.
import {escape as e} from '../../core/journal.ts'
import type {VaultRecord as Row} from '../../sync/vault.ts'
import {attrs,icon} from '../../ui/components.ts'
import {plateOf} from '../campaign/ui.ts'
import {custom,type Item} from '../library/data.ts'
import {isPicture,pictureRows} from '../library/pictures.ts'
import {price} from '../library/ui.ts'
import {tableLibrary} from '../tables/sources.ts'
import {thumb} from './face.ts'
import {isLoose,nameOf,type Stack} from './holding.ts'
import {isFree,type Chance,type Source} from './pool.ts'
import {tierOf,versions,worthOf} from './worth.ts'

export const byName=(a:{title:string},b:{title:string})=>a.title.localeCompare(b.title,undefined,{numeric:true})
/** Everything a page of this chapter reads, made anew after each save. */
export function openStore(rows:Row[],official:Item[],equipment:Item[],image:(id?:string)=>string|undefined){
  const own=rows.filter(r=>r.kind==='Gear').map(custom),items=[...own,...official],byId=new Map(items.map(x=>[x.id,x])),rowsById=new Map(rows.map(r=>[r.id,r]))
  const pictures=pictureRows(rows.filter(isPicture))
  const item=(id:string)=>byId.get(id)
  /** The DM's own picture, or the painting of the app that was chosen for it. */
  const pictureOf=(x?:Item)=>{const r=x&&(x.custom?rowsById:pictures).get(x.id);return r&&(image(r.imageId)??plateOf(r)?.file)}
  /** Homebrew that has another name by now goes by that name everywhere. */
  const live=<T extends Named>(s:T):T=>{
    const now=item(s.id)?.title
    return !now||now===s.title?s:{...s,title:now,...s.as?{as:s.as.replace(s.title,()=>now)}:{}}
  }
  return {
    rows,items,item,pictureOf,row:(id:string)=>rowsById.get(id),
    campaign:rows.find(r=>r.kind==='Campaign'),heroes:rows.filter(r=>r.kind==='Characters').sort(byName),
    live,name:(s:Named)=>nameOf(live(s)),
    /** What one of them is worth in copper. Undefined when nobody can say. */
    value:(raw:Named&Pick<Stack,'worth'>):number|undefined=>{
      const s=live(raw),x=item(s.id)
      return s.worth??(!x||!s.as&&versions(x).length>1?undefined:worthOf(x,s.as))
    },
    tier:(s:Named)=>{const x=item(s.id);return x&&tierOf(x,live(s).as)},
    thumb:(s:Stack)=>{const x=item(s.id);return thumb(s,x,pictureOf(x))},
    chance:(source:Source,recent:string[]):Chance=>({library:tableLibrary(rows).library,items:items.filter(x=>isFree(x,rowsById.get(x.id))),equipment,source,recent})
  }
}
type Named=Pick<Stack,'id'|'title'|'as'>
export type Store=ReturnType<typeof openStore>
export const stashName='Party stash'
export const ownerName=(r:Row)=>r.kind==='Campaign'?stashName:r.title

export type More=Record<string,string|number|boolean|undefined>
/** A button of the chapter itself. Those with data-action belong to the app. */
export const act=(op:string,label:string,key='',cls='',name='',more:More={})=>
  `<button type="button"${attrs({class:cls||undefined,'data-gear':op,'data-key':key,'aria-label':name||undefined,title:name||undefined,...more})}>${label}</button>`
export const options=(list:readonly (readonly [string,string])[],now='')=>list.map(([v,text])=>`<option value="${e(v)}"${v===now?' selected':''}>${e(text)}</option>`).join('')
export const pickOne=(name:string,label:string,list:readonly (readonly [string,string])[],now='',cls='')=>
  `<label${cls?` class="${cls}"`:''}><span>${e(label)}</span><select name="${e(name)}">${options(list,now)}</select></label>`
export const box=(name:string,label:string,value:unknown='',more:More={})=>`<label><span>${e(label)}</span><input${attrs({name,value:String(value??''),autocomplete:'off',...more})}></label>`
export const money=(cp?:number,none='no price')=>cp===undefined?`<span class="unpriced">${none}</span>`:e(price(cp))
export const tierBadge=(tier?:string)=>tier?`<span class="tier" data-tier="${e(tier.toLowerCase().replace(' ','-'))}">${e(tier)}</span>`:''
/** The name of a thing. With an entry behind it, it opens that entry. */
export const nameButton=(store:Store,s:Stack)=>{
  const x=store.item(s.id),name=e(nameOf(s))
  return x?act('peek',name,s.id+'|'+(s.as??''),'link'):`<span class="plain-name">${name}</span>`
}
export const describe=(store:Store,s:Stack)=>{
  const x=store.item(s.id),group=String(x?.group??'').replace(/ \(.*/,'')
  return [x?.custom?'Homebrew':'',x?.custom&&group==='Custom'?'':group,!x&&!isLoose(s.id)?'Its entry is gone':'',s.note?'“'+s.note+'”':''].filter(Boolean).join(' · ')
}
/** One line of goods: picture, name, what it is, worth, buttons. */
export const goodsRow=(store:Store,raw:Stack,{figureHtml='',actionsHtml='',key='',cls='',countHtml}:{figureHtml?:string,actionsHtml?:string,key?:string,cls?:string,countHtml?:string}={})=>{
  const s=store.live(raw)
  return `<li class="goods${cls?' '+cls:''}"${attrs({'data-line':key||undefined})}>${store.thumb(s)}<div class="goods-words"><p class="goods-name">${countHtml??(s.qty>1?`<b class="count-of">${s.qty}</b> `:'')}${nameButton(store,s)}${tierBadge(store.tier(s))}</p>
  <small>${e(describe(store,s))}</small></div><div class="goods-figure">${figureHtml}</div>${actionsHtml?`<div class="goods-actions">${actionsHtml}</div>`:''}</li>`
}
export const blank=(title:string,text:string,actionsHtml='')=>`<div class="blank"><h3>${e(title)}</h3><p>${e(text)}</p>${actionsHtml?`<div class="actions">${actionsHtml}</div>`:''}</div>`
export {icon}
