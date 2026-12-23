// The picture and the page of everyone in a fight.
import {escape as e} from '../../core/journal.ts'
import type {VaultRecord as Row} from '../../sync/vault.ts'
import {abilityKeys} from '../../homebrew/schema.ts'
import {classPortrait} from '../../ui/art.ts'
import {icon} from '../../ui/components.ts'
import {pictureOf,plateOf} from '../campaign/ui.ts'
import {faceOf,facePicture} from '../library/bestiary.ts'
import type {Item} from '../library/data.ts'
import {pageOf} from '../library/pages.ts'
import {pictureRows} from '../library/pictures.ts'
import {idOf,type Combatant} from './model.ts'
import {statsOf} from './stats.ts'

export type Faces={of:(c:Combatant)=>string,item:(id:string)=>Item|undefined,creature:(x:Item)=>string}
export function facesOf(rows:Row[],items:Map<string,Item>,picture:(imageId?:string)=>string|undefined):Faces{
  const byId=new Map(rows.map(r=>[r.id,r])),own=pictureRows(rows)
  const shelf={picture:(x:Item)=>{const r=(x.custom?byId:own).get(x.id);return r&&(picture(r.imageId)??plateOf(r)?.file)}}
  const letter=(name:string)=>`<span class="face letter" aria-hidden="true">${e([...name][0]??'?')}</span>`
  const still=(src:string)=>`<span class="face"><img src="${e(src)}" alt="" loading="lazy" decoding="async"></span>`
  const creature=(x:Item)=>faceOf(shelf,x).src||faceOf(shelf,x).plate?facePicture(shelf,x):`<span class="face"><span class="sigil">${icon('monsters')}</span></span>`
  return {
    item:id=>items.get(id),creature,
    of(c){
      if(c.foe)return creature(items.get(c.foe.id)??{id:c.foe.id,title:c.foe.name,body:String(c.foe.actions),group:''})
      const row=byId.get(idOf(c.key)),src=row&&pictureOf(row)
      if(src)return still(src)
      const levels=(row?.fields.hero as {levels?:unknown}|undefined)?.levels
      const art=classPortrait(Array.isArray(levels)?String(levels[0]??''):String(row?.fields.Class??''))
      return art?still(art.file):letter(c.name)
    }
  }
}

/** The stat block as the encounter keeps it, which may be older than the one in the library. */
export function stagePage(c:Combatant){
  const body=String(c.foe!.actions),stats=statsOf(body)
  const six=(x:Record<string,number|undefined>)=>abilityKeys.every(k=>typeof x[k]==='number')?abilityKeys.map(k=>x[k]):undefined
  return pageOf('monster',{title:c.foe!.name,body,group:'',fields:{ac:c.foe&&stats.ac,hp:c.foe!.hp,scores:six(stats.scores),saves:six(stats.saves)}})
}

// ---- Spells and conditions named in a stat block open their text
export type Lore={find:(name:string)=>Item|undefined,conditions:string[]}
const wrap=(id:string,text:string)=>{
  const b=document.createElement('button')
  Object.assign(b,{type:'button',className:'lore',textContent:text,title:'Read '+text})
  b.dataset.war='rule'
  b.dataset.key=id
  return b
}
export function linkLore(block:Element,lore:Lore){
  block.querySelectorAll('.passages em').forEach(em=>{
    const x=em.closest('button')?undefined:lore.find('spells:'+(em.textContent??''))
    if(x)em.replaceChildren(wrap(x.id,em.textContent!))
  })
  if(!lore.conditions.length)return
  const names=lore.conditions.map(n=>n.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')).join('|')
  const word=new RegExp('\\b('+names+')\\b')
  const walker=document.createTreeWalker(block,NodeFilter.SHOW_TEXT),nodes:Text[]=[]
  for(let n=walker.nextNode() as Text|null;n;n=walker.nextNode() as Text|null)
    if(n.parentElement?.closest('.passages,.facts')&&!n.parentElement.closest('button,h3,h4,.run'))nodes.push(n)
  for(let node of nodes)for(let m=word.exec(node.data);m;m=word.exec(node.data)){
    const at=node.splitText(m.index),rest=at.splitText(m[0].length),x=lore.find('conditions:'+m[0])
    if(x)at.replaceWith(wrap(x.id,m[0]))
    node=rest
  }
}
