# Wanted pictures
Slots left empty because nothing good with a licence we can check was found. `src/ui/art.ts` returns `undefined` for them, and pages show a painting of where the kind lives with its symbol, a symbol alone, or leave the space out. No creature borrows the picture of another kind, except the ones named at the end.

| Slot | Work wanted |
|---|---|
| 96 of 330 rule-book creatures | Listed below. Each type has one painting of its mood, `forKind`, shown in its place |
| Tiefling portraits | None. Nothing with horns and a human face was found under a licence we can check |
| Dwarf, orc and gnome women | None. Every dwarf and orc we have is a man, except `portrait-orc-hunter`, which could be either, and the only gnome is an old man |
| Goliath, dragonborn and gnome portraits | Few. One grey-skinned woman stands for all goliaths, one painting in two colours is both dragonborn, and one little old man is the gnome |
| Ordinary people with dark skin | Six new ones. More women, and any old people, are wanted |
| Old women | Three in all: a wise woman, a grandmother and an elf priestess |
| Items | 254 pictures cover all 44 kinds of gear. The exact items still without one are listed below and show a stand-in of their kind |
| Tailor's shop | None. No painting of cloth and shears was found that was good enough |
| Unicorn | A calm one. Dürer's shows an abduction, so it was dropped |

## Creatures still without a picture
- **Aberrations**: aboleth, chuul, cloaker, darkmantle, gibbering mouther, grick, grimlock, otyugh, roper
- **Beasts**: allosaurus, ankylosaurus, axe beak, badger, giant ape, giant badger, giant centipede, hyena, giant hyena, plesiosaurus, pteranodon, triceratops, tyrannosaurus rex
- **Celestials and fey**: blink dog, sphinx of wonder, unicorn
- **Constructs**: animated rug of smothering, clay golem, homunculus, iron golem, shield guardian
- **Dragons**: pseudodragon
- **Elementals**: azer sentinel, efreeti, fire elemental, gargoyle, invisible stalker, magmin, the four mephits, salamander, water elemental, xorn
- **Fiends**: balor, chain devil, dretch, glabrezu, gnoll warrior, hezrou, ice devil, incubus, lamia, lemure, marilith, minotaur of Baphomet, nalfeshnee, oni, rakshasa, sahuagin warrior, succubus
- **Giants**: cloud, ettin, fire, frost, stone and storm giants, troll limb
- **Humanoids**: kobold warrior, vampire familiar
- **Monstrosities**: ankheg, basilisk, behir, bulette, cockatrice, doppelganger, ettercap, hippogriff, manticore, mimic, owlbear, purple worm, remorhaz, rust monster, tarrasque
- **Oozes and plants**: awakened shrub, black pudding, gelatinous cube, gray ooze, ochre jelly, shambling mound, shrieker and violet fungus
- **Undead**: minotaur skeleton, ogre zombie, swarm of crawling claws

## Items still without an exact picture
- **Weapons**: blowgun, club, dart, flail, greatclub, hand crossbow, lance, longbow, maul, shortbow, sickle, sling, whip. No long wooden bow at all: the three bows are painted elven ones
- **Armor**: hide, leather, padded, ring mail, splint
- **Gear and tools**: backpack, bedroll, caltrops, candle, chain, crowbar, grappling hook, healer's kit, hunting trap, ladder, magnifying glass, sack, shovel, tent, thieves' tools, tinderbox, waterskin and most artisan's tools
- **Mounts, vehicles and ships**: carriage, chariot, galley, longship, sled, mule, pony
- **Wonders with a look of their own**: Apparatus of the Crab, Broom of Flying, Candle of Invocation, Cube of Force, Cubic Gate, Folding Boat, Goggles of Night, Instant Fortress, Ioun Stone, Iron Bands, Necklace of Fireballs, Pearl of Power, Portable Hole, Robe of Eyes, Sphere of Annihilation, Staff of the Python, Winged Boots, Wings of Flying
- **Thin kinds**: `food` and `crossbow` have two pictures each. `gem` has no loose cut stone, only set ones and plain pebbles

## Pictures that a better one should replace
- `item-crystal-ball` is a glass paperweight with a flower in it. `item-boots-of-elvenkind` are Chinese silk boots and `item-iron-flask` is an old glazed flask, recoloured.
- `item-wagon` and `item-carriage` show the vehicle small in a wide view. `item-net`, `item-horn-of-blasting`, `item-pipes-of-haunting` and `item-cloak-of-elvenkind` show a person using the thing.
- `item-chain-shirt` and `item-breastplate` have slightly rough edges where bright steel met a bright studio ground.
- `creature-bugbear` shows a hairy brute that its maker calls a knave, `creature-couatl` has bat wings instead of feathers, and `creature-stirge` is a giant biting insect.
- `creature-wight` also stands for the ghoul and the ghast.
- The ten dragons share two painted figures, recoloured per kind. All ages of a kind share one picture. Some fiends are still tinted old prints.

- `portrait-dwarf-smith` and `portrait-dwarf-lord` are marked as dwarf or human: they look like dwarves, but their painter does not say so.
- `portrait-dragonborn-gold` and `portrait-dragonborn-red` come from a small original and have wings.

## Where to look next
For items: the Smithsonian's mineral hall has the loose gems, but its pictures come from ids.si.edu, and the Metropolitan Museum has leather armor, whips, flails and longbows. This workspace may reach neither host. The Royal Armouries and the Rijksmuseum are worth asking too. The Art Institute of Chicago and the Cooper Hewitt and American History parts of the Smithsonian bucket have been searched.

The Metropolitan Museum has the best tronies and tavern folk in the public domain (Hals, Sweerts, Borgianni, Ceruti, Stom). Its records could be read on 23 December 2026, but its pictures come from images2.metmuseum.org, which this workspace may not reach.

To add a picture, add an entry to `docs/design/art.json`, then run `python3 scripts/art.py fetch <work folder>` and `build <work folder>`.
