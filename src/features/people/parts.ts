// Small pieces that the pages of NPCs share. Data in, HTML out; every string is escaped here.
import {escape as e} from '../../core/journal.ts'
import type {VaultRecord as Row} from '../../sync/vault.ts'
import type {Plate} from '../../ui/art.ts'
import {attrs,credit,icon} from '../../ui/components.ts'
import {plateOf,pictureOf} from '../campaign/ui.ts'
import {statusBadge} from '../campaign/status.ts'
import {valuesOf} from './record.ts'

/** A button of the chapter itself. Those with data-action belong to the app. */
export const npc=(op:string,label:string,key='',cls='',name='',more:Record<string,string|boolean|undefined>={})=>
  `<button type="button"${attrs({class:cls||undefined,'data-npc':op,'data-key':key,'aria-label':name||undefined,title:name||undefined,...more})}>${label}</button>`
export const image=(src:string,alt='',lazy=true)=>`<img src="${e(src)}" alt="${e(alt)}" decoding="async"${lazy?' loading="lazy"':''}>`
/** Nobody painted this one. The mask of the chapter and a first letter stand in, and are plainly no portrait. */
export const noFace=(name:string)=>`<span class="faceless">${icon('npcs')}<b>${e([...name.trim()][0]??'')}</b></span>`

/** The portrait in its frame, with the words that belong under it. */
export function portrait(name:string,species:string,src?:string,plate?:Plate){
  const missing=species.trim()?`No portrait of ${/^[aeiou]/i.test(species)?'an':'a'} ${species.toLowerCase()} like this yet. Choose another, or add your own.`:'No portrait yet.'
  return `<div class="plate">${src?image(src,plate?.alt??'Portrait of '+(name||'somebody'),false):noFace(name)}</div>
    <figcaption class="credit">${plate?credit(plate):src?'':e(missing)}</figcaption>`
}
export const about=(r:Row)=>{const v=valuesOf(r);return [v.species,v.calling].filter(Boolean).join(' · ')}
export function card(r:Row,badge:string,favourites:boolean){
  const src=pictureOf(r),on=!!r.fields.starred,status=statusBadge(r.tags)
  return `<li class="beast person"><button type="button" class="beast-open" data-npc="view" data-key="${e(r.id)}"><span class="face">${src?image(src):noFace(r.title)}</span>
    ${badge||status?`<span class="badges">${badge?`<span class="badge">${e(badge)}</span>`:''}${status}</span>`:''}<span class="beast-words"><span class="name">${e(r.title||'Untitled')}</span><span class="about">${e(about(r))}</span></span></button>
    ${favourites?npc('star',icon('star'),r.id,'beast-star','Favourite: '+r.title,{'aria-pressed':String(on)}):''}</li>`
}
export {plateOf}
