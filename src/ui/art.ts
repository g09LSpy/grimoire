import {plates} from './art-plates.ts'

export type Role='header'|'empty'|'scene'|'plate'|'creature'|'ornament'
/** One finished print. Pages show title, artist and date as its credit. */
export type Plate={
  id:string, file:string, width:number, height:number, alt:string,
  title:string, artist:string, date:string, source:string, licence:string,
  /** CSS object-position that keeps the subject in view when the print is cropped. */
  focus:string,
  roles:Role[],
  tabs?:string[], emptyTabs?:string[], scenes?:string[],
  creatures?:string[], types?:string[]
}
export {plates}

const byKey=(pick:(p:Plate)=>string[]|undefined)=>{
  const map=new Map<string,Plate>()
  for(const p of plates)for(const key of pick(p)??[])if(!map.has(key))map.set(key,p)
  return map
}
const headers=byKey(p=>p.tabs), empties=byKey(p=>p.emptyTabs), scenes=byKey(p=>p.scenes)
const large=byKey(p=>p.roles.includes('plate')?p.creatures:undefined)
const small=byKey(p=>p.roles.includes('creature')?p.creatures:undefined)
const families=byKey(p=>p.types)

/** 'monsters/hydra', 'Hydra' and 'Giant Boar' become 'hydra' and 'giant-boar'. */
export const slug=(name:string)=>name.slice(name.lastIndexOf('/')+1).toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'')
const words=(text:string)=>text.toLowerCase().match(/[a-z]+/g)??[]

export const plate=(id:string)=>plates.find(p=>p.id===id)
export const headerFor=(tab:string)=>headers.get(tab.toLowerCase())
export const emptyFor=(tab:string)=>empties.get(tab.toLowerCase())
/** A small print for lists and tokens. type is the stat block's line, such as 'Huge Dragon (Chromatic)'. */
export function forCreature(id:string,type=''):Plate|undefined{
  return small.get(slug(id))??words(type).map(w=>families.get(w)).find(Boolean)
}
/** A large print to stand beside a stat block. Few creatures have one. */
export const plateFor=(id:string)=>large.get(slug(id))
/** The first print that suits the words of a scene, for example 'Storm off the coast'. */
export const sceneFor=(text:string)=>words(text).map(w=>scenes.get(w)??scenes.get(w.replace(/s$/,''))).find(Boolean)
