// Markup shared by the builder steps, the sheet and the roster. Everything is escaped here.
import {escape as e,markdown} from '../../core/journal.ts'
import {abilities as A,derive,subclassIn} from './engine.ts'
import type {Hero} from './draft.ts'
import {list,type Catalog} from './lists.ts'

export const plus=(n:number)=>n>=0?'+'+n:String(n)
export const button=(key:string,label:string,cls='')=>
  `<button type="button" class="${cls}" data-hero="${e(key)}">${e(label)}</button>`
const options=(a:string[],v:string)=>[...new Set([...a,v])]
  .map(x=>`<option value="${e(x)}" ${x===v?'selected':''}>${e(x||'Choose…')}</option>`).join('')
export const select=(key:string,label:string,a:string[],v:string)=>
  `<label>${e(label)}<select data-h="${e(key)}">${options(a,v)}</select></label>`
export const input=(key:string,label:string,v:unknown,type='text')=>
  `<label>${e(label)}<input data-h="${e(key)}" type="${type}" value="${e(v)}"></label>`
export const area=(key:string,label:string,v:string)=>
  `<label class="hero-wide">${e(label)}<textarea data-h="${key}">${e(v)}</textarea></label>`
export const check=(key:string,label:string,b:boolean)=>
  `<label><input type="checkbox" data-h="${e(key)}" ${b?'checked':''}> ${e(label)}</label>`
export const stats=(o:Record<string,unknown>)=>'<div class="hero-stats">'+
  Object.entries(o).map(([k,v])=>'<div><small>'+e(k)+'</small><strong>'+e(v)+'</strong></div>').join('')+'</div>'

export const portrait=(c:Hero)=>/^data:image\/jpeg;base64,[a-zA-Z0-9+/=]+$/.test(c.portrait)?
  '<img width="112" alt="Character portrait" src="'+e(c.portrait)+'">':''

export const summary=(c:Hero)=>[c.species,...[...new Set(c.levels)].map(k=>k+' '+c.levels.filter(x=>x===k).length),
  ...new Set([...[...new Set(c.levels)].map(k=>subclassIn(c,k)),c.subclass])].filter(Boolean).join(' · ')

export const strip=(c:Hero,d=derive(c))=>stats({
  Level:d.level,HP:(c.current||d.hp)+' / '+d.hp,AC:d.ac,Initiative:plus(d.initiative),
  Proficiency:plus(d.pb),Speed:d.speed+' ft.',Perception:d.passive,Insight:d.insight,Investigation:d.investigation,Attack:plus(d.attack),
  'Spell DC':d.casters.length?[...new Set(d.casters.map(x=>x.dc))].join(' / '):d.dc
})

export const totalScores=(c:Hero)=>Object.fromEntries(A.map((a,i)=>[a,c.scores[i]+c.bonus[i]]))

// The library text behind a chosen option, folded away.
export function lore(data:Catalog,c:Hero,group:string,name:string){
  const r=list(data,c,group).find(x=>x.title===name)
  return r?'<details><summary>'+e(name)+' · Reference</summary><div class="writing">'+markdown(r.body)+'</div></details>':''
}
