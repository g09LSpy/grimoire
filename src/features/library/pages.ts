// The page of one entry: a stat block, an item, a spell or a rule. Every fact is printed once.
import {body,mirror} from '../../homebrew/convert.ts'
import type {Brew} from '../../homebrew/schema.ts'
import {escape as e,markdown} from '../../core/journal.ts'
import {abilities,entryPage,statBlock,type Abilities,type Fact} from '../../ui/components.ts'
import type {Item} from './data.ts'
import {factOf,proseHtml,readLeaf,type Leaf} from './leaf.ts'
import {label,price} from './ui.ts'

/** What to print: the text of the entry and its loose fields, both from the structured data when there is any. */
export type Sheet={title:string,body:string,fields:Record<string,any>,group:string}
export function sheetOf(x:Item,brew?:Brew):Sheet{
  if(!x.custom||!brew)return {title:x.title,body:x.body,fields:x,group:x.group}
  return draftSheet(x.title,brew,x)
}
export function draftSheet(title:string,brew:Brew,held:Record<string,any>={}):Sheet{
  const flat=mirror(brew,title)
  return {title,body:body(brew,title),fields:{...held,...flat.fields},group:flat.group}
}

const factsHtml=(rows:[string,string][])=>rows.length?
  '<dl class="facts">'+rows.map(([k,v])=>'<div><dt>'+e(k)+'</dt><dd>'+markdown(v)+'</dd></div>').join('')+'</dl>':''
const without=({facts}:Leaf,...labels:string[])=>facts.filter(([k])=>!labels.includes(k))
const words=(v:unknown)=>v==null||v===''?undefined:Array.isArray(v)?v.join(', '):String(v)
/** Fields that the text of the entry leaves out, as damaged or very old entries do. */
const missing=(leaf:Leaf,fields:Record<string,any>,keys:string[])=>keys
  .map((k):[string,string|undefined]=>[label(k),words(fields[k])])
  .filter((x):x is [string,string]=>x[1]!==undefined&&!leaf.facts.some(([k])=>k.toLowerCase()===x[0].toLowerCase()))

function six(value:unknown){
  const all=Array.isArray(value)?value:String(value??'').match(/[+-]?\d+/g)?.map(Number)
  return all?.length===6?all as number[]:undefined
}
function abilityScores(fields:Record<string,any>):Abilities|undefined{
  const scores=six(fields.scores),saves=six(fields.saves)
  return scores&&Object.fromEntries(abilities.map((k,i)=>[k,{score:scores[i],save:saves?.[i]}])) as Abilities
}

/** The text of the page, with the printed ability scores where no table was drawn from them. */
const passages=({scores,rest}:Leaf,withScores=true)=>
  '<div class="passages">'+proseHtml((withScores?scores+'\n':'')+rest)+'</div>'

type Frame={actionsHtml?:string,source?:string}
function monsterPage({title,body,fields}:Sheet,frame:Frame){
  const leaf=readLeaf(body),abilities=abilityScores(fields)
  const shown=['AC','Initiative','HP','Speed']
  const extra=missing(leaf,fields,['skills','vulnerabilities','resistances','immunities','senses','languages','cr',
    ...(factOf(leaf,'CR')||fields.cr?[]:['xp']),...(abilities?[]:['scores','saves'])])
  return statBlock({
    name:title,kind:leaf.lead||[[fields.size,fields.type].filter(Boolean).join(' '),fields.alignment].filter(Boolean).join(', '),
    ac:factOf(leaf,'AC')??words(fields.ac),initiative:factOf(leaf,'Initiative')??words(fields.initiative),
    hp:factOf(leaf,'HP')??words(fields.hp),speed:factOf(leaf,'Speed')??words(fields.speed),abilities,...frame,
    detailHtml:factsHtml([...without(leaf,...shown),...extra])+passages(leaf,!abilities)
  })
}

function itemPage({title,body,fields,group}:Sheet,frame:Frame){
  const leaf=readLeaf(body)
  const headline=['Damage','Armor Class (AC)','Bonus'],hidden=[...headline,'Cost','Weight']
  // The italic line of a magic item already names its rarity and attunement.
  const kind=leaf.lead||[group,fields.rarity,fields.attunement].filter(Boolean).join(', ')
  const stats:Fact[]=[['Damage',factOf(leaf,'Damage')??words(fields.damage)],['Armor Class',factOf(leaf,'Armor Class (AC)')],
    ['Magic bonus',factOf(leaf,'Bonus')]]
  return entryPage({
    name:title,kind,price:price(fields.price)||factOf(leaf,'Cost'),weight:weight(factOf(leaf,'Weight')??words(fields.weight)),stats,...frame,
    detailHtml:factsHtml([...without(leaf,...hidden),...missing(leaf,fields,['properties','requirements','charges'])])+
      passages(leaf)
  })
}
const weight=(text?:string)=>text==='—'?undefined:text

// Short values that a DM looks for first stand in large figures.
const headlines=['Casting Time','Range','Duration','Creature Type','Size','Speed']
function rulePage({title,body,group}:Sheet,frame:Frame,custom:boolean){
  const leaf=readLeaf(body),short=([k,v]:[string,string])=>headlines.includes(k)&&v.length<27
  // "Playing the Game · Initiative" is the page Initiative of that chapter.
  const at=custom?-1:title.lastIndexOf(' · ')
  return entryPage({
    eyebrow:[at<0?label(group):title.slice(0,at)].join(''),name:title.slice(at<0?0:at+3),kind:leaf.lead,...frame,
    stats:leaf.facts.filter(short),
    detailHtml:factsHtml(leaf.facts.filter(f=>!short(f)))+passages(leaf)
  })
}

function recipePage({title,body,fields}:Sheet,frame:Frame,makesHtml:string){
  const leaf=readLeaf(body)
  return entryPage({
    eyebrow:'Recipe',name:title,...frame,
    stats:[['Materials cost',price(fields.cost)],['Days worked',(fields.progress||0)+' of '+(fields.days||'?')]],
    detailHtml:makesHtml+factsHtml([...missing(leaf,fields,['materials','tools']),...leaf.facts])+
      passages(leaf)
  })
}

export type PageKind='monster'|'item'|'recipe'|'rule'
export function pageOf(kind:PageKind,sheet:Sheet,frame:Frame&{custom?:boolean,makesHtml?:string}={}){
  const {custom=true,makesHtml='',...rest}=frame
  switch(kind){
    case 'monster':return monsterPage(sheet,rest)
    case 'item':return itemPage(sheet,rest)
    case 'recipe':return recipePage(sheet,rest,makesHtml)
    case 'rule':return rulePage(sheet,rest,custom)
  }
}
