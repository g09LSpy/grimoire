// Names for the people of each species, written for Grimoire. "she" and "he" lean one way, the last list is the family,
// clan or house. Each list is a random table too, so a table of your own called "Elf name, she" takes its place.
import type {Written} from './words.ts'

const names:Record<string,[she:string,he:string,family:string]>={
Human:[
'Alda Brisa Corvina Della Emeline Fenna Greta Hanne Ilsabet Joanna Katrin Lisbet Marsali Nell Odile Petra Roslin Sunniva Tamsin Ursel Wilma Yanna Zofie Amara Imani Safiya Leocadia Mirela',
'Anselm Bertil Cador Dirk Emeric Florian Garrick Hamo Ivo Jasper Koenrad Lambert Matthis Niall Otto Piers Quentin Ruben Steffen Tobias Ulric Wendel Yorick Bakari Idris Samir Lucan Radek',
'Ashby Bramwell Cutler Dray Everard Fairweather Gadd Harrow Ironmonger Joyner Kerrow Lockyer Merrin Netter Overhill Pike Quayle Reddaway Salter Tolliver Upwell Vane Weaver Yates Amberley Stroud'],
Elf:[
'Aevisse Calenor Diravel Elowisse Fennareth Ilvane Loriande Miraveth Nuaille Oressa Quelisse Sairenn Taviel Umbrielle Velisande Wynareth Yselle Zephine',
'Alveron Brisael Corvaine Daerion Estelric Fioravel Genevril Isendor Jorael Lysander Merrival Noctaire Perival Rhosyn Silvaine Tarenvel Umarel Veriandor',
'Ashenbough Brightwater Dewfall Evenwood Fallowmere Glasswater Hartsong Larkenwild Mistwalker Nightbloom Quietstep Reedsinger Starless Thornwhisper Willowshade Wintermoss'],
Dwarf:[
'Asgerd Bothild Dotta Embla Frideborg Grimhild Hallgerd Ingunn Jorid Kolfinna Magnhild Norna Ragna Sunnhild Tordis Unn Valka Yrsa',
'Asmund Brusi Drumli Egil Finnbogi Grettir Hord Ingvald Kettil Lodin Modolf Narfi Ottar Runolf Skapti Torvald Ubbi Vigfus',
'Anvilsong Boulderback Coalbeard Deeplantern Emberforge Flintlock Greyhammer Halfhelm Ironkettle Lampwright Mossbeard Oreseeker Slatehand Stonebrow Tunnelward Whetstone'],
Halfling:[
'Annis Betony Clover Dilly Emmet Fennel Gilly Hettie Ivy Jessamy Linnet Marigold Nan Peg Primrose Susan Tibby Winnie',
'Barnaby Colm Diggory Ebbo Fitch Gaffer Hodge Jem Kip Lob Mossy Ned Oddo Perkin Robin Sprig Tam Wat',
'Applecart Barleymow Butterchurn Cobbleby Dumplin Fernhollow Gooseberry Hazelnook Honeycrust Kettleby Larder Mushroomer Puddlewick Sweetapple Teacake Warmhearth'],
Gnome:[
'Bellkin Cogsie Dimity Ettabeth Fizzet Glimmy Inkle Jinny Kettlewick Lumina Nibsy Oddlin Pinwheel Quillie Sprocket Tinsel Whimsy Zibby',
'Bixby Cobbin Dabbert Erkle Fidget Gimlet Hobkin Jaspin Knobbert Lunk Mizzen Nockle Ozbert Pottle Ratchet Snibbin Tumbler Widget',
'Bumblewright Brasspenny Copperwhisk Doublebolt Everwind Fiddlewright Gearloose Halfcandle Lenswright Mainspring Nutwhistle Pepperpot Sparkgem Tickwell Turnscrew Cogmender'],
Orc:[
'Agru Borga Dakka Ezgra Garna Hroka Izhe Karga Lurza Mokra Nazga Orgha Rukha Shurga Tazra Urka',
'Azgor Bruk Durgan Gorrash Hakko Jurg Kromm Lugar Morrak Nargol Orgul Raggo Skarn Tolg Uggar Zhurk',
'Ashmane Bonewhistle Farwalker Grimhearth Hillbreaker Longmarch Mudhorn Ninescars Oxblood Rainspear Redhorn Salteater Stormdrum Thundertread'],
Goliath:[
'Ahuna Belaki Dovanna Enuki Hanaru Iluma Kolane Makoa Nuvara Oruma Paloni Ravuka Solane Tavahi Ulani Yamura',
'Ahotan Boruk Danuvi Ekahau Haruk Iovan Kaluto Makarun Novak Orumak Palukan Rovako Sunavi Tolun Uvako Yorun',
'Avalanche-Born Cloudwalker Dawnwatch Eaglefriend Firstsnow Greatstride Hailcatcher Icebreaker Lastfire Peakspeaker Ridgerunner Stonesleeper Tenfall Windshoulder'],
Tiefling:[
'Asterra Belladine Carmine Delphira Evadne Isaura Jezmine Lunara Nyxanne Ophira Velvet Zerenia Mercy Solace Patience Regret',
'Ambrose Cassivar Dorian Erebin Hadrien Ismael Lazarin Maldor Nicanor Orsino Valerian Xanthos Reason Vesper Candle Silence',
'Ashenmoor Blackthorne Cindervale Duskmantle Emberlane Fallowgrave Hollowhorn Nettleworth Ravensgate Sablewood Smoulder Vex Wickham Wormwood'],
Dragonborn:[
'Azhara Brixa Cethra Drazenna Ezhira Ghaleth Ixara Jazhin Kezzira Mazhra Orixa Qeshra Sazhira Tyraxa Vashti Xirella Yzhena Zarketh',
'Azhrakar Bazhul Corvrath Drexan Ezhgar Gorvax Hazhrek Ixen Jorzhul Kazrith Orvrax Razhak Sorvrin Tazhren Urvrax Vorzhak Xarven Zethrak',
'Brasswing Cinderscale Coldember Drakemantle Emberclaw Goldcrest Highroost Ironscale Longtail Oathkeeper Quicksilver Stormscale Suncoil Wyrmwatch'],
Goblin:[
'Bix Dabba Fip Gritta Jinx Kessa Mog Nettle Pikka Skitter Snick Wuzz',
'Bligg Crub Drooz Fitch Gnub Hork Krik Mudge Nib Rasp Sprat Yark',
'Bentnail Candlethief Earbiter Fishhook Gutterspring Mudfoot Potlicker Ratfriend Rustbucket Threefingers']
}
export const species=Object.keys(names)
export const nameTable=(kind:string,who:'she'|'he')=>`${kind} name, ${who}`
export const familyTable=(kind:string)=>`${kind} family name`
export const nameTables:Written[]=species.flatMap((s):Written[]=>{
  const [she,he,family]=names[s].map(x=>x.replaceAll(' ','\n'))
  return [[nameTable(s,'she'),'First names, for the people in NPCs',she,true],[nameTable(s,'he'),'First names, for the people in NPCs',he,true],
    [familyTable(s),'Last names, for the people in NPCs',family,true]]
})
