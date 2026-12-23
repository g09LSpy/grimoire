// The wall of everybody you know, with search and filters.
import {buildIndex} from '../../core/journal.ts'
import type {VaultRecord as Row} from '../../sync/vault.ts'
import {emptyFor} from '../../ui/art.ts'
import {emptyState,filterBar,icon,type Choice} from '../../ui/components.ts'
import {dossier} from '../campaign/engine.ts'
import {facetsOf,facetValue,plainName,statusesIn,statusOf} from '../campaign/status.ts'
import {newest} from '../campaign/ui.ts'
import {card,npc} from './parts.ts'
import {valuesOf} from './record.ts'

export type Search={query:string,filters:Record<string,string>,cards:number}
export const chunk=60
export const isPerson=(r:Row)=>r.kind==='NPCs'
const text=(v:unknown)=>typeof v==='string'?v.trim():''
/** What the wall can be narrowed by, and how each entry answers. */
const reads:[name:string,label:string,read:(r:Row)=>string][]=[
  ['species','Species',r=>valuesOf(r).species.trim()],
  ['life','Fate',r=>text(dossier(r).Status)],
  ['attitude','Disposition',r=>text(dossier(r).Disposition)],
  ['weight','Importance',r=>text(dossier(r).Importance)],
  ['collection','Collection',r=>text(dossier(r).Collection)],
  ['status','Status',r=>statusOf(r.tags)]]
const byWord=(a:string,b:string)=>a.localeCompare(b,undefined,{numeric:true})

export function choices(people:Row[],filters:Record<string,string>):Choice[]{
  const list:Choice[]=reads.flatMap(([name,label,read])=>{
    const values=name==='status'?statusesIn(people):[...new Set(people.map(read).filter(Boolean))].sort(byWord)
    return values.length?[{name,label,value:filters[name],options:[['','Any'],...values.map((v):[string,string]=>[v,v])]}]:[]
  })
  for(const {key,values} of facetsOf(people))list.push({name:'facet:'+key,label:key,value:filters['facet:'+key],options:[['','Any'],...values.map((v):[string,string]=>[v,v])]})
  return [...list,
    {name:'only',label:'Show',value:filters.only,options:[['','Everybody'],['starred','Favourites'],['spotlight','Pinned']]},
    {name:'sort',label:'Order',value:filters.sort,options:[['','Newest first'],['name','By name']]}]
}
/** Leaves out what can no longer be chosen, such as a fate that nobody has any more. */
export const offered=(people:Row[],filters:Record<string,string>)=>{
  const open=choices(people,filters)
  return Object.fromEntries(Object.entries(filters).filter(([k,v])=>open.some(c=>c.name===k&&c.options.some(o=>o[0]===v))))
}
export function match(people:Row[],{query,filters}:Search):Row[]{
  let hits=[...people].sort(filters.sort==='name'?(a,b)=>byWord(a.title,b.title):newest)
  if(query.trim())hits=buildIndex(hits)(query,hits.length)
  for(const [name,,read] of reads)if(filters[name])hits=hits.filter(r=>read(r)===filters[name])
  for(const [name,value] of Object.entries(filters))if(name.startsWith('facet:')&&value)hits=hits.filter(r=>facetValue(r,name.slice(6))===plainName(value))
  return filters.only?hits.filter(r=>r.fields[filters.only]):hits
}
export const narrowed=({query,filters}:Search)=>!!query.trim()||Object.entries(filters).some(([k,v])=>v&&k!=='sort')

const badge=(r:Row)=>{
  const d=dossier(r),life=text(d.Status)
  return life&&life!=='Active'?life:text(d.Disposition)==='Hostile'?'Hostile':text(d.Disposition)==='Ally'?'Ally':''
}
export const cards=(list:Row[])=>list.map(r=>card(r,badge(r),true)).join('')
export const more=(left:number)=>left>0?npc('more',`Show more (${left} left)`):''
export function wall(hits:Row[],shown:number){
  if(!hits.length)return `<div class="blank"><h3>Nobody by that description</h3><p>Loosen the filters, or meet somebody new.</p><div class="actions">${npc('clear','Show everybody')}${npc('meet',icon('dice')+'Meet somebody','','primary')}</div></div>`
  return `<ul class="beasts">${cards(hits.slice(0,shown))}</ul><div class="actions" id="more-people">${more(hits.length-shown)}</div>`
}
export function galleryView(people:Row[],search:Search){
  if(!people.length)return emptyState({title:'You have not met anybody yet',text:'Roll somebody up in a moment, with a face, a voice and a secret. Or write one yourself.',
    plate:emptyFor('NPCs'),actionsHtml:npc('meet',icon('dice')+'Meet somebody','','primary')})
  return `<div class="people-wall"><div class="wall-top">${filterBar({id:'person-query',query:search.query,placeholder:'Search names, secrets and notes',choices:choices(people,search.filters)})}</div>
    <div class="split index-head"><p class="count" id="count" aria-live="polite"></p><span id="narrowed" hidden>${npc('clear','Show everybody','','quiet')}</span></div>
    <div id="crowd"></div><p class="credit keys">Keys: / to search, arrows to move, Enter to open, Escape to go back, F for a favourite.</p></div>`
}
