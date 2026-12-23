// What an evening is made of, read from and written to a Sessions entry. Pure functions.
// Everything lives where older versions already look: secrets and events are lines in the entry's own fields, and what is
// planned is a relationship. Only who is missing and when it began are new, in `fields.table`.
import {entry,revise} from '../../core/journal.ts'
import type {VaultRecord as Row} from '../../sync/vault.ts'
import {dossier,foes,links} from '../campaign/engine.ts'
import type {Fight} from '../combat/model.ts'

type Fields=Record<string,unknown>
type Burst={at:string,revision:number}
export type Table={absent?:string[],began?:string,ended?:string,burst?:Burst}
const isPlain=(v:unknown):v is Fields=>!!v&&typeof v==='object'&&!Array.isArray(v)
const text=(v:unknown)=>typeof v==='string'?v:''

export const stageOf=(r:Row)=>text(dossier(r).Stage)
export const inPlay=(r:Row)=>stageOf(r)==='In play'
export const field=(r:Row,name:string)=>text(dossier(r)[name])
export const tableOf=(r:Row):Table=>isPlain(r.fields.table)?r.fields.table as Table:{}
export const absentOf=(r:Row)=>{
  const {absent}=tableOf(r)
  return Array.isArray(absent)?absent.filter(id=>typeof id==='string'):[]
}

// ---- Which evening
const sessions=(rows:Row[])=>rows.filter(r=>r.kind==='Sessions')
const byDate=(a:Row,b:Row)=>{
  const [x,y]=[field(a,'Date'),field(b,'Date')]
  // Without a date a session comes after those that have one.
  return Number(!x)-Number(!y)||x.localeCompare(y,undefined,{numeric:true})||a.title.localeCompare(b.title,undefined,{numeric:true})
}
/** The session that is being played, or else the next one that is planned. */
export function tonight(rows:Row[]):Row|undefined{
  const all=sessions(rows)
  return all.filter(r=>stageOf(r)==='In play').sort((a,b)=>text(tableOf(b).began).localeCompare(text(tableOf(a).began)))[0]??
    all.filter(r=>stageOf(r)==='Planning').sort(byDate)[0]
}
// An entry says when it was changed, not when it was made. Its oldest version comes closest.
const madeAt=(r:Row)=>text((r.history?.at(-1) as Row|undefined)?.updatedAt)||r.updatedAt
const playedAt=(r:Row)=>text(tableOf(r).ended)||madeAt(r)
/** The evening before this one, whatever was edited since. */
export function lastSession(rows:Row[],now=tonight(rows)):Row|undefined{
  return sessions(rows).filter(r=>r.id!==now?.id&&!['Planning','In play'].includes(stageOf(r))).sort((a,b)=>playedAt(b).localeCompare(playedAt(a)))[0]
}
/** "Session 12: The bell" is followed by "Session 13". */
export function nextTitle(rows:Row[]){
  const numbers=sessions(rows).map(r=>/^session\s+(\d{1,5})\b/i.exec(r.title)?.[1]).filter(Boolean).map(Number)
  return 'Session '+((numbers.length?Math.max(...numbers):sessions(rows).length)+1)
}

// ---- Secrets: one line each, "- [x] ..." once the players know it
export type Secret={text:string,told:boolean}
export const readSecrets=(value:string):Secret[]=>value.split(/\r?\n/).map(line=>{
  const box=/^\s*(?:[-*•]\s+)?\[([ xX])\]\s*(.*)$/.exec(line)
  return box?{text:box[2].trim(),told:box[1]!==' '}:{text:line.replace(/^\s*[-*•]\s+/,'').trim(),told:false}
}).filter(s=>s.text)
export const writeSecrets=(list:Secret[])=>list.map(s=>`- [${s.told?'x':' '}] ${oneLine(s.text)}`).join('\n')
export const secretsOf=(r:Row)=>readSecrets(field(r,'Secrets and clues'))
export const oneLine=(s:string)=>s.replace(/\s+/g,' ').trim()

// ---- Events: one line each, with the time of day in front when it was noted at the table
export type Event={at:string,text:string}
export const readEvents=(value:string):Event[]=>value.split(/\r?\n/).map(line=>{
  const [,at='',rest='']=/^\s*(?:\[(\d{1,2}:\d{2})\]\s*)?(.*)$/.exec(line)!
  return {at,text:rest.trim()}
}).filter(x=>x.text)
export const writeEvents=(list:Event[])=>list.map(x=>(x.at?'['+x.at+'] ':'')+oneLine(x.text)).join('\n')
export const eventsOf=(r:Row)=>readEvents(field(r,'Events'))
export const clock=(now=new Date())=>[now.getHours(),now.getMinutes()].map(n=>String(n).padStart(2,'0')).join(':')

// ---- Changing the entry
const burstMinutes=10
const isBurst=(v:Row)=>isPlain(v.fields)&&tableOf(v).burst?.revision===v.revision
// The history holds twelve versions. An evening of small changes may not push out what was written with care.
function thin(history:Row[]){
  let room=2
  return history.filter((v,i)=>i===history.length-1||!isBurst(v)||room-->0).slice(0,12)
}
/** The entry with these fields. Changes shortly after one another share one version in its history. */
export function record(row:Row,fields:Fields,patch:Partial<Row>={},now=new Date()):Row{
  const previous=tableOf(row).burst,since=now.getTime()-Date.parse(previous?.at??'')
  const running=isBurst(row)&&since>=0&&since<burstMinutes*60000
  const next=revise(row,patch),{history=[],...last}=row
  next.history=running?history as Row[]:thin([last as Row,...history as Row[]])
  next.updatedAt=now.toISOString()
  next.fields={...row.fields,...fields}
  next.fields.table={...tableOf(next),burst:{at:running?previous!.at:next.updatedAt,revision:next.revision}}
  return next
}
export const setField=(row:Row,name:string,value:string,now?:Date)=>
  field(row,name)===value?row:record(row,{dossier:{...dossier(row),[name]:value}},{},now)
export const setSecrets=(row:Row,change:(list:Secret[])=>Secret[])=>setField(row,'Secrets and clues',writeSecrets(change(secretsOf(row))))
export const setEvents=(row:Row,change:(list:Event[])=>Event[],now?:Date)=>setField(row,'Events',writeEvents(change(eventsOf(row))),now)
/** Several lines become several events with the same time. */
export const jot=(row:Row,what:string,now=new Date())=>
  setEvents(row,list=>[...list,...what.split(/\r?\n/).filter(s=>s.trim()).map(s=>({at:clock(now),text:s}))],now)
export function setAbsent(row:Row,id:string,away:boolean){
  const rest=absentOf(row).filter(x=>x!==id)
  return record(row,{table:{...tableOf(row),absent:away?[...rest,id]:rest}})
}
const today=(now:Date)=>[now.getFullYear(),now.getMonth()+1,now.getDate()].map(n=>String(n).padStart(2,'0')).join('-')
export function begin(row:Row,now=new Date()):Row{
  const table={...tableOf(row),began:tableOf(row).began??now.toISOString()}
  delete table.ended
  return record(row,{dossier:{...dossier(row),Stage:'In play',Date:field(row,'Date')||today(now)},table},{},now)
}
export const finish=(row:Row,now=new Date()):Row=>
  record(row,{dossier:{...dossier(row),Stage:'Finished'},table:{...tableOf(row),ended:tableOf(row).ended??now.toISOString()}},{},now)

// ---- What is planned
export const groups={
  scenes:['Scenes'],places:['Places'],people:['NPCs','Factions'],fights:['Prep'],rewards:['Gear'],threads:['Quests','Threads','Clues']
}
export type Group=keyof typeof groups
export const isEncounter=(r:Row)=>r.kind==='Prep'&&(Array.isArray(r.fields.foes)||isPlain(r.fields.fight))
/** The linked entries of a group, in the order of the links. */
export function planned(r:Row,rows:Row[],group:Group):Row[]{
  const known=new Map(rows.map(x=>[x.id,x])),ids=new Set(links(r).map(l=>l.id))
  return [...ids].map(id=>known.get(id)).filter(x=>x!==undefined).filter(x=>groups[group].includes(x.kind))
}
const relate=(r:Row,relations:{role:string,id:string}[])=>record(r,{relations})
export const plan=(r:Row,id:string)=>links(r).some(l=>l.id===id)?r:relate(r,[...links(r),{role:'Planned',id}])
export const unplan=(r:Row,id:string)=>relate(r,links(r).filter(l=>l.id!==id))
/** Moves an entry past its neighbour of the same group. The others keep their places. */
export function shift(r:Row,rows:Row[],group:Group,id:string,by:-1|1):Row{
  const order=planned(r,rows,group).map(x=>x.id),at=order.indexOf(id),other=order[at+by]
  if(at<0||!other)return r
  const list=links(r),swap=(x:string)=>x===id?other:x===other?id:x
  return relate(r,list.map(l=>list.find(m=>m.id===swap(l.id))!))
}

/** Secrets nobody found, scenes nobody saw and fights nobody fought come along to this session. What is there already stays. */
export function carryOver(to:Row,from:Row,rows:Row[]):Row{
  const have=new Set(secretsOf(to).map(x=>x.text)),secrets=secretsOf(from).filter(x=>!x.told&&!have.has(x.text))
  const left=[...planned(from,rows,'scenes'),...planned(from,rows,'fights')].filter(r=>!r.fields.done&&!(r.fields.fight as Fight|undefined)?.ended)
  return left.reduce((r,x)=>plan(r,x.id),secrets.length?setSecrets(to,list=>[...list,...secrets]):to)
}
/** The next evening, with what was left over from the one before. */
export function nextSession(rows:Row[],title='',from=lastSession(rows)):Row{
  const next=entry('Sessions',oneLine(title)||nextTitle(rows),'',{dossier:{Stage:'Planning'}})
  if(!from)return next
  const {fields}=carryOver(next,from,rows),{table:_,...rest}=fields
  return {...next,fields:rest}
}

// ---- Afterwards
export type Fought={row:Row,rounds:number,xp:number,over:boolean}
/** The fights of an evening: those that were planned and fought, and those that ended while it was going on. */
export function fought(r:Row,rows:Row[]):Fought[]{
  const {began,ended}=tableOf(r),linked=new Set(links(r).map(l=>l.id))
  // The time of a fight is that of its last ten minutes.
  const from=began?Date.parse(began)-burstMinutes*60000:NaN,until=ended?Date.parse(ended):Infinity
  return rows.filter(isEncounter).flatMap(row=>{
    const fight=(isPlain(row.fields.fight)?row.fields.fight:{}) as Partial<Fight>&{burst?:Burst}
    const at=Date.parse(fight.burst?.at??''),during=at>=from&&at<=until
    if(!fight.ended&&!fight.turn||!during&&!linked.has(row.id))return []
    const kinds=new Map(foes(row).map(f=>[f.id,f.xp])),units=Array.isArray(fight.units)?fight.units:[]
    const xp=units.filter(u=>u&&!u.is&&!u.gone&&u.hp<=0).reduce((n,u)=>n+(Number(kinds.get(String(u.key).replace(/#\d+$/,'')))||0),0)
    return [{row,rounds:Number(fight.round)||1,xp,over:!!fight.ended}]
  })
}
const count=(n:number,one:string)=>n.toLocaleString('en-GB')+' '+one+(n===1?'':'s')
export const foughtText=(f:Fought)=>f.row.title+': '+[count(f.rounds,'round'),f.xp?f.xp.toLocaleString('en-GB')+' XP':'',f.over?'':'still going'].filter(Boolean).join(', ')
/** The recap as Markdown, from what was noted, played, told and fought. Empty when nothing was. */
export function compose(r:Row,rows:Row[]):string{
  const list=(items:string[])=>items.map(s=>'- '+s).join('\n')
  const scenes=planned(r,rows,'scenes').filter(x=>x.fields.done).map(x=>x.title),told=secretsOf(r).filter(s=>s.told).map(s=>s.text)
  const fights=fought(r,rows).map(foughtText),items=Array.isArray(r.fields.citations)?r.fields.citations.filter(c=>/^(equipment|magic-items)\//.test(String(c?.id))).map(c=>String(c.title)):[]
  const rewards=[...planned(r,rows,'rewards').map(x=>x.title),...items,...field(r,'Rewards').split(/\r?\n/).map(oneLine).filter(Boolean)].join(', ')
  return [
    list(eventsOf(r).map(x=>x.text)),
    scenes.length?'**Scenes:** '+scenes.join(', '):'',
    told.length?'**What came to light**\n'+list(told):'',
    fights.length?'**Fights**\n'+list(fights):'',
    rewards?'**Rewards:** '+rewards:''
  ].filter(Boolean).join('\n\n')
}
