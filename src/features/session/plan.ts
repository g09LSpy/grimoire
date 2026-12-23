// What an evening is made of, read from and written to a Sessions entry. Pure functions.
// Everything lives where older versions already look: secrets and events are lines in the entry's own fields, and what is
// planned is a relationship. Only who is missing and when it began are new, in `fields.table`.
import {entry,revise} from '../../core/journal.ts'
import type {VaultRecord as Row} from '../../sync/vault.ts'
import {dossier,foes,links} from '../campaign/engine.ts'
import type {Fight} from '../combat/model.ts'

type Fields=Record<string,unknown>
type Burst={at:string,revision:number,/** Nothing but ticks and short notes. */ small?:boolean}
export type Table={absent?:string[],began?:string,ended?:string,burst?:Burst}
const isPlain=(v:unknown):v is Fields=>!!v&&typeof v==='object'&&!Array.isArray(v)
const text=(v:unknown)=>typeof v==='string'?v:''

export const stageOf=(r:Row)=>text(dossier(r).Stage)
export const inPlay=(r:Row)=>stageOf(r)==='In play'
// The original workbench kept these beside the dossier, some under another name. They are read until something is written.
const older:Record<string,string>={Events:'Actual decisions','Next steps':'Next session','Strong start':'Read-aloud text','Preparation checklist':'Preparation'}
export const field=(r:Row,name:string)=>text(dossier(r)[name]??r.fields[name]??r.fields[older[name]??name])
export const tableOf=(r:Row):Table=>isPlain(r.fields.table)?r.fields.table as Table:{}
export const absentOf=(r:Row)=>{
  const {absent}=tableOf(r)
  return Array.isArray(absent)?absent.filter(id=>typeof id==='string'):[]
}

// ---- Which evening
const sessions=(rows:Row[])=>rows.filter(r=>r.kind==='Sessions')
const iso=(r:Row)=>/^\d{4}-\d\d-\d\d/.exec(field(r,'Date'))?.[0]??''
const today=(now=new Date())=>[now.getFullYear(),now.getMonth()+1,now.getDate()].map(n=>String(n).padStart(2,'0')).join('-')
/** The session that is being played, or else the next one that is planned. One whose day has long passed comes last. */
export function tonight(rows:Row[],now=new Date()):Row|undefined{
  const all=sessions(rows),day=today(new Date(now.getTime()-12*3600000))
  const rank=(r:Row)=>!iso(r)?1:iso(r)>=day?0:2
  return all.filter(inPlay).sort((a,b)=>text(tableOf(b).began).localeCompare(text(tableOf(a).began)))[0]??
    all.filter(r=>stageOf(r)==='Planning').sort((a,b)=>rank(a)-rank(b)||(rank(a)===2?-1:1)*iso(a).localeCompare(iso(b))||
      a.title.localeCompare(b.title,undefined,{numeric:true}))[0]
}
// An entry says when it was changed, not when it was made. Its oldest version comes closest.
const madeAt=(r:Row)=>text((r.history?.at(-1) as Row|undefined)?.updatedAt)||r.updatedAt
const numberOf=(r:Row)=>/^session\s+(\d{1,5})\b/i.exec(r.title)?.[1]??''
// By day, then by number, then by the clock.
const placeOf=(r:Row)=>{
  const at=text(tableOf(r).ended)||madeAt(r)
  return [iso(r)||today(new Date(at)),numberOf(r).padStart(5,'0'),at].join('|')
}
const played=(r:Row)=>!['Planning','In play'].includes(stageOf(r))
/** The evening before this one, whatever was edited since. */
export function lastSession(rows:Row[],now=tonight(rows)):Row|undefined{
  const until=now&&played(now)?placeOf(now):''
  return sessions(rows).filter(r=>r.id!==now?.id&&played(r)&&(!until||placeOf(r)<until)).sort((a,b)=>placeOf(b).localeCompare(placeOf(a)))[0]
}
/** Where a quick note goes: tonight, or the session that ended a few hours ago. Undefined means a new one begins. */
export function noteTarget(rows:Row[],now=new Date()):Row|undefined{
  const evening=tonight(rows,now),last=lastSession(rows,evening),ended=Date.parse(tableOf(last??{fields:{}} as Row).ended??'')
  return evening??(now.getTime()-ended<6*3600000?last:undefined)
}
/** "Session 12: The bell" is followed by "Session 13". */
export function nextTitle(rows:Row[]){
  const numbers=sessions(rows).map(numberOf).filter(Boolean).map(Number)
  return 'Session '+((numbers.length?Math.max(...numbers):sessions(rows).length)+1)
}

// ---- Secrets and events: one line each, "- [x] ..." once the players know it, "[21:14] ..." when it was noted at the table.
// People also wrote headings, paragraphs and indented lists here. Only the line that is changed is ever written again.
export const oneLine=(s:string)=>s.replace(/\s+/g,' ').trim()
export type Line={text:string,told:boolean,at:string,/** The lines as they stand in the field. */ raw:string,start:number,size:number,/** How many lines stand above it. */ above:number}
export type Lines='Secrets and clues'|'Events'
const mark=/^(\s*(?:[-*•]\s+)?)(?:\[([ xX])\]\s*|\[(\d{1,2}:\d{2})\]\s*)?/
export function readLines(value:string):Line[]{
  const all=value.split(/\r?\n/),found:Omit<Line,'above'>[]=[]
  all.forEach((raw,start)=>{
    if(!raw.trim()||/^\s*#{1,6}\s/.test(raw))return
    const last=found.at(-1)
    // An indented line goes on with the one above.
    if(last&&/^(\s{2,}|\t)/.test(raw)&&last.start+last.size===start){
      last.size++
      last.raw+='\n'+raw
      last.text=oneLine(last.text+' '+raw.replace(/^\s*[-*•]\s+/,''))
      return
    }
    const [whole,,box,at='']=mark.exec(raw)!
    found.push({text:oneLine(raw.slice(whole.length)),told:!!box&&box!==' ',at,raw,start,size:1})
  })
  return found.filter(l=>l.text).map((l,above)=>({...l,above}))
}
export const linesOf=(r:Row,name:Lines)=>readLines(field(r,name))
export const secretsOf=(r:Row)=>linesOf(r,'Secrets and clues')
export const eventsOf=(r:Row)=>linesOf(r,'Events')
export const clock=(now=new Date())=>[now.getHours(),now.getMinutes()].map(n=>String(n).padStart(2,'0')).join(':')
const written=(name:Lines,l:{text:string,told?:boolean,at?:string})=>
  name==='Events'?(l.at?'['+l.at+'] ':'')+oneLine(l.text):`- [${l.told?'x':' '}] ${oneLine(l.text)}`

/** Which line is meant: what it said, now and before it was edited, and how many like it came before. */
export type Ref={raws:string[],nth:number}
export function find(r:Row,name:Lines,ref:Ref):Line|undefined{
  const list=linesOf(r,name)
  for(const raw of ref.raws){
    const same=list.filter(l=>l.raw===raw)
    if(same.length)return same[Math.min(ref.nth,same.length-1)]
  }
}
const splice=(r:Row,name:Lines,start:number,size:number,put:string[],now?:Date,small=true)=>{
  const all=field(r,name).split(/\r?\n/)
  all.splice(start,size,...put)
  return setField(r,name,all.join('\n'),now,small)
}
/** Changes the words or the tick of a line. Words for a line that is gone are added at the end, so that they are not lost. */
export function putLine(r:Row,name:Lines,ref:Ref,patch:{text?:string,told?:boolean}):Row{
  const line=find(r,name,ref)
  // A heading or an empty box is no line of the list, and would not be found again.
  if(patch.text!==undefined)patch={...patch,text:oneLine(patch.text).replace(/^(#{1,6}\s+)+/,'')}
  if(patch.text!==undefined&&!readLines(patch.text).length)return r
  if(!line){
    if(patch.text===undefined)return r
    const next=addLines(r,name,[patch.text]),all=linesOf(next,name),{raw}=all.at(-1)!
    ref.raws=[raw,...ref.raws].slice(0,20)
    ref.nth=all.filter(l=>l.raw===raw).length-1
    return next
  }
  if((patch.text===undefined||oneLine(patch.text)===line.text)&&(patch.told??line.told)===line.told)return r
  const first=line.raw.split('\n')[0],[whole,before]=mark.exec(first)!,told=patch.told??line.told
  const start=name==='Events'?whole:(before.trim()?before:before+'- ')+`[${told?'x':' '}] `
  const next=patch.text===undefined?[start+first.slice(whole.length),...line.raw.split('\n').slice(1)]:[start+oneLine(patch.text)]
  ref.raws=[next.join('\n'),...ref.raws].slice(0,20)
  return splice(r,name,line.start,line.size,next,undefined,patch.text===undefined)
}
export const cutLine=(r:Row,name:Lines,line:Line)=>splice(r,name,line.start,line.size,[],undefined,false)
/** Puts a line back where it was, or between the same neighbours if the lines above it are longer or shorter by now. */
export function pasteLine(r:Row,name:Lines,line:Line):Row{
  const list=linesOf(r,name),same=list.filter(l=>l.start<line.start).length===line.above&&!list.some(l=>l.start<line.start&&l.start+l.size>line.start)
  return splice(r,name,same?line.start:list[line.above]?.start??field(r,name).split(/\r?\n/).length,0,line.raw.split('\n'),undefined,false)
}
/** New lines go below everything that is there. A pasted "- [x]" is a secret that was told. */
export function addLines(r:Row,name:Lines,lines:string[],at='',now?:Date):Row{
  const put=lines.flatMap(s=>{const l=readLines(s.trim().replace(/^#{1,6}\s+/,''))[0];return l?[written(name,{...l,at:at||l.at})]:[]})
  const old=field(r,name).trimEnd()
  return put.length?setField(r,name,(old?old+'\n':'')+put.join('\n'),now,true):r
}

// ---- Changing the entry
const burstMinutes=10
const isBurst=(v:Row)=>isPlain(v.fields)&&tableOf(v).burst?.revision===v.revision
// The history holds twelve versions. An evening of small changes may not push out what was written with care.
function thin(history:Row[]){
  let room=2
  return history.filter((v,i)=>i===history.length-1||!isBurst(v)||!tableOf(v).burst!.small||room-->0).slice(0,12)
}
/** The entry with these fields. Changes shortly after one another share one version in its history. `small` changes may be
 * thinned out of it, and `whole` keeps the entry as it was in any case. */
export function record(row:Row,fields:Fields,patch:Partial<Row>={},now=new Date(),{small=true,whole=false}={}):Row{
  const previous=tableOf(row).burst,since=now.getTime()-Date.parse(previous?.at??'')
  const running=!whole&&isBurst(row)&&since>=0&&since<burstMinutes*60000
  const next=revise(row,patch),{history=[],...last}=row
  next.history=running?history as Row[]:thin([last as Row,...history as Row[]])
  next.updatedAt=now.toISOString()
  next.fields={...row.fields,...fields}
  next.fields.table={...tableOf(next),burst:{at:running?previous!.at:next.updatedAt,revision:next.revision,small:small&&(!running||!!previous!.small)}}
  return next
}
/** Words that replace or lose much of what was there leave the old ones in the history. */
export function isLoss(was:string,now:string){
  if(was.trim().length<40)return false
  const most=Math.min(was.length,now.length)
  let front=0,back=0
  while(front<most&&was[front]===now[front])front++
  while(back<most-front&&was.at(-1-back)===now.at(-1-back))back++
  return front+back<was.length/2
}
export const setField=(row:Row,name:string,value:string,now?:Date,small=false)=>
  field(row,name)===value?row:record(row,{dossier:{...dossier(row),[name]:value}},{},now,{small,whole:isLoss(field(row,name),value)})
export const setBody=(row:Row,body:string)=>row.body===body?row:record(row,{},{body},undefined,{small:false,whole:isLoss(row.body,body)})
/** Several lines become several events with the same time. */
export const jot=(row:Row,what:string,now=new Date())=>addLines(row,'Events',what.split(/\r?\n/),clock(now),now)
export function setAbsent(row:Row,id:string,away:boolean){
  const rest=absentOf(row).filter(x=>x!==id)
  return record(row,{table:{...tableOf(row),absent:away?[...rest,id]:rest}})
}
export function begin(row:Row,now=new Date()):Row{
  const table={...tableOf(row),began:tableOf(row).began??now.toISOString()}
  delete table.ended
  return record(row,{dossier:{...dossier(row),Stage:'In play',Date:field(row,'Date')||today(now)},table},{},now)
}
export const finish=(row:Row,now=new Date()):Row=>
  record(row,{dossier:{...dossier(row),Stage:'Finished'},table:{...tableOf(row),ended:tableOf(row).ended??now.toISOString()}},{},now)

// ---- What is planned
export const groups={
  scenes:['Scenes'],places:['Places'],people:['NPCs','Factions'],fights:['Prep'],rewards:['Gear','Notes'],threads:['Quests','Threads','Clues']
}
export type Group=keyof typeof groups
export const isEncounter=(r:Row)=>r.kind==='Prep'&&(Array.isArray(r.fields.foes)||isPlain(r.fields.fight))
/** A treasure of the Gear chapter that waits to be found. */
export const isTreasure=(r:Row)=>r.kind==='Notes'&&isPlain(r.fields.hoard)
/** Whether an entry can stand in this group of a session. */
export const suits=(r:Row,group:Group)=>groups[group].includes(r.kind)&&(group!=='fights'||isEncounter(r))&&(r.kind!=='Notes'||isTreasure(r))
/** The linked entries of a group, in the order of the links. */
export function planned(r:Row,rows:Row[],group:Group):Row[]{
  const known=new Map(rows.map(x=>[x.id,x])),ids=new Set(links(r).map(l=>l.id))
  return [...ids].map(id=>known.get(id)).filter(x=>x!==undefined).filter(x=>suits(x,group))
}
const relate=(r:Row,relations:{role:string,id:string}[])=>record(r,{relations})
export const plan=(r:Row,id:string)=>links(r).some(l=>l.id===id)?r:relate(r,[...links(r),{role:'Planned',id}])
/** How else than as planned an entry is linked. Those links go too. */
export const otherRoles=(r:Row,id:string)=>links(r).filter(l=>l.id===id&&l.role!=='Planned').map(l=>l.role)
export const unplan=(r:Row,id:string)=>relate(r,links(r).filter(l=>l.id!==id))
/** Moves an entry past its neighbour of the same group. The others keep their places. */
export function shift(r:Row,rows:Row[],group:Group,id:string,by:-1|1):Row{
  const order=planned(r,rows,group).map(x=>x.id),at=order.indexOf(id),other=order[at+by]
  if(at<0||!other)return r
  const list=[...links(r)],from=list.findIndex(l=>l.id===id),to=list.findIndex(l=>l.id===other)
  ;[list[from],list[to]]=[list[to],list[from]]
  return relate(r,list)
}

/** Secrets nobody found, scenes nobody saw and fights nobody fought come along to this session. What is there already stays. */
export function carryOver(to:Row,from:Row,rows:Row[]):Row{
  const have=new Set(secretsOf(to).map(x=>x.text)),secrets=secretsOf(from).filter(x=>!x.told&&!have.has(x.text))
  const left=[...planned(from,rows,'scenes'),...planned(from,rows,'fights')].filter(r=>!r.fields.done&&!(r.fields.fight as Fight|undefined)?.ended)
  return left.reduce((r,x)=>plan(r,x.id),addLines(to,'Secrets and clues',secrets.map(x=>x.text)))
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
  // Treasure that nobody found is no reward yet.
  const rewards=[...planned(r,rows,'rewards').filter(x=>!isTreasure(x)||(x.fields.hoard as Fields).given).map(x=>x.title),...items,...field(r,'Rewards').split(/\r?\n/).map(oneLine).filter(Boolean)].join(', ')
  return [
    list(eventsOf(r).map(x=>x.text.replace(/^[-*•]\s+/,''))),
    scenes.length?'**Scenes:** '+scenes.join(', '):'',
    told.length?'**What came to light**\n'+list(told):'',
    fights.length?'**Fights**\n'+list(fights):'',
    rewards?'**Rewards:** '+rewards:''
  ].filter(Boolean).join('\n\n')
}
