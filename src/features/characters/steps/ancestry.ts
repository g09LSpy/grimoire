import {escape as e} from '../../../core/journal.ts'
import {origin} from '../catalog.ts'
import type {Builder} from '../state.ts'
import {list,names} from '../lists.ts'
import {input,lore,select} from '../ui.ts'

export function ancestry(b:Builder){
  const c=b.hero,o=origin(c.background)
  const choice=(key:'species'|'background',label:string,group:string)=>select(key,label,names(list(b.data,c,group)),c[key])
  return '<div class="hero-form">'+choice('species','Species','species')+choice('background','Background','backgrounds')+
    input('languages','Languages',c.languages)+'</div><p>Changing background replaces its granted skills, feat and increases.</p>'+
    '<p>'+e([o.feat,...o.skills].join(' · '))+'</p>'+lore(b.data,c,'species',c.species)+lore(b.data,c,'backgrounds',c.background)
}
