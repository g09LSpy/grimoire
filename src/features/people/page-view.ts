// The page of one person, laid out for the moment the party starts talking to them.
import {escape as e,markdown} from '../../core/journal.ts'
import type {VaultRecord as Row} from '../../sync/vault.ts'
import {icon,waxSeal} from '../../ui/components.ts'
import {dossier,links} from '../campaign/engine.ts'
import {citations,referenceButton} from '../campaign/references.ts'
import {backlinks} from '../campaign/relations.ts'
import {choicesOf,keys as dossierKeys,name as nameOf} from '../campaign/schema.ts'
import {statusBadge,statusOf} from '../campaign/status.ts'
import {pictureOf} from '../campaign/ui.ts'
import {labels} from './meet-view.ts'
import {npc,plateOf,portrait} from './parts.ts'
import {gaps,shown,tiesText,valuesOf} from './record.ts'

export type Beside={rows:Row[],/** The entry of the library that the stat block names. */ stats?:{id:string,title:string},
  /** Tonight's session, and whether this one is in it. */ evening?:{title:string,has:boolean},note:string}
const prose=(text:string)=>`<div class="writing">${markdown(text)}</div>`
const trait=(label:string,text:string,cls='')=>text.trim()?`<section class="said ${cls}"><h3>${e(label)}</h3>${prose(text)}</section>`:''
const chip=(r:Row,label:string)=>`<button type="button" data-action="open" data-id="${e(r.id)}">${e(label)}</button>`

function ties(r:Row,rows:Row[]){
  const text=tiesText(r),byId=new Map(rows.map(x=>[x.id,x]))
  // A tie that is named in the text is there to press already.
  const loose=links(r).filter(l=>{const t=byId.get(l.id);return !t||!text.includes('[['+t.title+']]')})
  const chips=loose.map(l=>{const t=byId.get(l.id);return t?chip(t,l.role+' · '+t.title):`<span class="badge">${e(l.role)} · missing record</span>`})
  const cites=citations(r).map(referenceButton),named=new Set(links(r).map(l=>l.id)),back=backlinks(r,rows).filter(x=>!named.has(x.id)).slice(0,24)
  if(!text.trim()&&!chips.length&&!cites.length&&!back.length)return ''
  return `<section class="said"><h3>Relationships</h3>${text.trim()?`<ul class="tie-lines">${text.split(/\r?\n/).filter(s=>s.trim()).map(s=>`<li>${markdown(s)}</li>`).join('')}</ul>`:''}
    ${chips.length||cites.length?`<div class="actions">${[...chips,...cites].join('')}</div>`:''}
    ${back.length?`<p class="named-in">Named in</p><div class="actions">${back.map(x=>chip(x,x.title)).join('')}</div>`:''}</section>`
}
const chosen=['Status','Disposition','Importance']
function standing(r:Row){
  return `<div class="standing">${dossierKeys(r).filter(s=>chosen.includes(nameOf(s))).map(s=>{
    const key=nameOf(s),now=String(dossier(r)[key]??''),list=choicesOf(s)!
    return `<label>${key==='Status'?'Fate':e(key)}<select data-standing="${e(key)}"><option value="">Not set</option>${[...now&&!list.includes(now)?[now]:[],...list].map(x=>`<option${x===now?' selected':''}>${e(x)}</option>`).join('')}</select></label>`}).join('')}</div>`
}
// Whatever else the entry holds. Settings start with a small letter and are not for reading.
const hidden=['partyMap','originalBody','lines','starred','spotlight','done']
const places=['Species','Race','Occupation','Motive','Motives','Relationships','Pronouns','Age','Appearance','Personality','Secrets']
function rest(r:Row){
  const seen=shown(r)
  const own=Object.entries(r.fields).filter(([k,v])=>!hidden.includes(k)&&(typeof v!=='object'||places.includes(k))&&!seen.has(k))
  const details=Object.entries(dossier(r)).filter(([k])=>!seen.has('d:'+k)&&!chosen.includes(k))
  return [...own,...details].filter(([,v])=>plain(v).trim()).map(([k,v])=>`<div><dt>${e(k)}</dt><dd>${markdown(plain(v))}</dd></div>`).join('')
}
function notes(r:Row,draft:string){
  const sorted=r.notes.map((n,i)=>({n,i})).sort((a,b)=>+b.n.pinned-+a.n.pinned)
  return `<section class="said notes private"><h3>Private notes</h3><form data-form="note"><label><span class="sr">A note about ${e(r.title)}</span><textarea name="note" rows="2" placeholder="What did they promise? Who heard it?">${e(draft)}</textarea></label><button>Keep the note</button></form>
    ${sorted.length?`<ul>${sorted.slice(0,6).map(({n})=>`<li>${prose(n.text)}<small>${n.pinned?'Pinned · ':''}${e(new Date(n.at).toLocaleString())}${n.imageId?' · with a picture':''}</small></li>`).join('')}</ul>${sorted.length>6?`<p><small>${sorted.length-6} more in the full entry.</small></p>`:''}`:''}</section>`
}

export const statsView=(text:string,known?:Beside['stats'])=>`<h3>${labels.stats}</h3>${known?`<div class="actions"><button type="button" data-action="reference" data-id="Monsters|${e(known.id)}">${icon('combat')}${e(known.title)}</button></div>`:prose(text)}`
const tagsOf=(r:Row)=>{const list=r.tags.filter(t=>t!==statusOf(r.tags));return list.length?`<p class="tags"><span class="sr">Tags: </span>${list.map(t=>`<span class="badge">${e(t)}</span>`).join('')}</p>`:''}
/** Lists and the like, from other programs, in a line of words. */
const plain=(v:unknown):string=>Array.isArray(v)?v.map(plain).join(', '):typeof v==='object'&&v?Object.entries(v).map(([k,x])=>k+': '+plain(x)).join(', '):String(v??'')

export function pageView(r:Row,b:Beside){
  const v=valuesOf(r),plate=plateOf(r),empty=r.fields.hero?[]:gaps(r),more=rest(r)
  const line=[v.species,v.age,v.who].filter(s=>s.trim()).join(' · ')
  return `<div class="person-page"><div class="page-top"><button type="button" class="quiet" data-npc="back">${icon('back')}Everybody</button>
      <span class="actions">${npc('star',icon('star'),r.id,'star','Favourite (F)',{'aria-pressed':String(!!r.fields.starred)})}
      ${b.evening?npc('tonight',b.evening.has?'In tonight’s session':icon('plus')+'Add to tonight',r.id,b.evening.has?'on':'',b.evening.title,{disabled:b.evening.has}):''}
      ${empty.length?npc('fill',icon('dice')+'Fill the gaps',r.id,'',`Not written yet: ${empty.map(k=>labels[k].toLowerCase()).join(', ')}`):''}
      <button type="button" data-action="edit" data-id="${e(r.id)}">${icon('edit')}Edit</button></span></div>
    <div class="sitter"><figure class="plate-block">${portrait(r.title,v.species,pictureOf(r),plate)}</figure><div class="face-tools">${r.fields.hero?'':npc('faces','Change the portrait')}</div>${standing(r)}</div>
    <article><header>${line?`<p class="eyebrow">${e(line)}</p>`:''}<h2 tabindex="-1">${e(r.title||'Untitled')}</h2>${v.calling.trim()?`<p class="kind">${e(v.calling)}</p>`:''}${statusBadge(r.tags)}${tagsOf(r)}</header>
      ${v.words.trim()?`<blockquote class="first-words">${markdown(v.words)}</blockquote>`:''}
      ${r.review.length?`<p>2024 review needed · ${e(r.review.join(', '))}</p>`:''}
      ${r.body.trim()?prose(r.body):''}
      <div class="play">${trait(labels.voice,v.voice)}${trait(labels.habit,v.habit)}${trait(labels.look,v.look)}${trait(labels.motive,v.motive)}</div>
      ${v.secret.trim()?`<section class="said sealed private">${waxSeal('S')}<div><h3>Secret</h3>${prose(v.secret)}</div></section>`:''}
      ${ties(r,b.rows)}
      ${v.stats.trim()?`<section class="said" id="person-stats">${statsView(v.stats,b.stats)}</section>`:''}
      ${more?`<section class="said"><h3>More about them</h3><dl class="facts">${more}</dl></section>`:''}
      ${notes(r,b.note)}
      <div class="actions page-end"><button type="button" data-action="open" data-id="${e(r.id)}">Full entry and history</button><button type="button" data-action="handout" data-id="${e(r.id)}">Player handout</button>${npc('copy','Duplicate',r.id)}${npc('pin',r.fields.spotlight?'Pinned':'Pin',r.id,'','Pin on the Campaign page',{'aria-pressed':String(!!r.fields.spotlight)})}</div></article></div>`
}
