// Tables that come with the app, so that there is something to roll on the first evening. All of it was written for
// Grimoire. A table of your own with the same name takes the place of one of these, also inside the others.
import type {Source} from './roll.ts'
import {nameTables} from '../people/names.ts'
import {wordTables} from '../people/words.ts'
import {gearTables} from '../gear/words.ts'

type Starter=[title:string,about:string,lines:string,/** Only a part of other tables. */ part?:true]
const tables:Starter[]=[
['Strong start','The first thing that happens tonight',`
A bell rings under the street. Nobody in town admits to hearing it.
The bridge is up, and [[Person]] on the far side is waving you back.
Someone has paid for your rooms, your meals and your graves.
A horse walks into the yard with an empty saddle and your names in the saddlebag.
The market falls silent. Every trader is packing at once, and none of them will say why.
[[Weather]] A child stands in the middle of the road and asks which of you is going to die.
You wake to the sound of digging. It comes from below the floor.
A herald reads out a law that was made an hour ago. It forbids exactly what you do for a living.
The innkeeper serves breakfast with shaking hands. There is one guest more than last night.
Two processions meet at the crossroads, a wedding and a funeral. They claim the same name.
Smoke stands over the next hill, straight as a mast in a strong wind.
A letter arrives for one of you, in your own handwriting. It says: [[Warning]]`],
['Complication','When a scene goes too smoothly',`
Somebody else got here first, and they are still in the room.
The person who hired you lied about one thing: [[Lie]]
The way back is closed. [[Obstacle]]
An old friend turns up on the wrong side.
The thing you came for is alive, and it does not want to leave.
A witness saw everything. It is [[Person]]
Time runs out sooner than you were told, in {2d6} minutes.
There are two of them. Only one is real.
It works, and it can be heard for a mile around.
Your enemy asks for help, and means it.
The guards are not bribed. They are terrified.
Someone has to stay behind to hold it open.`],
['Lie','What the patron left out',`
it was never theirs.
the last group they sent is still down there.
the danger is not outside, it lives in their house.
they need it to fail.
the reward has already been spent.
the one you are looking for ran away from them.
they know who did it, and it was their own child.
the deadline is their own death.`,true],
['Obstacle','What stands in the way',`
The tide has covered the causeway.
A tree lies across the pass, and it was cut, not blown down.
The ferryman wants a secret instead of a coin.
Every lock in the building has been changed.
A camp of {3d6} tired soldiers sleeps on the only path.
The rope bridge holds one person at a time.
Thorns have grown over the door since this morning.
The key broke off in the lock.`,true],
['Warning','Words on a note',`
Do not drink from the well.
The one who brings you this is not my messenger.
Count your party again.
Burn the map before you read the back.
When they offer you the crown, count the candles.
It can only hear you when you whisper.
I was wrong. Leave her where she is.
Be gone by the third bell.`,true],
['Person','Somebody the party meets',`
[[Given name]] [[Family name]], [[Calling]]. [[Look]] [[Manner]] [[Want]]`],
['Given name','A first name',`
Aldric
Brannoch
Cerys
Dorrin
Edda
Fenwick
Gisla
Hob
Isaude
Jorun
Kestrel
Leofa
Maddoc
Nerys
Osric
Perrin
Quill
Rowena
Sabine
Thessaly
Ulf
Verity
Wystan
Ysolde`,true],
['Family name','A last name',`
Ashdown
Blackwater
Copperlock
Dunmarrow
Eelcatcher
Farrow
Greywether
Hallowell
Inkpen
Kettleburn
Larkrise
Mossgrave
Nightingale
Oakenshaw
Pennywhistle
Quarrier
Redfern
Saltmarsh
Thistlewood
Underhill
Wainwright
Yarrow`,true],
['Calling','What somebody does all day',`
a gravedigger
a lockkeeper on the canal
a midwife
a retired torturer
a bell founder
a candle maker
a ferry hand
a tax collector on their first day
a hedge priest without a temple
a mapmaker who never travels
a rat catcher
a widow who runs the mill
a deserter in a borrowed coat
a goose herd
a judge out of office
a player from a troupe that went on without them`,true],
['Look','What you notice first',`
One eye is a different colour every day.
Dressed for a colder country.
Ink up to both elbows.
Three rings, all on the same finger.
Hair cut in a hurry, with a knife.
A burn in the shape of a hand on the neck.
Boots that cost more than the rest together.
Smells of smoke and oranges.
Carries a birdcage with nothing in it.
Smiles with the mouth closed. The teeth are filed.
Very tall, and stoops as if every room were low.
Wears a wedding dress under the cloak.`,true],
['Manner','How they talk',`
Finishes your sentences, wrongly.
Never says a number out loud.
Laughs before the joke.
Talks to the tallest one only.
Repeats the last word you said.
Whispers, though nobody is near.
Asks for your name again and again.
Keeps looking at the door.
Swears by a god nobody knows.
Pays compliments that sound like threats.
Answers every question with a price.
Eats the whole time.`,true],
['Want','What they are after',`
Wants a letter delivered, and will not say it is a ransom note.
Wants to buy back something they sold you, or think they did.
Wants to be somewhere else before nightfall.
Wants to know if the old king really died.
Wants someone to stand beside them at a trial.
Wants their brother found, but not told who is looking.
Wants to learn one honest trade.
Wants to be forgiven, and cannot say for what.
Wants the reward for one of you.
Wants company on the road, and is being followed.`,true],
['Tavern','A house with a sign, a host and a problem',`
[[Tavern name]]. Behind the bar: [[Person]] Tonight: [[Tavern trouble]]`],
['Tavern name','What the sign says',`
The [[Sign word]] [[Sign beast]]
The [[Sign word]] [[Sign thing]]
The [[Sign beast]] and [[Sign thing]]
The {1d8+1} [[Sign beast]]s
[[Family name]]'s Rest`],
['Sign word','Part of a tavern name',`
Drowned
Laughing
Crooked
Gilded
Sleepless
One-Eyed
Burning
Patient
Hollow
Merry
Last
Whispering`,true],
['Sign beast','Part of a tavern name',`
Heron
Badger
Griffin
Eel
Stag
Raven
Hound
Basilisk
Goat
Pike`,true],
['Sign thing','Part of a tavern name',`
Lantern
Anchor
Crown
Kettle
Gallows
Candle
Wheel
Bell
Barrel
Anvil`,true],
['Tavern trouble','What is going on in the common room',`
a card game that has lasted since the day before yesterday.
{1d4+1} strangers at separate tables, all in the same boots.
the beer has run out, and the dwarves have not been told.
a bard sings about you, and gets the ending wrong.
somebody has nailed the cellar shut from the outside.
a fight that stops when you come in, and starts again when you sit down.
a prize for whoever can stay in the back room until midnight.
the soup is free. Nobody is eating it.
a dog that growls at one of you only.
everyone is waiting for the hanging.`],
['Rumour','What people say, true or not',`
They say the miller pays in coins with the wrong king on them.
They say [[Place name]] was empty for a night, and full again in the morning.
They say wolves have been seen walking on two legs, but only by people who owe money.
They say the baron has not cast a shadow since harvest.
They say there is a door in the sea, and at low tide you can knock.
They say [[Given name]] [[Family name]] was buried twice.
They say the old mine is haunted. The smugglers say it loudest.
They say a dragon bought a house in town.
They say the new priest never blesses the water.
They say the war is over, and that nobody dares to tell the army.
They say if you leave milk out at the ford, something leaves silver.
They say the bells will ring by themselves on the night of [[Omen]]`],
['Omen','A sign that something is coming',`
three moons in one bucket.
the birds flying backwards.
a frost that spells a name.
milk turning black in the pail.
a rain of small, live fish.
every candle leaning to the north.
the dead king's statue facing the other way.
a red star that sets in the east.`],
['Weather','One line of sky',`
Fog, so thick that the lanterns look like eyes.
A dry cold that makes metal sting.
Rain from the side, and thunder far too close together.
A warm wind that smells of the sea, {2d6} days from any coast.
Clear and still. You can hear a dog bark in the next valley.
Snow in small hard grains, like salt.
Low sun, long shadows, and one shadow too many.
Drizzle that never quite stops.
A storm that waits on the horizon as if it had an appointment.
Sticky heat. Everyone is short of patience.`],
['Place name','A name for the map',`
[[Place front]][[Place end]]
[[Place front]][[Place end]]
[[Family name]]'s [[Place feature]]
The [[Place feature]] of [[Given name]]`],
['Place front','Part of a place name',`
Raven
Salt
Thorn
Elder
Grim
Frost
Amber
Mist
Iron
Hollow
Star
Wolf`,true],
['Place end','Part of a place name',`
ford
mere
wick
fell
gate
haven
stead
barrow
cross
moor`,true],
['Place feature','Part of a place name',`
Rest
Folly
Leap
Stair
Watch
Crossing
Well
Gallows
Gate
Hearth`,true],
['On the road','Something between here and there',`
A cart with a broken wheel. [[Person]]
A shrine to a god of small things. Somebody has left {1d6} fresh offerings, all of them keys.
Fresh tracks of {2d4} riders. They stop in the middle of the road.
A toll gate that was not here last week. [[Obstacle]]
A battlefield, a hundred years old. The poppies grow in ranks.
Pilgrims going the other way, very fast.
A well with a rope that goes on and on. It is being pulled from below.
A gallows with a note pinned to it: [[Warning]]
A camp fire, still warm, and supper for as many as you are.
A stone bridge. Under it lives something that only wants to talk.
A merchant who sells one thing: [[Trinket]]
Nothing at all, for hours, and then your own footprints.`],
['Dungeon room','A room, a feeling and something to find',`
[[Room]] [[Room sense]] [[Room find]]`],
['Room','What the room was for',`
A chapel with the altar turned to the wall.
A kitchen big enough for giants, with one small stool.
A round room with {1d4+2} doors, and only one has a handle on this side.
A library that was flooded once. The books have swollen shut.
A barracks. The beds are made.
A well shaft with a stair cut into the side.
A gallery of portraits. The eyes have been cut out from behind.
A workshop full of half-made hands.
A throne room for somebody very short.
A nursery.
A bath, still steaming.
A cell with the door open and the chain broken from the inside.`,true],
['Room sense','What it feels like',`
It smells of wet dog and lamp oil.
Your steps echo a moment too late.
The floor is warm.
Dust hangs in the air and does not fall.
Something drips, but nothing is wet.
The silence is like a held breath.
There is a draught from below.
Every flame burns green.`,true],
['Room find','What lies there',`
On the floor: [[Trinket]]
Somebody has scratched a line in the wall: [[Warning]]
Behind a loose stone: {3d6} silver coins and a milk tooth.
A bedroll, a tin cup, and a diary that ends today.
A mechanism, nearly finished. It lacks one gear.
Nothing. That is the odd part, because the dust has been swept.
A map of this place, with one room more than there is.
{1d4} dead rats in a neat row.`,true],
['Trinket','Something small in a pocket',`
A brass key that is always cold.
A whistle that only the person who blows it can hear.
A folded paper boat made from a death warrant.
A die with a seventh side that you can feel but not see.
A tin soldier with your face.
A candle stub that smells of rain.
A locket with a portrait of an empty chair.
A ribbon tied in a knot nobody can undo.
A glass eye that turns to face the nearest door.
Half a coin. The other half is said to be cursed.
A tiny bell without a clapper. It rang once.
A button from the coat of a famous thief.
A recipe for soup, in code.
A stone that floats.
A thimble full of sand that never runs out.
A love letter to [[Given name]] [[Family name]], never sent.
A ring that fits everyone except its owner.
A feather, too large.
A list of {1d6+3} names. One is crossed out, and one is yours.
A snuff box that hums when somebody lies nearby, or at least it hums.`],
['Hidden where','Where the treasure is',`
Inside the clock, which has been wrong for years.
Under the threshold everybody steps over.
In the coffin next to the one that looks rich.
Painted over, on the wall, in plain sight.
In the belly of the stuffed bear.
At the bottom of the well, in a lead box.
Sewn into the banner in the great hall.
Buried in the garden, where nothing grows.
The guard dog wears it as a collar.
It was melted down. It is the bell.`],
['Faction move','What the others do while the party is away',`
They buy up every third house in one street, {1d6+3} so far.
They send [[Person]] to make a friendly offer.
They take the blame for something they did not do.
They lose their leader, and tell no one.
They burn a bridge, a real one.
They forgive an old debt. That is how people know to be afraid.
They hire the party's last enemy.
They hold a feast, and one chair stays empty.
They find what the party is looking for, and do not know what it is.
They split in two. Both halves keep the name.`],
...wordTables,...nameTables,...gearTables
]
const idOf=(title:string)=>'starter/'+title.toLowerCase().replace(/[^a-z0-9]+/g,'-')
export const starters:Source[]=tables.map(([title,about,lines])=>({
  id:idOf(title),title,about,origin:'Starter',body:lines.trim()
}))
/** Tables that are only there to be a part of others stand at the end. */
export const parts=new Set(tables.filter(t=>t[3]).map(t=>idOf(t[0])))
