// What the pages of an evening have in common. Data in, HTML out; every string is escaped here.
import {escape as e} from '../../core/journal.ts'
import type {VaultRecord as Row} from '../../sync/vault.ts'
import {classPortrait} from '../../ui/art.ts'
import {attrs,icon} from '../../ui/components.ts'
import {foes,links} from '../campaign/engine.ts'
import {fightOf,fightState,guidance} from '../campaign/encounter.ts'
import {secondLook,secondLookText} from '../campaign/difficulty.ts'
import {pictureOf} from '../campaign/ui.ts'
import type {Hero} from '../combat/model.ts'
import type {Rolled,Source} from '../tables/roll.ts'
import type {Lost} from './desk.ts'
import {absentOf,field,groups,isEncounter,type Group,type Lines} from './plan.ts'

export type Scene={
  row:Row,rows:Row[],/** Hit points and the like, once they are loaded. */ heroes?:Map<string,Hero>,
  /** What is typed and not saved yet. */ typed:(name:string)=>string|undefined,
  /** A name for each line of a list that stays the same while lines come and go. */ tokens:(name:Lines)=>string[],
  /** Words of an earlier visit that did not get into the vault. */ lost:Lost[],
  tables:Source[],table:string,rolled?:Rolled,/** Titles of the rule book for the rewards. */ goods:string[]
}
export const plain=(text:string,most=130)=>{
  // The lines of a list become sentences.
  const s=text.replace(/^\s*[-*•]\s+(.*?)\s*$/gm,(_,line)=>/[.!?…:]$/.test(line)?line:line+'.').replace(/\[\[([^\]]+)\]\]/g,'$1').replace(/[*_#>`]/g,'').replace(/\s+/g,' ').trim()
  return s.length>most?s.slice(0,most).replace(/\s\S*$/,'')+'…':s
}
/** Text with its [[links]] to press. The app opens them. */
export const linked=(text:string)=>e(text).replace(/\[\[([^\[\]<>\n]+)\]\]/g,'<button type="button" class="inline-link" data-link="$1">$1</button>')
/** A button of the page itself. The others, with data-action, belong to the app. */
export const eve=(op:string,label:string,key='',cls='',name='')=>
  `<button type="button"${attrs({class:cls||undefined,'data-eve':op,'data-key':key,'aria-label':name||undefined,title:name||undefined})}>${label}</button>`
export const link=(r:Row,cls='quiet')=>`<button type="button" class="${cls}" data-action="open" data-id="${e(r.id)}">${e(r.title||'Untitled')}</button>`
export const tick=(kind:string,key:string,label:string,on:boolean,labelHtml=e(label))=>
  `<label class="tick"><input type="checkbox" data-tick="${e(kind)}" data-key="${e(key)}"${on?' checked':''}><span>${labelHtml}</span></label>`
export const textOf=(s:Scene,name:string)=>s.typed(name)??(name==='*body'?s.row.body:name==='*title'?s.row.title:field(s.row,name))
export const area=(s:Scene,name:string,label:string,hint='',rows=3,quiet=false)=>
  `<label><span class="${quiet?'sr':'field-name'}">${e(label)}</span><textarea data-field="${e(name)}" rows="${rows}" placeholder="${e(hint)}">${e(textOf(s,name))}</textarea></label>`
export const part=(id:string,title:string,note:string,body:string,tools='')=>
  `<section class="part" data-part="${id}"><div class="section-head"><h2 tabindex="-1">${e(title)}</h2>${note?`<span class="note">${e(note)}</span>`:''}${tools?`<div class="tools">${tools}</div>`:''}</div>${body}</section>`

/** Words that an earlier visit could not save. */
const fieldNames:Record<string,string>={'*body':'Recap','*title':'Title',secret:'Secret',event:'Event'}
export const lostView=(s:Scene)=>s.lost.length?`<div class="recovered" role="alert"><p>These words did not get into the vault last time:</p><ul>${s.lost.map((x,i)=>{
  const name=x.name.split('|')[0]
  return `<li><small>${e(fieldNames[name]??name)}</small><p>${e(x.text)}</p><div class="actions">${eve('words-use','Use these words',String(i))}${eve('words-drop','Drop them',String(i))}</div></li>`}).join('')}</ul></div>`:''

const mostKnown=60
/** Entries that could be picked, those with these letters. A long list is cut, because typing makes it shorter. */
export function known(s:Scene,group:Group,query=''){
  const taken=new Set(links(s.row).map(l=>l.id)),q=query.trim().toLowerCase(),found=new Set<string>()
  const offer=(title:string)=>{if(title.toLowerCase().includes(q))found.add(title)}
  for(const r of s.rows){
    if(found.size>=mostKnown)break
    if(groups[group].includes(r.kind)&&!r.fields.done&&!taken.has(r.id)&&(group!=='fights'||isEncounter(r)))offer(r.title)
  }
  if(group==='rewards')for(const t of s.goods){if(found.size>=mostKnown)break;offer(t)}
  return [...found]
}
export const knownOptions=(titles:string[])=>titles.map(t=>`<option value="${e(t)}">`).join('')
/** One line to write something new, or to name something that is there already. */
export function adder(s:Scene,group:Group,label:string,hint:string,more=''){
  const titles=known(s,group)
  return `<form class="add" data-form="add" data-key="${group}"><label class="grow"><span class="sr">${e(label)}</span><input name="title" maxlength="300" autocomplete="off" placeholder="${e(hint)}"${titles.length?` list="eve-${group}"`:''}></label>${more}<button aria-label="${e(label)}">${icon('plus')}Add</button>
    ${titles.length?`<datalist id="eve-${group}">${knownOptions(titles)}</datalist>`:''}</form>`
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
export function levelsOf(s:Scene):{party:string,unknown:string[]}{
  const away=new Set(absentOf(s.row))
  const all=partyOf(s).filter(r=>!away.has(r.id)).map(r=>{
    const sheet=(r.fields.hero as {levels?:unknown}|undefined)?.levels
    return {name:r.title,level:Array.isArray(sheet)&&sheet.length?sheet.length:s.heroes?.get(r.id)?.level}
  })
  return {party:all.filter(x=>x.level).map(x=>x.level).join(', '),unknown:all.filter(x=>!x.level).map(x=>x.name)}
}

// ---- Encounters
export function encounter(s:Scene,r:Row,tools=''){
  const list=foes(r),fight=fightOf(r,s.rows),state=fightState(fight),{party,unknown}=levelsOf(s),look=secondLook(list,party)
  const label=!list.length?'Set it up':fight.ended?'See how it ended':state==='Not begun'?'Run this fight':'Back to the fight'
  return `<li class="clash${look?.deadly?' deadly':''}"><div><h3>${link(r)}</h3>
    <p>${list.length?e(list.map(f=>(f.count>1?f.count+' × ':'')+f.name).join(', ')):'No foes yet.'}</p>
    ${list.length?`<p><small>${e(party?guidance(list,party).replace(/ \(SRD.*$/,''):'Party levels unknown.')}</small></p>`:''}
    ${list.length&&party&&unknown.length&&s.heroes?`<p><small>Not counted, because no level is known: ${e(unknown.join(', '))}.</small></p>`:''}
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
