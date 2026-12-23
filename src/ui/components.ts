// Small render functions: plain data in, HTML out. Every string is escaped here.
// Only parameters whose name ends in Html are inserted as they are, so pass them finished markup and nothing a user typed.
import {escape as e} from '../core/journal.ts'
import {isReplaced,licences,workPage,type Plate} from './art.ts'

type Attrs=Record<string,string|number|boolean|undefined>
/** data-action, aria-current and the like. false and undefined leave the attribute out. */
export const attrs=(list:Attrs={})=>Object.entries(list)
  .filter(([,v])=>v!==undefined&&v!==false)
  .map(([k,v])=>v===true?' '+k:` ${k}="${e(v)}"`).join('')
export const icon=(id:string)=>`<svg class="icon" aria-hidden="true"><use href="/src/assets/icons.svg#${e(id)}"/></svg>`

const image=(p:Plate,alt:string,lazy=true)=>
  `<img src="${e(p.file)}"${p.own?'':` width="${p.width}" height="${p.height}"`} alt="${e(alt)}" decoding="async"${lazy?' loading="lazy"':''} style="--focus-at:${e(p.focus)}">`
const licenceLink=(name:string)=>licences[name]?`<a href="${e(licences[name])}" target="_blank" rel="noreferrer license">${e(name)}</a>`:e(name)
/** The line that belongs with every picture. A CC BY-SA picture also names its licence. */
export const credit=(p:Plate)=>p.own?'':
  `${e(p.artist)}, <a href="${e(workPage(p.source))}" target="_blank" rel="noreferrer"><cite>${e(p.title)}</cite></a>`+
  (p.licence.startsWith('CC BY')?`, ${licenceLink(p.licence)}, changed`:`, ${e(p.date)}`)

/** A picture with its credit. look: framed, vignette or tall. */
export function plateFigure(p:Plate|undefined,look='framed',showCredit=true){
  if(!p)return ''
  const print=`<div class="plate ${e(look)}${p.own?' own':''}">${image(p,p.alt)}</div>`
  return `<figure class="plate-block">${print}${showCredit&&!p.own?`<figcaption class="credit">${credit(p)}</figcaption>`:''}</figure>`
}

export type PageHeader={title:string,eyebrow?:string,lede?:string,plate?:Plate,actionsHtml?:string,asideHtml?:string,/** A button in the corner of the painting. */ cornerHtml?:string,embers?:boolean}
const embers=`<div class="embers" aria-hidden="true">${'<i></i>'.repeat(14)}</div>`
/** Opens a chapter. embers lets sparks rise in front of the art. asideHtml puts a second passage on the right, such as last session's recap. */
export function pageHeader(page:PageHeader){
  const {title,eyebrow,lede,plate,actionsHtml,asideHtml}=page
  return `<header class="folio-head${plate?'':' bare'}${asideHtml?' paired':''}">
    ${plate?`<div class="plate${isReplaced(plate.id)?' own':''}">${image(plate,'',false)}${page.embers?embers:''}</div>`:''}
    <div class="words">${eyebrow?`<p class="eyebrow">${e(eyebrow)}</p>`:''}<h1 id="chapter-title" tabindex="-1">${e(title)}</h1>
    ${lede?`<p class="lede">${e(lede)}</p>`:''}${actionsHtml?`<div class="actions">${actionsHtml}</div>`:''}</div>
    ${asideHtml?`<div class="aside">${asideHtml}</div>`:''}
    ${plate&&!plate.own?`<p class="credit">${credit(plate)}</p>`:''}${page.cornerHtml??''}</header>`
}

export const sectionHead=(title:string,note='',toolsHtml='',level:2|3=2)=>
  `<div class="section-head"><h${level}>${e(title)}</h${level}>${note?`<span class="note">${e(note)}</span>`:''}${toolsHtml?`<div class="tools">${toolsHtml}</div>`:''}</div>`

export const thumb=(p?:Plate,glyph='')=>p?`<span class="thumb">${image(p,'')}</span>`:glyph?`<span class="thumb glyph">${icon(glyph)}</span>`:''

export type ListRow={
  title:string, about?:string, figure?:string, figureLabel?:string, figureTitle?:string, plate?:Plate, glyph?:string,
  /** Address of the entry's own picture. It wins over a plate. */ picture?:string,
  /** A word set apart, such as a status. */ badge?:string, current?:boolean, attrs?:Attrs}
const ownPicture=(src:string)=>`<span class="thumb"><img src="${e(src)}" alt="" loading="lazy" decoding="async"></span>`
/** A row that opens something. It is a button. Pass data-action and data-id in attrs. */
export function listRow(r:ListRow){
  const label=r.figureLabel?`<abbr${attrs({title:r.figureTitle})}>${e(r.figureLabel)}</abbr> `:''
  return `<button type="button" class="entry${r.picture||r.plate||r.glyph?'':' plain'}"${attrs({...r.attrs,'aria-current':r.current?'true':undefined})}>
    ${r.picture?ownPicture(r.picture):thumb(r.plate,r.glyph)}<span class="name">${e(r.title)}</span>
    <span class="about">${e(r.about??'')}${r.badge?` <span class="badge">${e(r.badge)}</span>`:''}</span>
    ${r.figure?`<span class="figure">${label}${e(r.figure)}</span>`:''}</button>`
}
export const list=(rows:ListRow[])=>`<ul class="entries">${rows.map(r=>`<li>${listRow(r)}</li>`).join('')}</ul>`

export type Fact=[label:string,value:string|number|undefined,title?:string]
const facts=(items:Fact[])=>items.filter(([,v])=>v!==undefined&&v!=='')
/** AC, HP, Speed. Set inline for the short form under a name. */
export const statLine=(items:Fact[],inline=false)=>
  `<dl class="statline${inline?' inline':''}">${facts(items).map(([k,v,t])=>`<div><dt>${t?`<abbr title="${e(t)}">${e(k)}</abbr>`:e(k)}</dt><dd>${e(v)}</dd></div>`).join('')}</dl>`
export const factList=(items:Fact[])=>
  facts(items).length?`<dl class="facts">${facts(items).map(([k,v])=>`<div><dt>${e(k)}</dt><dd>${e(v)}</dd></div>`).join('')}</dl>`:''

export const abilities=['Str','Dex','Con','Int','Wis','Cha'] as const
export type Ability={score:number,save?:number}
export type Abilities=Record<typeof abilities[number],Ability>
export const modifier=(score:number)=>Math.floor((score-10)/2)
export const signed=(n:number)=>n<0?'−'+-n:'+'+n
/** Score, modifier and save, as the 2024 stat block prints them. A save that beats the modifier is marked. */
export function abilityTable(a:Abilities){
  const row=(name:string,cell:(x:Ability)=>string)=>`<tr><th scope="row">${name}</th>${abilities.map(k=>cell(a[k])).join('')}</tr>`
  return `<table class="abilities"><thead><tr><td></td>${abilities.map(k=>`<th scope="col">${k}</th>`).join('')}</tr></thead><tbody>
    ${row('Score',x=>`<td>${e(x.score)}</td>`)}${row('Mod',x=>`<td>${signed(modifier(x.score))}</td>`)}
    ${row('Save',x=>{
      const mod=modifier(x.score),save=x.save??mod
      return `<td${save>mod?' class="proficient"':''}>${signed(save)}</td>`
    })}</tbody></table>`
}

export type Passage={name?:string,text:string}
export type StatBlock={
  name:string, kind:string, ac?:string|number, initiative?:string, hp?:string|number, speed?:string, abilities?:Abilities,
  facts?:Fact[], sections?:{title:string,lead?:string,passages:Passage[]}[], source?:string,
  /** Buttons under the name. */ actionsHtml?:string,
  /** Finished markup in place of facts and sections. */ detailHtml?:string
}
/** The 2024 layout: name, kind, AC to Speed, abilities, details, then traits and actions in the order given. */
export function statBlock(s:StatBlock){
  const passage=(p:Passage)=>`<p>${p.name?`<b class="run">${e(p.name)}.</b> `:''}${e(p.text)}</p>`
  return `<article class="creature"><header><h2>${e(s.name)}</h2><p class="kind">${e(s.kind)}</p></header>${s.actionsHtml??''}
    ${statLine([['AC',s.ac],['Initiative',s.initiative],['HP',s.hp],['Speed',s.speed]])}${s.abilities?abilityTable(s.abilities):''}
    ${s.detailHtml??''}${factList(s.facts??[])}<div class="passages">${(s.sections??[]).filter(x=>x.passages.length).map(x=>`<section><h3>${e(x.title)}</h3>
    ${x.lead?`<p class="lead">${e(x.lead)}</p>`:''}${x.passages.map(passage).join('')}</section>`).join('')}</div>
    ${s.source?`<footer>${e(s.source)}</footer>`:''}</article>`
}

export type ItemCard={name:string,kind:string,price?:string,weight?:string,attunement?:string,facts?:Fact[],text?:string,actionsHtml?:string}
export function itemCard(i:ItemCard){
  return `<article class="item"><h3>${e(i.name)}</h3><p class="kind">${e(i.kind)}${i.attunement?`, <span class="attune">${e(i.attunement)}</span>`:''}</p>
    ${i.price||i.weight?`<p class="price">${e(i.price??'')}${i.weight?`<small>${e(i.weight)}</small>`:''}</p>`:''}
    ${factList(i.facts??[])}${i.text?`<p class="body">${e(i.text)}</p>`:''}${i.actionsHtml?`<div class="actions">${i.actionsHtml}</div>`:''}</article>`
}

export type EntryPage={
  name:string, eyebrow?:string, kind?:string, price?:string, weight?:string, stats?:Fact[], source?:string,
  actionsHtml?:string, detailHtml?:string
}
/** An item, a spell or a page of the rules, in the same hand as a stat block. */
export function entryPage(p:EntryPage){
  const price=p.price||p.weight?`<p class="price">${e(p.price??'')}${p.weight?`<small>${e(p.weight)}</small>`:''}</p>`:''
  return `<article class="creature leaf"><header>${p.eyebrow?`<p class="eyebrow">${e(p.eyebrow)}</p>`:''}<h2>${e(p.name)}</h2>
    ${p.kind?`<p class="kind">${e(p.kind)}</p>`:''}${price}</header>${p.actionsHtml??''}
    ${facts(p.stats??[]).length?statLine(p.stats!):''}${p.detailHtml??''}${p.source?`<footer>${e(p.source)}</footer>`:''}</article>`
}

/** Opening words with a painted first letter. */
export const dropCap=(text:string)=>`<p class="initial">${e(text)}</p>`

export const ornament=()=>`<div class="ornament" aria-hidden="true"><svg viewBox="0 0 92 26">
  <path d="M46 3 55 13 46 23 37 13Z M46 8 50.5 13 46 18 41.5 13Z M37 13C30 2 18 4 18 12c0 5 7 6 8 1 M55 13c7-11 19-9 19-1 0 5-7 6-8 1 M37 13c-8 11-22 9-33 0 M55 13c8 11 22 9 33 0"/></svg></div>`

/** A pressed wax seal with one or two letters. label is what a screen reader hears. */
export const waxSeal=(mark='G',label='')=>`<span class="seal"${label?` role="img" aria-label="${e(label)}"`:' aria-hidden="true"'}><svg viewBox="0 0 100 100">
  <path fill="currentColor" d="M49 4c9-3 14 5 22 7s17 3 19 13-1 15 3 23 5 15-1 23-12 8-17 15-14 12-23 9-14 1-23-1-13-10-19-17S1 63 4 53s1-15 5-24 10-10 17-15S40 7 49 4Z"/>
  <circle class="press" cx="50" cy="50" r="32"/><circle class="press" cx="50" cy="50" r="28" stroke-dasharray="1.5 3"/>
  <path class="shine" d="M20 40c4-11 11-18 22-21M81 60c-3 9-9 15-17 19"/><text class="mark" x="50" y="61">${e(mark.slice(0,2))}</text></svg></span>`

export type EmptyState={title:string,text:string,plate?:Plate,actionsHtml?:string}
export const emptyState=({title,text,plate,actionsHtml}:EmptyState)=>
  `<div class="blank">${plateFigure(plate,'vignette',false)}<h3>${e(title)}</h3><p>${e(text)}</p>
  ${actionsHtml?`<div class="actions">${actionsHtml}</div>`:''}${plate&&!plate.own?`<p class="credit">${credit(plate)}</p>`:''}</div>`

export type Tab={id:string,label:string,count?:number,attrs?:Attrs}
/** Views of one page. For a real tab panel pass role and aria-selected in attrs. */
export const tabs=(items:Tab[],current:string,label:string)=>`<nav class="tabs" aria-label="${e(label)}">${items.map(t=>
  `<button type="button"${attrs({...t.attrs,'data-tab':t.id,'aria-current':t.id===current?'true':undefined})}>${e(t.label)}${t.count===undefined?'':`<span class="count">${t.count}</span>`}</button>`).join('')}</nav>`
/** One choice out of a few, as radio buttons. */
export const pills=(name:string,items:[value:string,label:string][],current:string,label:string)=>
  `<fieldset class="pills"><legend class="sr">${e(label)}</legend>${items.map(([v,text])=>
    `<label><input type="radio" name="${e(name)}" value="${e(v)}"${v===current?' checked':''}><span>${e(text)}</span></label>`).join('')}</fieldset>`

export type Choice={name:string,label:string,options:[value:string,label:string][],value?:string}
export type FilterBar={placeholder:string,query?:string,choices:Choice[],count?:string,open?:boolean,id?:string}
/** Search with its filters. On a phone the filters fold behind one button that says how many are on. */
export function filterBar(f:FilterBar){
  const on=f.choices.filter(c=>c.value).length
  const choice=(c:Choice)=>`<label>${e(c.label)}<select name="${e(c.name)}">${c.options.map(([v,text])=>
    `<option value="${e(v)}"${v===(c.value??'')?' selected':''}>${e(text)}</option>`).join('')}</select></label>`
  return `<form class="filters" role="search"><label class="find"><span class="sr">${e(f.placeholder)}</span>${icon('search')}
    <input type="search" name="q"${attrs({id:f.id})} value="${e(f.query??'')}" placeholder="${e(f.placeholder)}" autocomplete="off"></label>
    ${f.choices.length?`<details${f.open?' open':''}><summary>${icon('filter')}<span>Filters${on?` (${on})`:''}</span></summary>
    <div class="choices">${f.choices.map(choice).join('')}</div></details>`:''}
    ${f.count===undefined?'':`<p class="count" aria-live="polite">${e(f.count)}</p>`}</form>`
}

export type Chapter={id:string,label:string,icon:string,attrs?:Attrs}
const chapterLink=(c:Chapter,current:string)=>
  `<button type="button"${attrs({...c.attrs,'aria-current':c.id===current?'page':undefined})}>${icon(c.icon)}<span>${e(c.label)}</span></button>`
/** The bar across the top. On a phone its chapters become the drawer that the dock opens, so each chapter exists once. */
export const topBar=(chapters:Chapter[],current:string,toolsHtml='')=>
  `<header class="bar"><span class="brand">Grimoire</span><nav id="chapters" aria-label="Chapters">${chapters.map(c=>chapterLink(c,current)).join('')}</nav>
  <div class="tools">${toolsHtml}</div></header>`
/** The dock of a phone: four chapters and the button for all of them. data-shell buttons belong to src/app/shell.ts. */
export const dock=(chapters:Chapter[],current:string,first:string[])=>
  `<div class="dock" role="navigation" aria-label="Main chapters">${first.slice(0,4).map(id=>chapters.find(c=>c.id===id)).map(c=>c?chapterLink(c,current):'').join('')}
  <button type="button" data-shell="drawer" aria-controls="chapters" aria-expanded="false">${icon('menu')}<span>All</span></button></div>`
