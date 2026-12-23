// What the pages of an evening have in common. Data in, HTML out; every string is escaped here.
import {escape as e} from '../../core/journal.ts'
import type {VaultRecord as Row} from '../../sync/vault.ts'
import {classPortrait} from '../../ui/art.ts'
import {attrs,icon} from '../../ui/components.ts'
import {foes} from '../campaign/engine.ts'
import {fightOf,fightState,guidance} from '../campaign/encounter.ts'
import {secondLook,secondLookText} from '../campaign/difficulty.ts'
import {pictureOf} from '../campaign/ui.ts'
import type {Hero} from '../combat/model.ts'
import type {Rolled,Source} from '../tables/roll.ts'
import {absentOf,field,groups,type Group} from './plan.ts'

export type Scene={
  row:Row,rows:Row[],/** Hit points and the like, once they are loaded. */ heroes?:Map<string,Hero>,
  /** What is typed and not saved yet. */ typed:(name:string)=>string|undefined,
  tables:Source[],table:string,rolled?:Rolled,/** Titles of the rule book for the rewards. */ goods:string[]
}
export const plain=(text:string,most=130)=>{
  // The lines of a list become sentences.
  const s=text.replace(/^\s*[-*•]\s+(.*?)\s*$/gm,(_,line)=>/[.!?…:]$/.test(line)?line:line+'.').replace(/\[\[([^\]]+)\]\]/g,'$1').replace(/[*_#>`]/g,'').replace(/\s+/g,' ').trim()
  return s.length>most?s.slice(0,most).replace(/\s\S*$/,'')+'…':s
}
/** A button of the page itself. The others, with data-action, belong to the app. */
export const eve=(op:string,label:string,key='',cls='',name='')=>
  `<button type="button"${attrs({class:cls||undefined,'data-eve':op,'data-key':key,'aria-label':name||undefined,title:name||undefined})}>${label}</button>`
export const link=(r:Row,cls='quiet')=>`<button type="button" class="${cls}" data-action="open" data-id="${e(r.id)}">${e(r.title||'Untitled')}</button>`
export const tick=(kind:string,key:string,label:string,on:boolean,inner='')=>
  `<label class="tick"><input type="checkbox" data-tick="${e(kind)}" data-key="${e(key)}"${on?' checked':''}><span>${e(label)}${inner}</span></label>`
export const textOf=(s:Scene,name:string)=>s.typed(name)??(name==='*body'?s.row.body:name==='*title'?s.row.title:field(s.row,name))
export const area=(s:Scene,name:string,label:string,hint='',rows=3,quiet=false)=>
  `<label><span class="${quiet?'sr':'field-name'}">${e(label)}</span><textarea data-field="${e(name)}" rows="${rows}" placeholder="${e(hint)}">${e(textOf(s,name))}</textarea></label>`
export const part=(id:string,title:string,note:string,body:string,tools='')=>
  `<section class="part" data-part="${id}"><div class="section-head"><h2 tabindex="-1">${e(title)}</h2>${note?`<span class="note">${e(note)}</span>`:''}${tools?`<div class="tools">${tools}</div>`:''}</div>${body}</section>`

/** One line to write something new, or to name something that is there already. */
export function adder(s:Scene,group:Group,label:string,hint:string,more=''){
  const linked=new Set((s.row.fields.relations as {id:string}[]|undefined??[]).map(l=>l?.id))
  const known=s.rows.filter(r=>groups[group].includes(r.kind)&&!r.fields.done&&!linked.has(r.id)).slice(0,300)
  const titles=[...new Set([...known.map(r=>r.title),...(group==='rewards'?s.goods:[])])]
  return `<form class="add" data-form="add" data-key="${group}"><label class="grow"><span class="sr">${e(label)}</span><input name="title" maxlength="300" autocomplete="off" placeholder="${e(hint)}"${titles.length?` list="eve-${group}"`:''}></label>${more}<button aria-label="${e(label)}">${icon('plus')}Add</button>
    ${titles.length?`<datalist id="eve-${group}">${titles.map(t=>`<option value="${e(t)}">`).join('')}</datalist>`:''}</form>`
}
export const nobody=(text:string)=>`<p class="empty">${e(text)}</p>`

// ---- People and the party
export function face(r:Row){
  const levels=(r.fields.hero as {levels?:unknown}|undefined)?.levels
  const src=pictureOf(r)??(r.kind==='Characters'?classPortrait(Array.isArray(levels)?String(levels[0]??''):String(r.fields.Class??''))?.file:undefined)
  return `<span class="face${src?'':' letter'}" aria-hidden="true">${src?`<img src="${e(src)}" alt="" loading="lazy" decoding="async">`:e([...r.title][0]??'?')}</span>`
}
export const partyOf=(s:Scene)=>s.rows.filter(r=>r.kind==='Characters').sort((a,b)=>a.title.localeCompare(b.title))
/** The levels of those who come, as the encounter builder writes them. */
export function levelsOf(s:Scene){
  const away=new Set(absentOf(s.row))
  return partyOf(s).filter(r=>!away.has(r.id)).map(r=>{
    const sheet=(r.fields.hero as {levels?:unknown}|undefined)?.levels
    return Array.isArray(sheet)&&sheet.length?sheet.length:s.heroes?.get(r.id)?.level
  }).filter(n=>n!==undefined).join(', ')
}

// ---- Encounters
export function encounter(s:Scene,r:Row,tools=''){
  const list=foes(r),fight=fightOf(r,s.rows),state=fightState(fight),party=levelsOf(s),look=secondLook(list,party)
  const label=!list.length?'Set it up':fight.ended?'See how it ended':state==='Not begun'?'Run this fight':'Back to the fight'
  return `<li class="clash${look?.deadly?' deadly':''}"><div><h3>${link(r)}</h3>
    <p>${list.length?e(list.map(f=>(f.count>1?f.count+' × ':'')+f.name).join(', ')):'No foes yet.'}</p>
    ${list.length?`<p><small>${e(party?guidance(list,party).replace(/ \(SRD.*$/,''):'Party levels unknown.')}</small></p>`:''}
    ${look?.notes.length?`<p class="second"><small>${e(secondLookText(list,party))}</small></p>`:''}
    ${state==='Not begun'?'':`<p><small>${e(state)}</small></p>`}</div>
    <div class="actions"><button type="button" class="${list.length&&!fight.ended?'primary':''}" data-action="fight" data-id="${e(r.id)}">${icon('combat')}${label}</button>${tools}</div></li>`
}

// ---- Dice
export function tableOptions(tables:Source[],current:string){
  const origins=['Yours','Homebrew','Starter','Rule book'] as const
  return origins.map(o=>[o,tables.filter(t=>t.origin===o)] as const).filter(([,list])=>list.length)
    .map(([o,list])=>`<optgroup label="${o}">${list.map(t=>`<option value="${e(t.id)}"${t.id===current?' selected':''}>${e(t.title)}</option>`).join('')}</optgroup>`).join('')
}
export function steps(r:Rolled){
  const warned=r.warnings.map(w=>`<p class="error">${e(w)}</p>`).join('')
  return `${r.steps.length>1?`<details class="steps-taken"><summary>How it was rolled</summary><ol>${r.steps.map(x=>`<li><b>${e(x.title)}</b> <small>${e(x.roll)}</small><br>${e(x.text)}</li>`).join('')}</ol></details>`:''}${warned}`
}
