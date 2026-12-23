import {plates,works} from './art-plates.ts'

export type Role='header'|'scene'|'plate'|'creature'|'kind'|'portrait'|'ornament'|'item'
/** One original work: who made it, where it came from and on what terms. */
export type Credit={title:string,artist:string,date:string,from:string,source:string,licence:string,path?:string}
/** who is 'any' only when the picture does not tell. trades are any of craft, inn, market, farm, water, road, court, temple, guard, scholar, underworld and wild.
 *  child marks the few portraits of children, who are always 'young'. */
export type Sitter={who:'she'|'he'|'any',age:'young'|'grown'|'old',species:string[],trades:string[],child?:true}
/** One finished picture. title, artist and date name its main work. */
export type Plate={
  id:string, file:string, width:number, height:number, alt:string,
  title:string, artist:string, date:string, source:string, licence:string,
  /** What was done to the originals. CC BY-SA asks for it to be said. */
  changes:string,
  /** Every work in the picture, as positions in works. */
  parts:number[],
  /** CSS object-position that keeps the subject in view when the picture is cropped. */
  focus:string,
  roles:Role[],
  tabs?:string[], emptyTabs?:string[], scenes?:string[],
  creatures?:string[], types?:string[],
  /** Creature types whose mood this picture gives, for creatures without a picture of their own. */
  kinds?:string[],
  /** Class, species and calling words for portraits. */
  people?:string[],
  /** Who the portrait could be, for the NPC generator. */
  sitter?:Sitter,
  /** The exact items it shows, as slug() makes them from the id. */
  items?:string[],
  /** Kinds of gear it can stand in for, such as sword or potion. */
  gear?:string[],
  /** Kinds of shop it suits, such as smithy or tavern. */
  shops?:string[],
  /** A picture of the DM's own. It has no painter to name. */
  own?:true
}
export {plates,works}
export const licences:Record<string,string>={
  'CC0 1.0':'https://creativecommons.org/publicdomain/zero/1.0/',
  'Public domain':'https://creativecommons.org/publicdomain/mark/1.0/',
  'CC BY-SA 3.0':'https://creativecommons.org/licenses/by-sa/3.0/',
  'CC BY-SA 4.0':'https://creativecommons.org/licenses/by-sa/4.0/'
}

const byKey=(pick:(p:Plate)=>string[]|undefined)=>{
  const map=new Map<string,Plate>()
  for(const p of plates)for(const key of pick(p)??[])if(!map.has(key))map.set(key,p)
  return map
}
const headers=byKey(p=>p.tabs), empties=byKey(p=>p.emptyTabs), scenes=byKey(p=>p.scenes)
const large=byKey(p=>p.roles.includes('plate')?p.creatures:undefined)
const small=byKey(p=>p.roles.includes('creature')?p.creatures:undefined)
const families=byKey(p=>p.types)
const kinds=byKey(p=>p.kinds)
const items=byKey(p=>p.items), shops=byKey(p=>p.shops)

/** Where a credit leads. The exact archive is in ASSETS.md; a link in the app should not start a download of 460 MB. */
export const workPage=(source:string)=>source.replace(/[^/]+\.(?:tar(?:\.\w+)?|zip|7z)$/,'')
/** 'monsters/hydra', 'Hydra' and 'Giant Boar' become 'hydra' and 'giant-boar'. */
export const slug=(name:string)=>name.slice(name.lastIndexOf('/')+1).toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'')
const words=(text:string)=>text.toLowerCase().match(/[a-z]+/g)??[]

// ---- Pictures that the DM put in the place of those of the app
let instead:ReadonlyMap<string,Plate>=new Map()
/** By the id of the picture that is replaced. Set again whenever the vault changes. */
export const setInstead=(own:ReadonlyMap<string,Plate>)=>{instead=own}
export const isReplaced=(id:string)=>instead.has(id)
/** What to show where this picture belongs. `plates` itself always holds the pictures of the app, for the credits. */
export const shown=<T extends Plate|undefined>(p:T):T=>(p&&instead.get(p.id) as T)??p
/** A picture of the DM's own, in the shape every page can draw. What the replaced one says about its subject stays. */
export const ownPlate=(file:string,alt:string,was?:Plate):Plate=>({
  roles:[],...was,id:was?.id??'',file,alt,own:true,width:0,height:0,focus:'50% 50%',title:'',artist:'',date:'',source:'',licence:'',changes:'',parts:[]
})

/** The picture of the app itself, whatever stands in its place. */
export const original=(id:string)=>plates.find(p=>p.id===id)
export const plate=(id:string)=>shown(original(id))
export const headerFor=(tab:string)=>shown(headers.get(tab.toLowerCase()))
export const emptyFor=(tab:string)=>shown(empties.get(tab.toLowerCase()))
/** The picture of a creature, for lists and tokens. type is the stat block's line, such as 'Huge Dragon (Chromatic)'. */
export function forCreature(id:string,type=''):Plate|undefined{
  return shown(small.get(slug(id))??words(type).map(w=>families.get(w)).find(Boolean))
}
/** The picture to stand beside a stat block, only when it shows this creature or a close relative. */
export const plateFor=(id:string)=>shown(large.get(slug(id)))
/** A place or mood for a creature type, such as 'Huge Dragon (Chromatic)' or 'undead'. It never shows the creature itself. */
export const forKind=(type:string):Plate|undefined=>shown(words(type).map(w=>kinds.get(w)??kinds.get(w.replace(/s$/,''))).find(Boolean))
/** The first picture that suits the words of a scene, for example 'Storm off the coast'. */
export const sceneFor=(text:string)=>shown(words(text).map(w=>scenes.get(w)??scenes.get(w.replace(/s$/,''))).find(Boolean))

/** Portraits a person can choose from, those matching the words first: 'elf ranger', 'Wizard'. */
export function portraits(text=''){
  const wanted=words(text)
  const score=(p:Plate)=>wanted.filter(w=>p.people?.includes(w)).length
  return plates.filter(p=>p.people).sort((a,b)=>score(b)-score(a)).map(shown)
}
/** The picture of a class, such as 'Wizard 3'. It stands for the class, not for one hero. */
export const classPortrait=(text:string)=>shown(words(text).map(w=>plates.find(p=>p.id==='portrait-'+w&&p.people?.[0]===w)).find(Boolean))

/** The picture that shows this very item, by 'magic-items/flame-tongue' or 'Flame Tongue'. */
export const forItem=(id:string):Plate|undefined=>shown(items.get(slug(id)))
/** Every picture that can stand in for a kind of gear, in file order. */
export const gearPlates=(kind:string):Plate[]=>plates.filter(p=>p.gear?.includes(kind.toLowerCase())).map(shown)
/** The interior or front of a kind of shop. */
export const shopPlate=(kind:string):Plate|undefined=>shown(shops.get(kind.toLowerCase()))
