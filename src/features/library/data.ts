import type {VaultRecord as Row} from '../../sync/vault.ts'
import {revise} from '../../core/journal.ts'

export const categories=['monsters','equipment','magic-items','spells','conditions','rules','glossary','classes','species','backgrounds','feats','tables']
export const tabOf=(k:string)=>k==='monsters'?'Monsters':['equipment','magic-items'].includes(k)?'Gear':'Rules'
export type Item={title:string,id:string,body:string,group:string,[key:string]:any}
const parsed=new Map<string,Item[]>()
export async function category(k:string){
  if(!categories.includes(k))throw Error('Unknown reference category')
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
    const rarity=line.match(/\b(Very Rare|Common|Uncommon|Rare|Legendary|Artifact)\b/g)?.join(', ')
    return {...r,group:line.slice(1).split(/,| \(/)[0],rarity,attunement:line.match(/Requires Attunement[^)]*/i)?.[0]}
  }
  if(k==='equipment'){
    const m=r.stats.Cost?.replaceAll(',','').match(/^(\d+) ([CSEGP]P)$/)
    const coins:Record<string,number>={CP:1,SP:10,EP:50,GP:100,PP:1000}
    return {...r,price:m?+m[1]*coins[m[2]]:undefined,weight:r.stats.Weight,damage:r.stats.Damage,properties:r.stats.Properties}
  }
  return {...r,group:k}
}
export const custom=(r:Row):Item=>({...r.fields,id:r.id,title:r.title,body:r.body,group:String(r.fields.group||r.fields.type||'Custom'),custom:true})
export const foe=(x:Item)=>({id:x.id,name:x.title,xp:Number(x.xp)||0,hp:Number(x.hp)||0,count:1,actions:x.body})
export async function monsters(rows:Row[]){
  return [...await category('monsters'),...rows.filter(x=>x.kind==='Monsters').map(custom)].map(foe)
}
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
