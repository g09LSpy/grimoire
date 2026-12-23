// What the people in NPCs are made of. All of it was written for Grimoire. Every list is a random table as well: a table
// of your own with the same name takes its place. The texts name nobody, so that they fit whoever is rolled.
export type Written=[title:string,about:string,lines:string,/** Only shown when it is asked for. */ part?:true]

export const trades:[id:string,label:string][]=[
  ['market','A shop or market'],['inn','An inn or tavern'],['craft','A workshop'],['farm','A farm or village'],['road','On the road'],
  ['water','Docks or a ship'],['court','A court or manor'],['temple','A temple or shrine'],['guard','A garrison or gate'],
  ['scholar','A library or tower'],['underworld','The underworld'],['wild','The wilds']]
export const callingTable=(trade:string)=>'Work: '+trade

const callings:Record<string,string>={
market:`
Spice merchant
Fishmonger
Pawnbroker
Seller of second-hand boots
Candle seller
Cloth merchant
Moneychanger
Peddler of doubtful relics
Butcher
Flower seller
Auctioneer
Keeper of a map stall
Dealer in used armour`,
inn:`
Innkeeper
Barkeep
Cook
Stable hand
Travelling musician
Professional gambler
Brewer
Washer of dishes
Storyteller, paid in soup
Night porter
Bouncer
Regular who never seems to go home`,
craft:`
Blacksmith
Locksmith
Potter
Bell founder
Cobbler
Glassblower
Clockmaker
Tanner
Carpenter of coffins and cradles
Bookbinder
Wheelwright
Goldsmith
Dyer
Stonemason`,
farm:`
Shepherd
Miller
Beekeeper
Midwife
Goose herd
Gravedigger
Village elder
Farmhand
Orchard keeper
Cheesemaker
Reeve of the village
Horse breeder`,
road:`
Courier
Caravan guide
Tinker
Pilgrim
Toll keeper
Bounty hunter
Carter
Surveyor of the king's roads
Fortune teller
Exile
Player from a troupe that went on ahead
Teamster`,
water:`
Ferry pilot
Net mender
Harbour master
Ship's carpenter
Smuggler with a respectable boat
Lighthouse keeper
Pearl diver
Deckhand without a ship
Navigator
Eel catcher
Shipwright
Salvager of wrecks`,
court:`
Steward
Tax collector
Herald
Court painter
Magistrate
Lady's or lord's companion
Taster of the food
Falconer
Envoy from a small country
Youngest child of a great house
Keeper of the seals
Dancing teacher`,
temple:`
Priest
Bell ringer
Healer
Hermit
Keeper of the relics
Gravekeeper
Novice
Seller of candles at the door
Wandering preacher
Almoner
Oracle, now retired
Singer in the choir`,
guard:`
Gate guard
Sergeant of the watch
Jailer
Mercenary between contracts
Retired soldier
Quartermaster
Scout
Siege engineer
Recruit, three days in
Captain of the watch
Armourer
Lookout`,
scholar:`
Librarian
Alchemist
Apprentice mage
Astronomer
Translator of dead languages
Physician
Scribe
Tutor
Collector of insects
Historian
Mapmaker who never travels
Dealer in rare books`,
underworld:`
Fence
Forger
Pickpocket
Informer
Lockpicker
Moneylender
Burglar with a bad knee
Beggar who sees everything
Smuggler
Keeper of a hidden card table
Poisoner, or so they say
Body snatcher`,
wild:`
Hunter
Herbalist
Charcoal burner
Trapper
Ranger
Hedge witch
Prospector
Woodcutter
Guide through the marsh
Deserter
Collector of feathers and bones
Warden of an old border stone`}

export const traitTables={look:'NPC look',habit:'NPC habit',voice:'NPC voice',words:'NPC first words',motive:'NPC motive',secret:'NPC secret'} as const
const traits:Record<keyof typeof traitTables,[about:string,lines:string]>={
look:['What you notice about somebody',`
Ink on every finger, and one thumbprint on the cheek.
A burn in the shape of a key on the left palm.
Three rings, all on the same finger.
Smells of smoke and oranges.
Boots that cost more than everything else together.
A sprig of rosemary pinned over the heart, fresh every day.
The left sleeve is longer, and hides the hand.
Carries a birdcage with nothing in it.
One earring, a tiny silver bell that never rings.
Clothes mended with thread of the wrong colour, on purpose.
A tooth of gold that does not quite fit.
Flour, or something like it, in every fold.
Stands very straight, like somebody who was once told off for slouching.
Walks with a stick, and forgets to use it.
A scar across both hands, as if from a rope.
Wears a dead man's coat. The hole is still in the back.
Freckled like a trout.
Small burns up both arms, old and new.
A tattoo of a door on the inside of the wrist.
Always a little wet, whatever the weather.
A key on a chain, too large for any door in town.
Hands too soft for the work they claim to do.
A bandage around one hand, clean this morning.
Moves without a sound, and is sorry about it.
Wears a wedding ring on a string around the neck.
Two different shoes, both left.
Mud to the knees, on a dry day.
Pockets that rattle.
Looks ten years older when the smile goes.
A collar full of cat hair.
A row of small notches cut into the belt.
A purse worn openly, and plainly empty.
Fingers that count something all the time.
Dressed for a much colder country.
A fresh black eye, and no wish to talk about it.
Keeps one glove on.`],
habit:['Something somebody keeps doing',`
Finishes your sentences, and gets them wrong.
Tidies whatever stands on the table, yours too.
Never sits with the back to a door.
Laughs a moment before the joke.
Offers everybody food, and watches until they eat it.
Talks to the tallest one only.
Writes down what you say, and asks how to spell it.
Knocks on wood three times before every promise.
Feeds a mouse that lives in one pocket.
Keeps looking at the sky, and nods.
Haggles over everything, even things that are free.
Gives everybody a nickname within a minute.
Hums the same four notes when nervous.
Picks up dropped things and forgets to give them back.
Apologises to furniture.
Never says a number out loud.
Counts the people in the room, twice.
Reads letters that are lying open.
Touches the doorframe on the way in and on the way out.
Swears by a god nobody has heard of.
Tells the same story, with a different ending.
Whittles small animals and leaves them behind.
Cannot let a silence last.
Pays every compliment as if it were a debt.
Falls asleep in the middle of things.
Answers a question with a better question.
Keeps promises to the letter, and only to the letter.
Blows out candles when leaving a room, also when others stay.
Collects bad news, and enjoys handing it on.
Cries easily, and is not ashamed of it.
Bets on anything.
Corrects your grammar, kindly.
Wipes a clean knife.
Always gives half of the last piece away.
Winks at the wrong moments.
Will not cross running water without a coin in the mouth.`],
voice:['How somebody sounds, to play at the table',`
Slow and low, as if every word were heavy.
Fast, with no room for a breath between two sentences.
A whisper, though nobody is near.
Loud, as if across a harbour.
Every sentence goes up at the end, like a question?
Very exact. Leaves a pause where a comma would be.
Hoarse, and clears the throat before anything important.
Warm and round, like somebody reading to children.
Flat. Good news and bad news sound the same.
Trails off before the point, and waits for you to guess it.
Speaks through the nose, a little offended.
Lists everything: first, second, third.
Repeats your last word before answering.
Sings the ends of sentences.
Clipped. Leaves out every word that is not needed.
Old-fashioned and courtly, even about fish.
Talks out of one corner of the mouth.
Chews while talking, or seems to.
Chuckles in the middle of words.
Sighs first. Then speaks.
Deep voice, short sentences, long looks.
High and bright, and higher when lying.
Speaks of "we", and never says who that is.
Calls everybody "friend", and means it less each time.
Rolls the R, and enjoys it.
Swallows the last word of every sentence.
Mild as milk, also when making threats.
Starts over: "No. Let me say that again."
Talks with both hands. The voice only helps out.
Lands hard on one word in every sentence.`],
words:['The first thing somebody says',`
“You are late. Or I am early. Either way, sit down.”
“Whatever they told you about me, the goat was already dead.”
“Is it still raining out there? It was raining when I came. In spring.”
“If you are selling, no. If you are buying, yes. If you are running, the back door sticks.”
“You have the look of people who break things and pay for them later.”
“Oh good. Witnesses.”
“I had a dream about you. You were shorter.”
“Mind the step. The last one didn't.”
“Before you ask: yes, it is real, and no, you may not touch it.”
“Not so loud. The walls here belong to somebody.”
“You are the third lot this week. The first two had better boots.”
“Hold this. Don't look at it.”
“I will tell you everything. I just need a moment to decide what that is.”
“You there, with the honest face. Come and be useful.”
“My mother said never to trust a stranger. My mother was a stranger, mostly.”
“If anybody asks, we have known each other for years.”
“Finally. I have been sitting here looking innocent for an hour.”
“Do I owe you money? Then it is a pleasure to meet you.”
“You smell of adventure. There is a basin around the back.”
“That chair is taken. No, you cannot see by whom.”
“Tell me quickly: which day is it, and who is on the throne?”
“I only know a little. But I know it very well.”
“Ah. You are taller than the drawing on the notice.”
“Stay on that side of the line, please. The line is new.”
“Everybody wants something. I like to get that over with first.”
“You did not come through the woods, did you? Tell me you did not.”
“I was hoping for soldiers. You will have to do.”
“We are closed. We have been closed since you came into sight.”
“Good, you can lift. Take the other end.”
“Did she send you? Then forget that I said she.”
“Bless you. Or whatever it is your people say.”
“Ask me anything. I will answer about half of it.”
“You have blood on your sleeve. No, the other sleeve.”
“I used to be somebody. Now I am somebody else.”`],
motive:['What somebody wants, and would help you for',`
To buy back the family home before the new owner tears it down.
To get one honest letter past the people who read the post.
To find a brother or sister who left with the last caravan.
To be out of this town before the new moon.
To see a rival lose, in public, just once.
To pay off a debt that grows faster than it can be paid.
To earn a title, and stop using the servants' door.
To learn who has been leaving flowers on the wrong grave.
To finish the work of a dead teacher, whatever it costs.
To keep a child from being sent to the war.
To win back somebody who does not answer letters.
To be forgiven by the temple, or to be told why not.
To open a small shop where nobody asks questions.
To prove that the drowned village was no accident.
To get hold of a cure that is not for sale.
To make a name that will outlive a father's name.
To keep the peace here one more winter.
To see the sea before it is too late.
To get a stolen heirloom back without anybody hearing that it was stolen.
To protect an animal that everybody else wants to kill.
To retire, if only the last job would end.
To be left alone. Really alone.
To find out what is making the well sing.
To hold on to a small lie until the harvest is in.
To gather enough coin to buy somebody's freedom.
To find an apprentice who will not run away.
To be asked to stay for dinner, somewhere, by somebody.
To collect the reward on a head, and to know first whether it is deserved.
To bring down a great house, one ledger at a time.
To give back something that was taken in a war.
To hear one song again that only the old people knew.
To be believed about what was in the forest that night.
To stay on the winning side, once it is clear which that is.
To beat death at something small, every day.
To send the strangers away before they wake what sleeps here.
To find a good home for something dangerous.`],
secret:['What somebody hides. Something to find out',`
Sold a map of the town's defences, and has been paid only half.
Is not the person whose name is on the door. That one is under the floor.
Can read minds a little, and hates it.
Has been dead once, and remembers it.
Writes the threatening letters that everybody is so afraid of.
Knows where the old bandit chief buried the chest, and dares not go alone.
Feeds something in the cellar. It has begun to talk.
Is the last heir to a title that people still get killed for.
Gave the order that night. The other one was hanged for it.
Steals from the poor box, and gives it to somebody poorer.
Works for the enemy, and has started to like it here.
Has a second family two days down the road.
Made a bargain at a crossroads. Seven years are nearly over.
Cannot read, and signed something important.
Was never a soldier. The medals belonged to a friend.
Saw the murder, and is being paid to have seen somebody else.
Is slowly turning to stone. It began with the toes.
Keeps a dragon's egg warm, and thinks it is a very fine rock.
Let the prisoner go, and would do it again.
Has the missing page. It is about the party's patron.
Is a spy who has not had an order for eleven years.
Waters the beer, the medicine and the holy water.
Swore an oath to a creature in the lake, and it calls in small favours.
Knows that the hero of the last war ran away.
Burned down the mill. Nobody was meant to be inside.
Is loved by the wrong person in the wrong house.
Has a price on the head in the next kingdom, under another name.
Hears the dead when it rains.
Is dying, and has told only the dog.
Carries a cursed coin, and gives it away every week. It always comes back.
Rigged the lots that sent somebody else to the mines.
Has been marking the houses of the old faith, for a stranger who pays well.
Is only here to keep a certain door closed.
Once saved the villain's life, and is owed for it.
Found the missing crown, and uses it as a doorstop.
Does not age. It is getting hard to hide.
Made up the ghost to keep people away. Lately it answers.
Poisoned the well by mistake, and is selling the cure to make up for it.`]
}
export const wordTables:Written[]=[
  ...(Object.keys(traits) as (keyof typeof traits)[]).map((k):Written=>[traitTables[k],...traits[k]]),
  ...trades.map(([id,label]):Written=>[callingTable(id),'What somebody does: '+label.toLowerCase(),callings[id],true])
]
