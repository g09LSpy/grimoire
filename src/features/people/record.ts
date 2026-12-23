// Between a person on the page and an NPCs entry. Everything goes where the entry form and older versions already look.
// Only the bundled portrait is new, in `fields.face`, which older versions keep and do not show.
import {entry,revise} from '../../core/journal.ts'
import type {VaultRecord as Row} from '../../sync/vault.ts'
import {dossier,links} from '../campaign/engine.ts'
import {linkedText,subject,type Bond} from './bonds.ts'
import {blankDraft,keys,ownFace,ownId,type Draft,type Key,type Values} from './generate.ts'

// Where each value is written, and the older places it is also read from. "d:" is the dossier.
const places:Record<Exclude<Key,'name'|'face'>,string[]>={
  species:['Species','Race'],who:['d:Pronouns','Pronouns'],age:['d:Age','Age'],calling:['Occupation'],look:['d:Appearance','Appearance'],habit:['d:Personality','Personality'],
  voice:['d:Dialogue','Voice and dialogue'],words:['d:First words'],motive:['Motive','Motives','d:Goals'],secret:['d:Secrets','Secrets'],stats:['d:Stat block']}
const text=(v:unknown)=>typeof v==='string'||typeof v==='number'?String(v):''
const at=(r:Row,place:string)=>text(place.startsWith('d:')?dossier(r)[place.slice(2)]:r.fields[place])
const raw=(r:Row,place:string)=>place.startsWith('d:')?dossier(r)[place.slice(2)]:r.fields[place]
const holds=(v:unknown)=>typeof v==='object'&&v!==null&&Object.keys(v).length>0
/** Something is written there that is no text, such as a list from another program. It is shown as it is and never replaced. */
const odd=(r:Row,key:Key)=>key!=='name'&&key!=='face'&&!found(r,key)&&places[key].some(p=>holds(raw(r,p)))
const found=(r:Row,key:keyof typeof places)=>places[key].find(p=>at(r,p).trim())
/** The name of a picture that comes with the app. */
export const plateOf=(r:Row)=>text((r.fields.face as {plate?:unknown}|undefined)?.plate)
export const tiesText=(r:Row)=>text(r.fields.Relationships)

export function valuesOf(r:Row):Values{
  const read=(k:keyof typeof places)=>at(r,found(r,k)??places[k][0])
  const v=Object.fromEntries(keys.map(k=>[k,k==='name'?r.title:k==='face'?(r.imageId?ownFace(r.imageId):plateOf(r)):read(k)])) as Values
  const sheet=(r.fields.hero as {species?:unknown}|undefined)?.species
  return {...v,species:v.species||text(sheet)}
}
/** The fields that the page of a person shows by itself, so that everything else can be listed under them. */
export const shown=(r:Row)=>new Set([...(Object.keys(places) as (keyof typeof places)[]).map(k=>found(r,k)).filter(Boolean),...tiesText(r)?['Relationships']:[]])

/** An entry with gaps, ready to be filled. What it says already is locked. */
export function fillDraft(r:Row):Draft{
  const values=valuesOf(r)
  return {...blankDraft(),values,locks:keys.filter(k=>values[k].trim()||odd(r,k)),from:r.id,base:{...values}}
}
const long:Key[]=['look','habit','voice','words','motive','secret']
export const gaps=(r:Row)=>{const v=valuesOf(r);return keys.filter(k=>!v[k].trim()&&!odd(r,k))}
/** A draft that lay open while its entry changed. What the entry says now goes first,
 * and what the DM typed here in the same place is put behind it: neither text may be lost. */
export function rebase(d:Draft,r:Row):Draft{
  const now=valuesOf(r),base=d.base??now,moved=keys.filter(k=>now[k]!==base[k])
  if(!moved.length)return d
  const next={...d,values:{...d.values},base:{...now},locks:d.locks.filter(k=>!moved.includes(k))}
  for(const k of moved){
    const mine=d.values[k].trim(),both=long.includes(k)&&d.typed?.includes(k)&&mine&&!now[k].includes(mine)&&mine!==base[k].trim()
    next.values[k]=both?[now[k].trim(),mine].filter(Boolean).join('\n'):now[k]
    if(next.values[k].trim()&&!next.locks.includes(k))next.locks.push(k)
  }
  return next
}

type Fields=Record<string,unknown>
function write(fields:Fields,details:Record<string,string>,place:string,value:string){
  if(place.startsWith('d:'))details[place.slice(2)]=value
  else Object.defineProperty(fields,place,{value,enumerable:true,writable:true,configurable:true})
}
function withBonds(r:Row,fields:Fields,bonds:Bond[],rows:Row[]){
  const list=bonds.filter(b=>b.text.trim())
  if(!list.length)return
  const lines=list.flatMap(b=>b.text.split('\n').filter(s=>s.trim()).map(text=>linkedText({...b,text},rows,r.id))),relations=[...links(r)]
  // A list from another program stays as it is, and the new ties go beside it.
  const place=holds(r.fields.Relationships)?'Ties':'Relationships'
  fields[place]=[place==='Ties'?text(r.fields.Ties):tiesText(r).trimEnd(),...lines].filter(Boolean).join('\n')
  for(const b of list){
    const id=subject(b,rows,r.id)?.id
    if(id&&!relations.some(l=>l.id===id&&l.role===b.role))relations.push({role:b.role,id})
  }
  if(relations.length)fields.relations=relations
}
function withFace(fields:Fields,face:string){
  if(face&&!ownId(face))fields.face={plate:face}
  else delete fields.face
}
/** Another portrait for an entry, and nothing else. */
export function giveFace(r:Row,face:string):Row{
  const fields={...r.fields}
  withFace(fields,face)
  return revise(r,{fields,imageId:ownId(face)})
}

/** A new entry, or the one the draft was opened from with only what was changed. */
export function save(draft:Draft,rows:Row[]):Row{
  const old=draft.from?rows.find(r=>r.id===draft.from):undefined
  if(draft.from&&!old)throw Error('This entry was deleted while you filled it in.')
  const d=old?rebase(draft,old):draft
  const v=d.values,name=v.name.replace(/\s+/g,' ').trim()
  if(!name)throw Error('Give them a name first.')
  const made=old??entry('NPCs',name,'',{}),fields:Fields={...made.fields},details={...dossier(made)}
  const changed=(k:Key)=>!old||v[k]!==d.base?.[k]
  for(const k of Object.keys(places) as (keyof typeof places)[]){
    if(!changed(k)||!old&&!v[k].trim()||old&&odd(old,k)&&!(d.typed?.includes(k)&&v[k].trim()))continue
    if(old&&odd(old,k)){
      // Beside what is no text, not over it.
      write(fields,details,places[k].find(p=>!holds(raw(old,p)))??places[k][0]+' note',v[k].trim())
      continue
    }
    write(fields,details,old?found(old,k)??places[k][0]:places[k][0],v[k].trim())
  }
  if(!old)Object.assign(details,{Status:'Active',Importance:'Minor'})
  fields.dossier=details
  withBonds(made,fields,d.bonds,rows)
  if(changed('face'))withFace(fields,v.face)
  const picture=changed('face')?{imageId:ownId(v.face)}:{}
  return old?revise(old,{fields,...changed('name')?{title:name}:{},...picture}):{...made,fields,...picture}
}
