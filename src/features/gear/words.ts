// Names of shops and things found in treasure, written for Grimoire. They are ordinary tables: a DM's own table with the
// same name takes the place of one of these, and all of them can be rolled in Prep.
import type {Written} from '../people/words.ts'

/** What kinds of shop there are, and the picture that belongs to each. */
export const shopKinds=[['general','General store'],['smithy','Smithy'],['alchemist','Alchemist'],['arcane','Arcane shop'],['temple','Temple stall'],['tailor','Tailor'],
  ['jeweller','Jeweller'],['stable','Stable'],['market','Market stall'],['fence','Back room']] as const
export type ShopKind=typeof shopKinds[number][0]
export const shopTable=(kind:ShopKind)=>'Shop name: '+shopKinds.find(([k])=>k===kind)![1].toLowerCase()

/** Where a treasure lies decides what the precious things in it look like. */
export const places=[['','Anywhere'],['tomb','A tomb'],['bandits','A robbers’ den'],['tower','A mage’s tower'],['lair','A monster’s lair'],['shrine','A shrine'],['wreck','A sunken ship'],['court','A noble house']] as const
export type Place=typeof places[number][0]
export const findsTable=(place:Place)=>'Precious finds'+(place?': '+places.find(([k])=>k===place)![1].toLowerCase().replace(/^an? /,''):'')

const names:Record<ShopKind,string>={
general:`
The Full Barrel
Needle, Nail & Nettle
The Last Lamp Before the Road
Hobb's Everything
The Tin Goose
The Useful Drawer
Two Doors Down
Rope and Ribbon
The Honest Scale
Odds & Evenings`,
smithy:`
The Patient Anvil
Ember and Edge
The Crooked Horseshoe
Three Hammers
The Quenched Star
Blackthumb & Daughter
The Singing Tongs
Coldwater Forge
The Tempered Oath
Iron Before Breakfast`,
alchemist:`
The Green Glass
Slow Boil
The Corked Moon
Thistle & Retort
The Seventh Drop
Mother Quill's Cures
The Bubbling Heron
Salt, Sulphur & Sons
The Careful Pour
Bitter Good`,
arcane:`
The Unlit Candle
Ink That Stays
The Second Moon
Whisper & Wick
The Borrowed Hour
The House of Small Thunders
The Folded Map
Nine Quiet Bells
The Owl's Receipt
Mostly Harmless Charms`,
temple:`
The Pilgrim's Table
Wax and Witness
The Open Palm
Bread, Oil and Blessings
The Bell Step
Saintly Sundries
The Warm Altar
Mercy's Cupboard`,
tailor:`
The Velvet Thistle
Seam & Secret
The Winter Sleeve
Threadgold's
The Turned Collar
The Seventh Button
Cloaks for All Weathers
The Mended Swan`,
jeweller:`
The Magpie's Conscience
Loupe & Lantern
The Cold Star
Setting and Stone
The Widow's Garnet
The Gilded Thumb
Small Bright Things
The Ring Finger`,
stable:`
The Long Halter
Oats & Honesty
The Dappled Mare
Hoof and Lantern
The Rested Mule
The Sound Wheel
Straw Before Silver
The Kindly Bit`,
market:`
The Striped Awning
Under the Clock
Whatever Fell Off the Boat
The Wobbly Table
Grandmother Pell's Cart
The Rainy Day Stall
First Come, Best Eel
The Blue Handcart`,
fence:`
The Room Behind the Room
No Questions, Few Answers
The Second Cellar
Uncle's
The Quiet Drawer
The Broken Lantern
Found Things
The Cat Door`}

const materials=`
wooden
bone
copper
pewter
bronze
silver
ivory
jade
gilded
golden
pearl-set golden
ruby-set golden`

const finds:Record<Place,string>={
'':`
[[Treasure material]] goblet with a dented rim
[[Treasure material]] comb in the shape of a fish
[[Treasure material]] box that plays three notes
[[Treasure material]] hand mirror, wrapped in cloth
[[Treasure material]] letter opener with a fox on it
[[Treasure material]] chess queen without her army
[[Treasure material]] pair of dice, slightly unfair
[[Treasure material]] pipe carved like a sleeping dog
[[Treasure material]] salt cellar shaped like a boat
[[Treasure material]] hairpin with a moth
[[Treasure material]] bell with no clapper
[[Treasure material]] portrait frame, the face cut out
[[Treasure material]] thimble engraved with a tiny town
[[Treasure material]] spoon with the arms of a lost house`,
tomb:`
[[Treasure material]] funeral mask with closed eyes
[[Treasure material]] scarab the size of a fist
[[Treasure material]] jar with a jackal lid, still sealed
[[Treasure material]] belt plaque showing a chariot
[[Treasure material]] model of a boat with twelve rowers
[[Treasure material]] collar of overlapping leaves
[[Treasure material]] cup for a drink nobody took
[[Treasure material]] burial crown, bent to fit
[[Treasure material]] hand that points at the reader
[[Treasure material]] tablet that lists the servants by name`,
bandits:`
[[Treasure material]] locket with a stranger's hair
[[Treasure material]] tax seal, stolen from a collector
[[Treasure material]] christening cup with the name filed off
[[Treasure material]] snuff box that smells of gunpowder
[[Treasure material]] candlestick, one of a pair
[[Treasure material]] flask with a dent from an arrow
[[Treasure material]] wedding ring, tied to four others
[[Treasure material]] toll token of a bridge that burned
[[Treasure material]] watch case with sand in it
[[Treasure material]] buckle in the shape of a crow`,
tower:`
[[Treasure material]] astrolabe set to a wrong sky
[[Treasure material]] inkwell that never quite dries
[[Treasure material]] model of the seven moons
[[Treasure material]] mortar stained blue inside
[[Treasure material]] owl with one loose eye
[[Treasure material]] ruler marked in hours
[[Treasure material]] frame around a blank page
[[Treasure material]] tuning fork that hums near water
[[Treasure material]] hourglass that runs upward for a breath
[[Treasure material]] compass that points at whoever lies`,
lair:`
[[Treasure material]] breastplate, bitten through
[[Treasure material]] crown, half melted
[[Treasure material]] saddle fitting with tooth marks
[[Treasure material]] war horn, cracked by heat
[[Treasure material]] statue of a rider without a horse
[[Treasure material]] plate, licked very clean
[[Treasure material]] chain that once held something large
[[Treasure material]] shield boss with a scorched lion
[[Treasure material]] drinking horn as long as an arm
[[Treasure material]] anklet, still too warm`,
shrine:`
[[Treasure material]] offering bowl, worn smooth by hands
[[Treasure material]] censer in the shape of a tower
[[Treasure material]] icon of a saint with three shadows
[[Treasure material]] prayer beads, one bead missing
[[Treasure material]] lamp that was never meant to go out
[[Treasure material]] reliquary with a single tooth
[[Treasure material]] sun disk with a human smile
[[Treasure material]] bell that was buried for its own good
[[Treasure material]] votive hand, one of hundreds
[[Treasure material]] book cover without its book`,
wreck:`
[[Treasure material]] sextant grown over with coral
[[Treasure material]] mermaid from a captain's cabin
[[Treasure material]] medal for a battle at sea
[[Treasure material]] ship in a bottle, slightly flooded
[[Treasure material]] whistle that calls the watch
[[Treasure material]] spyglass with a drowned lens
[[Treasure material]] trade bar stamped with an anchor
[[Treasure material]] music box full of sand
[[Treasure material]] figure of the harbour goddess
[[Treasure material]] dinner bell, green with salt`,
court:`
[[Treasure material]] fan painted with a scandal
[[Treasure material]] signet of a second son
[[Treasure material]] perfume flask, half empty
[[Treasure material]] table piece of a hunting party
[[Treasure material]] opera glass with a crest
[[Treasure material]] dance card holder, full of names
[[Treasure material]] hand warmer shaped like a hedgehog
[[Treasure material]] miniature of a rival, in good spirits
[[Treasure material]] card case with a false bottom
[[Treasure material]] napkin ring from a set of forty`}

export const gearTables:Written[]=[
['Shop oddity','What the party notices about a shop',`
Everything is for sale except the chair by the window.
The prices are written in a hand that is not the keeper's.
A cat sits on the thing they came for.
Every clock in the shop agrees, and all are wrong.
The bell over the door rings a moment before it opens.
One shelf is kept empty, and dusted.
The keeper weighs coins twice, and smiles once.
There is a second door, and somebody is breathing behind it.
A child keeps the books, and is good at it.
Someone has paid, a month ahead, for goods nobody has seen.
The floor slopes. Round things are cheap here.
The sign outside was painted over a different name.
It smells of oranges, in a town without any.
A list by the till says who may not buy on credit. One name is familiar.
The keeper asks for a story as part of the price.
The best things hang too high, and there is no ladder.
There is a scorch mark in the shape of a hand.
Two customers pretend not to know each other.
Everything is wrapped in pages of the same book.
The shop was not here last week, the neighbours say.`],
['Treasure material','What a precious thing is made of',materials,true],
['Gemstone','A stone for a treasure or a ring',`
cloudy quartz
banded agate
smoky quartz with a crack like lightning
polished jasper
moonstone
river pearl
honey amber with a gnat in it
garnet, dark as wine
aquamarine
violet amethyst
peridot
golden topaz
black pearl
fire opal
star sapphire
emerald with a garden in it
blood red ruby
blue diamond`],
...places.map(([id,label]):Written=>[findsTable(id),id?'Precious things from '+label.toLowerCase():'Precious things that could lie anywhere',finds[id]]),
...shopKinds.map(([id,label]):Written=>[shopTable(id),'What is written over the door of '+(/^[AEIOU]/.test(label)?'an ':'a ')+label.toLowerCase(),names[id]])
]
