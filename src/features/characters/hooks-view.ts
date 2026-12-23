// What pulls each character into the story, and how long ago they had the light on them.
import {escape as e,markdown,revise} from '../../core/journal.ts'
import type {VaultRecord as Row} from '../../sync/vault.ts'
import {icon} from '../../ui/components.ts'
import {read,type Hero} from './draft.ts'
import {act,face} from './company-view.ts'
import {partyRows,quietly} from './overview.ts'

export const hookFields=[
  ['hooks','Hooks and threads','What from their past can walk through the door?'],
  ['goals','Personality and goals','What do they want badly enough to act on?'],
  ['wishes','What the player enjoys','A hard fight, a mystery, a pet, a grand entrance…'],
  ['relationships','Relationships','Who do they love, owe or avoid?'],
  ['beats','Next moments in their arc','One line for each step you see coming.'],
  ['secrets','DM secrets','What do you know that the player does not?']
] as const
export type HookKey=typeof hookFields[number][0]
export const isHook=(k:string):k is HookKey=>hookFields.some(([key])=>key===k)

export const today=(now=new Date())=>[now.getFullYear(),now.getMonth()+1,now.getDate()].map(n=>String(n).padStart(2,'0')).join('-')
/** Whole days since that day, or undefined when it never was. */
export function daysSince(day:string,now=new Date()){
  const [,y,m,d]=/^(\d{4})-(\d\d)-(\d\d)$/.exec(day)??[]
  if(!y)return
  return Math.max(0,Math.round((Date.UTC(now.getFullYear(),now.getMonth(),now.getDate())-Date.UTC(+y,+m-1,+d))/864e5))
}
export function lightWords(day:string,now=new Date()){
  const n=daysSince(day,now)
  return n===undefined?'No moment in the spotlight noted yet':n===0?'Had the spotlight today':n===1?'Had the spotlight yesterday':n<14?'Had the spotlight '+n+' days ago':'Waiting for the spotlight for '+Math.floor(n/7)+' weeks'
}
/** Who waited longest comes first. */
export const byLight=(rows:Row[])=>{
  const day=(r:Row)=>{const d=(r.fields.hero as Hero|undefined)?.spotlight;return typeof d==='string'?d:''}
  return [...rows].sort((a,b)=>day(a).localeCompare(day(b))||a.title.localeCompare(b.title))
}
export function setHook(row:Row,values:Partial<Record<HookKey|'spotlight',string>>):Row{
  const fields={...row.fields,hero:{...read(row.fields.hero),...values}}
  return Object.keys(values).join()==='spotlight'?quietly(row,fields):revise(row,{fields})
}

const said=(label:string,text:string,cls='')=>text.trim()?`<section class="said ${cls}"><h4>${label}</h4><div class="writing">${markdown(text)}</div></section>`:''
export function hookBody(h:Hero){
  const shown=hookFields.map(([k,label])=>said(label,h[k],k==='secrets'?'private':'')).join('')
  return shown||'<p class="hint">Nothing written yet. One hook is enough to begin with.</p>'
}
export const hookForm=(id:string,h:Hero,draft?:Partial<Record<HookKey,string>>)=>`<form data-hooks="${e(id)}" class="hook-form">${hookFields.map(([k,label,hint])=>
  `<label>${label}<textarea name="${k}" rows="2" placeholder="${e(hint)}">${e(draft?.[k]??h[k])}</textarea></label>`).join('')}
  <div class="actions"><button class="primary">Keep these</button>${act('hook-cancel:'+id,'Cancel')}</div></form>`

/** `draftOf` gives what was typed for a character and not kept yet. */
export function hooksView(rows:Row[],editing:string,draftOf:(id:string)=>Partial<Record<HookKey,string>>|undefined=()=>undefined){
  const party=byLight(partyRows(rows).filter(r=>r.fields.hero))
  if(!party.length)return '<p class="hint">Hooks belong to characters with a sheet. Make one first.</p>'
  return `<p class="headline">Whoever waited longest for a moment of their own stands first.</p><ul class="threads">${party.map(r=>{
    let h:Hero
    try{h=read(r.fields.hero)}catch{return ''}
    const draft=draftOf(r.id),open=editing===r.id||!!draft
    return `<li><div class="face">${face(r)}</div><article><header><h3>${act('open:'+r.id,e(r.title),'name')}</h3><p class="kind">${e(lightWords(h.spotlight))}</p>
      <div class="actions">${act('light:'+r.id,icon('sun')+(h.spotlight===today()?'Not today after all':'In the spotlight today'),'','Spotlight today: '+r.title)}${open?'':act('hooks:'+r.id,icon('edit')+'Edit',''
        ,'Edit the hooks of '+r.title)}</div></header>${draft?'<p class="call">This is typed and not kept yet.</p>':''}${open?hookForm(r.id,h,draft):hookBody(h)}</article></li>`
  }).join('')}</ul>`
}
