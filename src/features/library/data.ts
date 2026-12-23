// Library entries in one shape, whether they come from the SRD files or from campaign homebrew.
import type {VaultRecord as Row} from '../../sync/vault.ts'
import {revise} from '../../core/journal.ts'
import {statusOf} from '../campaign/status.ts'
import {descriptors,typeOf} from '../../homebrew/schema.ts'
import {experience} from '../../homebrew/calc.ts'

export const categories=['monsters','equipment','magic-items','spells','conditions','rules','glossary','classes','subclasses',
  'species','backgrounds','feats','tables']
export const tabOf=(k:string)=>k==='monsters'?'Monsters':['equipment','magic-items'].includes(k)?'Gear':'Rules'
export type Item={title:string,id:string,body:string,group:string,[key:string]:any}

// The SRD prints each subclass at the end of its class.
const subclassHeading=/^### .+? Subclass: (.+)$/m
export function subclassesOf(classes:{title:string,body:string}[]){
  return classes.flatMap(c=>{
    const heading=subclassHeading.exec(c.body)
    if(!heading)return []
    const title=heading[1].trim()
    return [{id:'subclasses/'+title.toLowerCase().replace(/[^a-z0-9]+/g,'-'),title,parent:c.title,
      body:c.body.slice(heading.index+heading[0].length).trim(),group:'subclasses'}]
  })
}

const parsed=new Map<string,Item[]>()
export async function category(k:string){
  if(!categories.includes(k))throw Error('Unknown reference category')
  if(k==='subclasses'&&!parsed.has(k))parsed.set(k,subclassesOf(await category('classes')))
  if(!parsed.has(k)){
    const res=await fetch('/rules/'+k+'.json')
    if(!res.ok)throw Error('Cannot read '+k)
    parsed.set(k,(await res.json()).map(hydrate))
  }
  return parsed.get(k)!
}
// Deterministic extension of the pinned, hash-checked SRD import. Preserve original text.
export function hydrate(r:Item):Item{
  const k=r.id.split('/')[0], b=r.body
  if(k==='monsters'){
    const [,size,rawType,alignment]=r.creature.match(/^(\w+(?: or \w+)?) (?:Swarm of \w+ )?(\w+).*?, (.+)$/)??[]
    const type=rawType==='Beasts'?'Beast':rawType
    const xp=b.match(/\*\*CR\*\* [^(]+\((?:XP )?([\d,]+)/)?.[1]
    const numbers=(name:string)=>b.split('**'+name+'**')[1]?.split('\n')[0].match(/[+-]?\d+/g)?.map(Number)
    const details=Object.fromEntries([...b.matchAll(/^- \*\*([^*]+)\*\* (.+)$/gm)].map(m=>[m[1].toLowerCase(),m[2]]))
    return {...details,...r,size,type,alignment,group:type,xp:Number(xp?.replaceAll(',','')),scores:numbers('Score'),saves:numbers('Saving Throw')}
  }
  if(k==='magic-items'){
    const line=b.split('\n')[0]
    // An underscore counts as a letter for \b, and the line ends with one.
    const rarity=line.replaceAll('_',' ').match(/\b(Very Rare|Common|Uncommon|Rare|Legendary|Artifact)\b/g)?.join(', ')
    return {...r,group:line.slice(1).split(/,| \(/)[0],rarity,attunement:line.match(/Requires Attunement[^)]*/i)?.[0]}
  }
  if(k==='equipment'){
    const m=r.stats.Cost?.replaceAll(',','').match(/^(\d+) ([CSEGP]P)$/)
    const coins:Record<string,number>={CP:1,SP:10,EP:50,GP:100,PP:1000}
    return {...r,price:m?+m[1]*coins[m[2]]:undefined,weight:r.stats.Weight,damage:r.stats.Damage,properties:r.stats.Properties}
  }
  return {...r,group:k}
}

// Entries older than 0.7.0 wrote AC, HP and CR as free text.
function olderNumbers(f:Record<string,any>){
  const first=(a:unknown,b:unknown)=>a===undefined||a===''?b:a
  const number=(v:unknown)=>Number(/^\s*\d+/.exec(String(v??''))?.[0]??NaN)||''
  const cr=String(first(f.cr,f.CR)??'')
  return {cr,ac:first(f.ac,number(f.AC)),hp:first(f.hp,number(f.HP)),xp:first(f.xp,experience(cr)??'')}
}

// Rows are replaced when they change, so a row's entry is built once.
const customs=new WeakMap<Row,Item>()
export function custom(r:Row):Item{
  const known=customs.get(r)
  if(known)return known
  const {brew:_structured,...flat}=r.fields as Record<string,any>
  const type=r.kind==='Homebrew'?typeOf(r):undefined
  const group=String((type&&descriptors[type].group)||flat.group||flat.type||'Custom')
  const item:Item={...flat,...(r.kind==='Monsters'?olderNumbers(flat):{}),id:r.id,title:r.title,body:r.body,group,custom:true,
    status:statusOf(r.tags)}
  customs.set(r,item)
  return item
}

const plainNumber=(v:unknown)=>v===undefined||v===''||!Number.isFinite(Number(v))?undefined:Number(v)
/** What an encounter keeps of a creature. It is a copy, so a prepared fight does not change by itself. */
export const foe=(x:Item)=>{
  const optional={ac:plainNumber(x.ac),initiative:plainNumber(x.initiative),size:typeof x.size==='string'?x.size:undefined}
  return {
    id:x.id,name:x.title,xp:Number(x.xp)||0,hp:Number(x.hp)||0,count:1,actions:x.body,
    ...Object.fromEntries(Object.entries(optional).filter(([,v])=>v!==undefined))
  }
}
export const creatures=async(rows:Row[])=>[...await category('monsters'),...rows.filter(x=>x.kind==='Monsters').map(custom)]
export const conditionItems=async(rows:Row[])=>
  [...await category('conditions'),...rows.filter(x=>x.kind==='Homebrew').map(custom).filter(x=>x.group==='conditions')]
export const monsters=async(rows:Row[])=>(await creatures(rows)).map(foe)
export const craft=(price:number)=>({days:Math.max(1,Math.ceil(price/1000)),cost:Math.floor(price/2)})
export type Stack={id:string,title:string,qty:number}
export function stock(hero:Row,item:Pick<Item,'id'|'title'>,delta:number,copper:number){
  const pack:Stack[]=structuredClone(hero.fields.pack??[]) as Stack[]
  const stack=pack.find(x=>x.id===item.id)
  const qty=(stack?.qty??0)+delta,purse=Number(hero.fields.purse??0)+copper
  if(!Number.isSafeInteger(qty)||qty<0)throw Error('Check item quantity.')
  if(!Number.isSafeInteger(purse)||purse<0)throw Error('Check available funds in copper pieces.')
  if(stack)stack.qty=qty
  else if(qty)pack.push({id:item.id,title:item.title,qty})
  return revise(hero,{fields:{...hero.fields,purse,pack:pack.filter(x=>x.qty)}})
}
