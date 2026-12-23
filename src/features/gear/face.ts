// The picture of an item: the DM's own, a painting of this very thing, or of something of its kind. The last one says so.
import {escape as e} from '../../core/journal.ts'
import {forItem,gearPlates,type Plate} from '../../ui/art.ts'
import {credit,icon} from '../../ui/components.ts'
import type {Item} from '../library/data.ts'
import {gearKind} from './kinds.ts'
import type {Stack} from './holding.ts'

const originOf=(x:Item)=>typeof x.derivedFrom==='string'&&/^(equipment|magic-items)\//.test(x.derivedFrom)?x.derivedFrom:''
/** A copy of an item of the rule book keeps the picture of what it was made from. */
export const exactPlate=(x:Item)=>x.custom?forItem(x.title)??(originOf(x)?forItem(originOf(x)):undefined):forItem(x.id)
function spread(text:string){
  let n=7
  for(const ch of text)n=(n*31+ch.codePointAt(0)!)>>>0
  return n
}
// Of these the paintings of their kind show something else, such as a sundial for a crowbar. Their symbol says it better.
const unlike=new Set(['Club|Greatclub|Flail|Whip|Dart|Sickle|Sling|Blowgun|Padded Armor|Leather Armor|Hide Armor|Carpenter\'s Tools|Cobbler\'s Tools|Glassblower\'s Tools',
  'Jeweler\'s Tools|Leatherworker\'s Tools|Mason\'s Tools|Potter\'s Tools|Tinker\'s Tools|Weaver\'s Tools|Woodcarver\'s Tools|Disguise Kit|Poisoner\'s Kit',
  'Thieves\' Tools|Climber\'s Kit|Healer\'s Kit|Crowbar|Ladder|Pole|Ram, Portable|Shovel|Bedroll|Blanket|Tent|Ball Bearings|Block and Tackle|Caltrops',
  'Grappling Hook|Hunting Trap|Spikes, Iron|Signal Whistle|Broom of Flying|Cube of Force|Instant Fortress|Feather Token|Goggles of Night|Eyes of Charming',
  'Eyes of Minute Seeing|Horseshoes of a Zephyr'].flatMap(line=>line.split('|')))
/** The same thing always gets the same picture, and its neighbours get others. */
export function kindPlate(kind:string,name:string):Plate|undefined{
  const list=gearPlates(kind)
  return list.length?list[spread(name)%list.length]:undefined
}
export type Face={src?:string,plate?:Plate,/** Not the thing itself. */ kind?:string}
export function faceOf(x:Item,own?:string|Plate):Face{
  if(own)return typeof own==='string'?{src:own}:own.own?{src:own.file}:{plate:own}
  const plate=exactPlate(x)
  if(plate)return {plate}
  const kind=gearKind(x)
  return {plate:unlike.has(x.title)?undefined:kindPlate(kind,x.title),kind}
}
export const picture=({src,plate}:Face,alt='')=>src?`<img src="${e(src)}" alt="${e(alt)}" loading="lazy" decoding="async">`:
  plate?`<img src="${e(plate.file)}"${plate.own?'':` width="${plate.width}" height="${plate.height}"`} alt="${e(alt)}" loading="lazy" decoding="async" style="--focus-at:${e(plate.focus)}">`:''
export const kindIcon=(kind:string)=>icon('gear-'+kind)
export const itemFigure=(x:Item,own?:string|Plate)=>{
  const f=faceOf(x,own)
  if(f.src)return `<figure class="plate-block"><div class="plate tall">${picture(f,x.title)}</div></figure>`
  const said=f.kind?`<span class="no-picture">No picture of this very item yet.${f.plate?' This is one like it.':''}</span>`:''
  return `<figure class="plate-block"><div class="plate tall${f.plate?'':' blank-kind'}">${f.plate?picture(f,f.plate.alt):`<span class="sigil">${kindIcon(f.kind!)}</span>`}</div><figcaption class="credit">${said}${f.plate?credit(f.plate):''}</figcaption></figure>`
}
/** The small square beside a line of a list. */
export function thumb(s:Pick<Stack,'title'|'look'>,x?:Item,own?:string|Plate){
  const kind=x?gearKind(x):s.look??'chest',f=x?faceOf(x,own):{plate:s.look?kindPlate(s.look,s.title):undefined}
  return `<span class="thumb">${f.src||f.plate?picture(f):kindIcon(kind)}</span>`
}
