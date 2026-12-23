// What an item is, for its picture, its place on the wall and the shops that would sell it. Works the same for the rule
// book and for homebrew, because it reads the category, the group and the name.
import type {Item} from '../library/data.ts'

/** Shelves of the wall, in order. */
export const shelves=[['weapon','Weapons','gear-sword'],['armor','Armor','gear-armor'],['potion','Potions','gear-potion'],['scroll','Scrolls','gear-scroll'],
  ['ring','Rings','gear-ring'],['arcane','Staffs, wands, rods','gear-staff'],['worn','Worn wonders','gear-cloak'],['wonder','Other wonders','gear-orb'],
  ['gear','Adventuring gear','gear-bag'],['tool','Tools','gear-tool'],['mount','Mounts, vehicles','gear-mount'],['other','Everything else','gear-chest']] as const
export type ShelfId=typeof shelves[number][0]

// The first line that fits decides. The more telling a word, the higher it stands.
const names:[kind:string,words:RegExp][]=[
  ['holy',/\b(holy symbol|censer|talisman|reliquary|prayer book|incense)\b/],
  ['ammunition',/\b(ammunition|arrows?|bolts?|bullets?|needles)\b(?!-)/],
  ['crossbow',/crossbow/],['firearm',/\b(musket|pistol|rifle|gun|blunderbuss)\b/],
  ['shield',/\b(shield|buckler|pavise)\b/],
  ['armor',/\b(armor|armour|mail|plate|breastplate|elven chain|studded leather|brigandine|cuirass|hauberk)\b/],
  ['bow',/\b(bow|longbow|shortbow|oathbow|sling|blowgun)\b/],
  ['dagger',/\b(dagger|knife|dirk|stiletto|darts?|sickle|kris)\b/],
  ['axe',/\b(axe|battleaxe|greataxe|handaxe|hatchet)\b/],
  ['mace',/\b(mace|hammer|warhammer|maul|club|greatclub|flail|morningstar|war pick|thrower|cudgel|whip)\b/],
  ['polearm',/\b(spear|pike|halberd|glaive|lance|trident|javelin|voulge|polearm|partisan|gaff|harpoon)\b/],
  ['sword',/\b(sword|longsword|shortsword|greatsword|rapier|scimitar|blade|sabre|saber|flame tongue|frost brand|holy avenger|defender|dragon slayer|giant slayer|nine lives stealer|falchion|cutlass)\b/],
  ['staff',/\b(staff|quarterstaff|broom)\b/],['wand',/\bwand\b/],['rod',/\brod\b/],['ring',/\bring\b(?! mail)/],
  ['orb',/\b(orb|crystal ball|sphere|globe)\b/],
  ['mirror',/\b(mirror|spyglass|magnifying glass|goggles|eyes|lens|spectacles)\b/],
  ['helm',/\b(helm|helmet)\b/],['hat',/\b(hat|cap|circlet|headband|crown|diadem|mask)\b/],
  ['gloves',/\b(gloves?|gauntlets?|bracers?)\b/],['boots',/\b(boots?|slippers?|shoes?|horseshoes)\b/],['belt',/\b(belt|girdle|sash)\b/],
  ['cloak',/\b(cloak|cape|mantle|robes?|clothes|costume|wings|coat|tunic|dress|vestments?)\b/],
  ['amulet',/\b(amulet|necklace|periapt|medallion|brooch|scarab|pendant|locket|torc|earrings?)\b/],
  ['figurine',/\b(figurine|statuette|idol|token|doll)\b/],['carpet',/\b(carpet|rug|tapestry|portable hole)\b/],
  ['potion',/\b(potions?|elixir|philter|antitoxin|poison|draught)\b/],
  ['instrument',/\b(instrument|horn|pipes?|lute|flute|drum|harp|bell|chime|whistle|lyre|fiddle)\b/],
  ['book',/\b(book|tome|manual|grimoire|codex|journal|deck)\b/],['scroll',/\b(scroll|map|paper|parchment|letter|deed|ink|pen)\b/],
  ['lamp',/\b(lamp|lantern|candle|torch|tinderbox|brazier)\b/],
  ['bottle',/\b(acid|fire|holy water|oil|perfume|vial|flask|jug|bottle|decanter|waterskin|solvent|glue|pigments|dust|bowl|pot|bucket)\b/],
  ['bag',/\b(bag|backpack|pouch|sack|pack|haversack|quiver|bedroll|blanket|tent|case|component)\b/],
  ['chest',/\b(chest|barrel|basket|coffer|strongbox|casket|fortress|cube|box)\b/],
  ['rope',/\b(rope|chain|net|manacles|shackles|bands|string|grappling hook|block and tackle|hunting trap|caltrops|spikes|ball bearings)\b/],
  ['food',/\b(rations?|bread|feed|bean|beans|cheese|meal|wine|ale|nourishment)\b/],
  ['gem',/\b(gem|pearl|stones?|ruby|emerald|sapphire|diamond|crystal|jewel|bead|elemental gem|luckstone)\b/],
  ['ship',/\b(ship|boat|galley|keelboat|longship|rowboat|warship|airship|apparatus)\b/],
  ['vehicle',/\b(cart|carriage|chariot|wagon|sled)\b/],['mount',/\b(horse|warhorse|camel|elephant|mule|pony|mastiff|saddle|stabling|griffon)\b/],
  ['tool',/\b(tools?|kit|supplies|utensils|crowbar|shovel|ladder|ram|pole|lock|gaming set)\b/],
  ['staff',/\bfocus\b/]
]
const byGroup:[RegExp,string][]=[[/ammunition/i,'ammunition'],[/ranged weapon/i,'bow'],[/weapon/i,'sword'],[/shield/i,'shield'],[/armor/i,'armor'],[/potion/i,'potion'],[/ring/i,'ring'],
  [/\brod/i,'rod'],[/staff|focus/i,'staff'],[/wand\b/i,'wand'],[/scroll/i,'scroll'],[/tool/i,'tool'],[/mount|vehicle/i,'mount'],[/trade/i,'chest'],[/wondrous/i,'orb'],[/gear/i,'bag']]
// The rule book groups these by what they are, so their name cannot mislead.
const sure:[RegExp,string][]=[[/^potion/i,'potion'],[/^ring$/i,'ring'],[/^rod$/i,'rod'],[/^staff$/i,'staff'],[/^wand$/i,'wand'],[/^scroll$/i,'scroll'],[/^shield/i,'shield'],[/^(light|medium|heavy) armor/i,'armor'],[/^tools$/i,'tool']]

const known=new WeakMap<Item,string>()
const read=(title:string,group:string)=>{
  const fixed=sure.find(([re])=>re.test(group))?.[1]
  if(fixed&&!(fixed==='tool'&&/instrument/i.test(title)))return fixed
  const name=title.toLowerCase().replaceAll('’',"'"),weapon=/weapon/i.test(group)
  // "Robe of Stars" is a robe. What stands before "of" says what a thing is, and the rest only what it does.
  for(const text of [name.split(/ of (?!mail)/)[0],name])for(const [kind,words] of names){
    if(!words.test(text))continue
    // A "Potion of Fire" is no weapon, and a weapon named after a ring is still one.
    if(weapon&&!weapons.has(kind))continue
    return kind
  }
  return byGroup.find(([re])=>re.test(group))?.[1]??'chest'
}
const weapons=new Set(['sword','dagger','axe','mace','polearm','bow','crossbow','firearm','ammunition','staff'])
const worn=new Set(['cloak','boots','gloves','belt','hat','helm','amulet'])
/** The kind that its picture and symbol go by, such as 'sword' or 'cloak'. */
export function gearKind(x:Item):string{
  let kind=known.get(x)
  if(!kind)known.set(x,kind=read(x.title,String(x.group??'')))
  return kind
}
export const isMagic=(x:Pick<Item,'rarity'|'id'>)=>Boolean(x.rarity)||x.id.startsWith('magic-items/')
const homes=new WeakMap<Item,ShelfId>()
/** The shelf of the wall it stands on. */
export function shelfOf(x:Item):ShelfId{
  let shelf=homes.get(x)
  if(shelf)return shelf
  const kind=gearKind(x),group=String(x.group??'')
  shelf=/weapon|ammunition/i.test(group)?'weapon':/\barmor|shield/i.test(group)?'armor':/potion/i.test(group)||kind==='potion'&&isMagic(x)?'potion':/scroll/i.test(group)?'scroll':
    /^ring/i.test(group)?'ring':/^(rod|staff|wand)/i.test(group)?'arcane':/^tool/i.test(group)?'tool':/mount|vehicle/i.test(group)?'mount':
    isMagic(x)?(worn.has(kind)?'worn':'wonder'):/gear|focus/i.test(group)?'gear':'other'
  homes.set(x,shelf)
  return shelf
}
