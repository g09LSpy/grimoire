// The treasure page: what is rolled, what waits to be found, and where it goes.
import {escape as e} from '../../core/journal.ts'
import type {VaultRecord as Row} from '../../sync/vault.ts'
import {icon} from '../../ui/components.ts'
import {foes} from '../campaign/engine.ts'
import {price} from '../library/ui.ts'
import {isEncounter} from '../session/plan.ts'
import {act,box,byName,goodsRow,money,pickOne,type Store} from './parts.ts'
import {sources,type Source} from './pool.ts'
import {budgetOf,explained,hoardOf,lineKinds,sizes,stackOf,worthOfLine,type Ask,type Line,type Size} from './treasure.ts'
import {places,type Place} from './words.ts'

export type TreasureDraft={/** Which treasure this is, also in the steps back. */ draft?:string,title:string,place:Place,size:Size,/** The fight it is for. */ fight:string,/** Written by hand when there are no characters, or for others than all of them. */ level:number,heads:number,own:boolean,
  generosity:number,source:Source,lines:Line[],/** The entry it was opened from. */ from?:string}
export const generous=[['50','Meagre'],['100','Usual'],['150','Generous'],['200','Lavish']] as const
export const fightsOf=(rows:Row[])=>rows.filter(r=>isEncounter(r)&&foes(r).length).sort((a,b)=>b.updatedAt.localeCompare(a.updatedAt))
export const xpOfFight=(r?:Row)=>r?foes(r).reduce((n,f)=>n+(Number(f.xp)||0)*f.count,0):0
const levelOf=(r:Row)=>{const l=(r.fields.hero as {levels?:unknown}|undefined)?.levels;return Array.isArray(l)&&l.length?Math.min(20,l.length):undefined}
export const partyLevels=(heroes:Row[])=>heroes.map(levelOf).filter(n=>n!==undefined)
export function askOf(d:TreasureDraft,store:Pick<Store,'heroes'|'row'>):Ask{
  const known=partyLevels(store.heroes)
  return {place:d.place,size:d.size,generosity:d.generosity,xp:d.size==='fight'?xpOfFight(store.row(d.fight)):undefined,party:d.own||!known.length?Array<number>(d.heads).fill(d.level):known}
}
export const kindLabel=(k:string)=>lineKinds.find(([id])=>id===k)![1]
const placeName=(p:Place)=>places.find(([id])=>id===p)![1]

export function lineRow(store:Store,l:Line,given=false){
  const name=l.kind==='coins'?'the coins':store.name(l),each=l.worth??store.value(l)
  const tools=given?'':act('roll-line',icon('dice'),l.key,'die square','Roll another '+kindLabel(l.kind).toLowerCase()+' instead of '+name,{disabled:!!l.locked})+
    act('lock-line',icon(l.locked?'lock':'unlock'),l.key,'lock square',(l.locked?'Let go of ':'Keep ')+name,{'aria-pressed':String(!!l.locked)})+
    act('give-line','Give',l.key,'','Give '+name+' to somebody')+act('edit-line',icon('edit'),l.key,'quiet square','Change or remove '+name)
  if(l.kind==='coins')return `<li class="goods coins" data-line="${e(l.key)}"><span class="thumb">${icon('gear-coins')}</span><div class="goods-words"><p class="goods-name">Coins</p><small>${e(l.note??'')}</small></div>
    <div class="goods-figure">${e(price(l.worth))}</div><div class="goods-actions">${tools}</div></li>`
  return goodsRow(store,stackOf(l),{key:l.key,figureHtml:money(each,'you decide')+(l.qty>1&&each?'<small>each</small>':''),actionsHtml:tools})
}
const total=(store:Store,lines:Line[])=>lines.reduce((n,l)=>n+worthOfLine(l,store.value),0)

export function treasureView(store:Store,d:TreasureDraft,{back,evening}:{back:boolean,evening?:string}){
  const fights=fightsOf(store.rows),known=partyLevels(store.heroes),ask=askOf(d,store),opened=d.from?store.row(d.from):undefined,given=opened&&hoardOf(opened)?.given
  const kept=store.rows.filter(r=>hoardOf(r)).sort((a,b)=>Number(!!hoardOf(a)!.given)-Number(!!hoardOf(b)!.given)||b.updatedAt.localeCompare(a.updatedAt))
  const numbers=d.own||!known.length
  const enough=d.size!=='fight'||budgetOf(ask).value>0
  return `<div class="treasure">${opened?`<div class="page-top">${act('new-treasure','‹ A new treasure')}<div class="actions">${evening?act('tonight-hoard',e('Plan for '+evening),opened.id):''}${act('open','Notes and history',opened.id)}</div></div>
      <h2 tabindex="-1">${e(opened.title)}</h2>${given?`<p class="hint">Handed out on ${e(new Date(given).toLocaleDateString('en-GB',{day:'numeric',month:'long'}))}.</p>`:''}`:''}
    ${given?`<ul class="goods-list loot">${d.lines.map(l=>lineRow(store,l,true)).join('')}</ul><div class="actions">${act('again','Let it be found again')}</div>`:`<div class="asks">${pickOne('place','Where it lies',places,d.place)}${pickOne('size','How much',sizes.filter(([s])=>s!=='fight'||fights.length||d.size==='fight'),d.size)}
      ${d.size==='fight'?pickOne('fight','Which fight',fights.map((r):[string,string]=>[r.id,r.title+' ('+xpOfFight(r).toLocaleString('en-GB')+' XP)']),d.fight):''}
      ${known.length?pickOne('who','For',[['party',`The party (level${new Set(known).size>1?'s':''} ${[...new Set(known)].sort((a,b)=>a-b).join(', ')})`],['own','Other numbers']],d.own?'own':'party'):''}
      ${numbers?box('heads','Characters',d.heads,{type:'number',min:1,max:12,inputmode:'numeric'})+box('level','Level',d.level,{type:'number',min:1,max:20,inputmode:'numeric'}):''}
      ${pickOne('generosity','Generosity',generous,String(d.generosity))}${pickOne('source','Items from',sources,d.source)}
      <div class="rolls">${act('roll-treasure',icon('dice')+(d.lines.length?'Roll again':'Roll a treasure'),'','primary')}${act('undo-roll',icon('back'),'','square','One step back',{disabled:!back})}</div></div>
    <p class="hint">${enough?e(explained(ask)):'Choose a fight with creatures that are worth experience.'}</p><details class="why"><summary>Where do these numbers come from?</summary><p>They are Grimoire’s own, worked out from the rule book’s table for characters who start at a higher level: about 150 gp for each character and level up to 4, 950 gp up to 10, 2,500 gp up to 16. Past 16 the rule book gives no figure, so 5,000 gp is an estimate. Rarer magic comes with higher levels.</p></details>
    ${d.lines.length?`<ul class="goods-list loot">${d.lines.map(l=>lineRow(store,l)).join('')}</ul>`:'<p class="empty">Nothing rolled yet.</p>'}
    <div class="adders" role="group" aria-label="Add to this treasure">${lineKinds.map(([k,label,i])=>act('more-line',icon(i)+label,k,'','Add: '+label.toLowerCase())).join('')}${act('add-line',icon('plus')+'Choose an item')}</div>
    ${d.lines.length?`<div class="keep-bar"><p class="sum"><small>In all</small> ${e(price(total(store,d.lines)))}</p>${store.campaign?act('to-stash','Put it all in the stash','','primary'):''}
      ${opened?act('save-hoard','Save changes'):act('keep-hoard','Keep it for later')}<p class="error" role="alert"></p></div>`:''}`}
    ${kept.length?`<section class="waiting"><h2>Kept for later</h2><ul class="hoards">${kept.map(r=>{
      const h=hoardOf(r)!
      return `<li><button type="button" data-gear="hoard" data-key="${e(r.id)}"${r.id===d.from?' aria-current="true"':''}>${icon('gear-chest')}<span><strong>${e(r.title)}</strong><small>${h.given?'Handed out':[h.place?placeName(h.place):'',h.lines.length===1?'1 thing':h.lines.length+' things',price(total(store,h.lines))].filter(Boolean).join(' · ')}</small></span></button></li>`
    }).join('')}</ul></section>`:''}</div>`
}
