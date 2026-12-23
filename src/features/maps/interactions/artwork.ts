import {symbol} from '../../../assets/symbols.ts'
import {engraving} from '../catalogue.ts'
import {propArt,props} from '../furnish.ts'
import type {Shape} from '../model.ts'
import {stampArt} from '../palette.ts'
import {branded,isPicture,sourceOf} from '../pictures.ts'
import {ns} from './context.ts'

export function illustration(kind:string,id:string,image:string){
  const painting=branded(id),href=painting?sourceOf(painting):image
  if(painting||kind==='custom')return painting||isPicture(image)?'<image href="'+href+'" x="-.5" y="-.5" width="1" height="1"/>':''
  if(kind==='motif')return engraving(id)
  return stampArt(kind)||(props.includes(kind)?propArt(kind):symbol(kind))
}

// Reuse the same engraving for every instance of a variant in a stroke.
// Only transforms and draw order change while the pointer moves.
export function previewStamps(target:SVGGElement){
  const defs=document.createElementNS(ns,'defs'),ids=new Map<string,string>()
  const instances:SVGUseElement[]=[]
  target.append(defs)
  target.setAttribute('color','#b56341')
  function define({kind,asset,image}:Shape){
    const key=asset??kind,known=ids.get(key)
    if(known)return known
    const id='atlas-ghost-'+ids.size
    ids.set(key,id)
    const art=document.createElementNS(ns,'g')
    art.id=id;art.innerHTML=illustration(kind,asset??'',image??'')
    defs.append(art)
    return id
  }
  return (batch:Shape[])=>{
    for(let i=0;i<batch.length;i++){
      const {points,angle,size,detail,opacity}=batch[i],id=define(batch[i])
      if(!instances[i]){
        instances.push(document.createElementNS(ns,'use'))
        target.append(instances[i])
      }
      const use=instances[i],[x,y]=points[0]
      const transform=`translate(${x} ${y}) rotate(${angle??0}) scale(${(size??1)*(detail??1)})`
      if(use.getAttribute('transform')!==transform)use.setAttribute('transform',transform)
      if(use.getAttribute('href')!=='#'+id)use.setAttribute('href','#'+id)
      use.setAttribute('opacity',String(.25+.65*(opacity??1)))
    }
    while(instances.length>batch.length)instances.pop()!.remove()
  }
}
