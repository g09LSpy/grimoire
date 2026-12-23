// The list view of a campaign tab: toolbar, filters and paged rows.
import {buildIndex} from '../../core/journal.ts'
import type {VaultRecord as Row} from '../../sync/vault.ts'
import {dossier} from './engine.ts'
import {cards} from './cards.ts'
import {facetsOf,facetValue,statusesIn,statusOf,statusOptions} from './status.ts'
import {printSummary} from './totals.ts'
import {button,newest,options,q} from './ui.ts'

export type Filters={query:string,type:string,collection:string,order:string,status?:string,facets?:Record<string,string>}

export function filterEntries(entries:Row[],search:ReturnType<typeof buildIndex>,{query,type,collection,order,status,facets={}}:Filters){
  let matches=search(query,entries.length).filter(x=>type==='All entries'||x.kind===type)
  if(collection)matches=matches.filter(x=>dossier(x).Collection===collection)
  if(status)matches=matches.filter(x=>statusOf(x.tags)===status)
  for(const [key,value] of Object.entries(facets))if(value)matches=matches.filter(x=>facetValue(x,key)===value)
  if(order==='Timeline'){
    const date=(r:Row)=>String(dossier(r).Date||r.updatedAt)
    matches.sort((a,b)=>date(a).localeCompare(date(b),undefined,{numeric:true}))
  }
  if(order==='Favourites')matches=matches.filter(x=>x.fields.starred)
  if(order==='Pinned')matches=matches.filter(x=>x.fields.spotlight)
  return matches
}

function addButtons(tab:string,kinds:string[]){
  return `<div class="actions">${kinds.map(k=>`<button type="button" data-action="new" data-id="${k}">+ ${k}</button>`).join('')}`+
    `${tab==='Notes'?'<button type="button" data-action="import">Import journal</button>':''}</div>`
}

function toolbar(tab:string,kinds:string[],entries:Row[]){
  const timeline=['World','Story','Sessions'].includes(tab)
  const collections=[...new Set(entries.map(r=>dossier(r).Collection).filter(Boolean))]
  const collectionFilter=collections.length?
    `<select id="collection-filter" aria-label="Collection"><option value="">All collections</option>${options(collections)}</select>`:''
  const used=statusesIn(entries)
  const statusFilter=used.length?
    `<select id="chapter-status" aria-label="Status">${statusOptions(used,'All statuses')}</select>`:''
  const facetFilters=facetsOf(entries).map(({key,values})=>
    `<select data-facet="${key}" aria-label="${key}"><option value="">${key} · all</option>${options(values)}</select>`).join('')
  return `<div class="form-grid"><input id="chapter-query" type="search" aria-label="Filter entries" `+
    `placeholder="Search titles, text, tags and details">
    <select id="chapter-type" aria-label="Entry type">${options(['All entries',...kinds])}</select>
    ${collectionFilter}${statusFilter}${facetFilters}
    <select id="chapter-order" aria-label="View">`+
    `${options(['Recent','Favourites','Pinned',...(timeline?['Timeline']:[])])}</select></div>`
}

export function mountChapter(root:HTMLElement,tab:string,kinds:string[],records:Row[]){
  const entries=records.filter(r=>kinds.includes(r.kind)).sort(newest)
  const search=buildIndex(entries)
  root.innerHTML=`<section class="panel stack">
    ${addButtons(tab,kinds)}
    ${tab==='Prep'?printSummary(entries):''}
    ${toolbar(tab,kinds,entries)}
    <div id="chapter-rows"></div></section>`
  let limit=40
  const facets=[...root.querySelectorAll<HTMLSelectElement>('[data-facet]')]
  const draw=()=>{
    const matches=filterEntries(entries,search,{
      type:q('chapter-type').value,order:q('chapter-order').value,
      query:q('chapter-query').value,collection:q('collection-filter')?.value,
      status:q('chapter-status')?.value,facets:Object.fromEntries(facets.map(s=>[s.dataset.facet!,s.value]))
    })
    const empty='<p class="empty">No entries here. Add a record above or change the filters.</p>'
    q('chapter-rows').innerHTML=(cards(matches.slice(0,limit))||empty)+
      (matches.length>limit?button('more-entries','Show more'):'')
    if(q('more-entries'))q('more-entries').onclick=()=>{limit+=40;draw()}
  }
  const again=()=>{limit=40;draw()}
  for(const id of ['chapter-query','chapter-type','chapter-order','collection-filter','chapter-status'])if(q(id))q(id).oninput=again
  for(const s of facets)s.oninput=again
  draw()
}
