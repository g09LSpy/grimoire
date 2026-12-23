// Small pieces of markup that every screen of the Combat tab uses. Everything is escaped here.
import {escape as e} from '../../core/journal.ts'
import {signed} from '../../homebrew/calc.ts'
import type {Roll} from '../library/stat-rolls.ts'

export const war=(op:string,label:string,key='',cls='',more='')=>
  `<button type="button" data-war="${op}" data-key="${e(key)}"${cls?` class="${cls}"`:''}${more?' '+more:''}>${e(label)}</button>`
export const iconButton=(op:string,label:string,iconHtml:string,key='',more='')=>
  `<button type="button" data-war="${op}" data-key="${e(key)}" aria-label="${e(label)}" title="${e(label)}"${more?' '+more:''}>${iconHtml}</button>`
export const number=(name:string,label:string,value:unknown='',more='')=>
  `<label>${e(label)}<input name="${name}" type="number" inputmode="numeric" value="${e(value??'')}" ${more}></label>`
export const options=(all:[string,string][],now='')=>all.map(([v,text])=>`<option value="${e(v)}"${v===now?' selected':''}>${e(text)}</option>`).join('')
/** A d20 or any dice that go to the tray, in the same form as the numbers of a stat block. */
export const rollButton=(roll:Roll,text:string,cls='roll')=>
  `<button type="button" class="${cls}" data-lib="dice" data-key="${e(JSON.stringify(roll))}" title="${e('Roll '+roll.label)}">${e(text)}</button>`
export const bonusRoll=(label:string,bonus:number)=>rollButton({kind:'d20',label,bonus},signed(bonus))
/** Marks that can be tapped. Those before `spent` are used up. */
export const pips=(op:string,key:string,label:string,count:number,spent:number)=>
  `<span class="pips" role="group" aria-label="${e(label)}">${Array.from({length:count},(_,i)=>{
    const used=i<spent
    return `<button type="button" data-war="${op}" data-key="${e(key+'|'+(used&&i===spent-1?i:i+1))}" aria-pressed="${used}" aria-label="${e(label+' '+(i+1)+(used?', used':', free'))}"></button>`
  }).join('')}</span>`
