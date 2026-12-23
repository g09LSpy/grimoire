import {abilities,skills,classes} from '../features/characters/engine.ts'

/** Homebrew schema 1. Stored in `record.fields.brew`; the record title is the name.
 * Every value is optional in practice: unknown stays absent and validate() reports it. */
export const version=1

// ---- Option lists. Closed lists are `options`, lists a DM may go beyond are `suggest`.
export type Ability='STR'|'DEX'|'CON'|'INT'|'WIS'|'CHA'
export const abilityKeys=abilities as Ability[]
export const abilityNames:Record<Ability,string>={
  STR:'Strength',DEX:'Dexterity',CON:'Constitution',INT:'Intelligence',WIS:'Wisdom',CHA:'Charisma'
}
export const skillNames=Object.keys(skills)
export const classNames=Object.keys(classes)
export const sizes=['Tiny','Small','Medium','Large','Huge','Gargantuan']
export const creatureTypes=['Aberration','Beast','Celestial','Construct','Dragon','Elemental','Fey','Fiend',
  'Giant','Humanoid','Monstrosity','Ooze','Plant','Undead']
export const alignments=['Unaligned','Neutral',...['Lawful','Neutral','Chaotic'].flatMap(a=>['Good','Neutral','Evil']
  .map(b=>a+' '+b)).filter(x=>x!=='Neutral Neutral')]
export const damageTypes=['Acid','Bludgeoning','Cold','Fire','Force','Lightning','Necrotic','Piercing','Poison',
  'Psychic','Radiant','Slashing','Thunder']
export const conditionNames=['Blinded','Charmed','Deafened','Exhaustion','Frightened','Grappled','Incapacitated',
  'Invisible','Paralyzed','Petrified','Poisoned','Prone','Restrained','Stunned','Unconscious']
export const speedModes=['Walk','Burrow','Climb','Fly','Swim']
export const senseNames=['Blindsight','Darkvision','Tremorsense','Truesight']
/** Challenge Rating and its XP, SRD 5.2.1. */
export const xpByCR:Record<string,number>={
  '0':10,'1/8':25,'1/4':50,'1/2':100,'1':200,'2':450,'3':700,'4':1100,'5':1800,'6':2300,'7':2900,'8':3900,'9':5000,
  '10':5900,'11':7200,'12':8400,'13':10000,'14':11500,'15':13000,'16':15000,'17':18000,'18':20000,'19':22000,
  '20':25000,'21':33000,'22':41000,'23':50000,'24':62000,'25':75000,'26':90000,'27':105000,'28':120000,
  '29':135000,'30':155000
}
export const challenges=['0','1/8','1/4','1/2',...Array.from({length:30},(_,i)=>String(i+1))]
export const recharges=['6','5-6','4-6','3-6','2-6','Short Rest','Long Rest','Short or Long Rest']
export const schools=['Abjuration','Conjuration','Divination','Enchantment','Evocation','Illusion','Necromancy',
  'Transmutation']
export const castingUnits=['Action','Bonus Action','Reaction','Minute','Hour','Special']
export const rangeUnits=['Self','Touch','Feet','Miles','Sight','Unlimited','Special']
export const durationUnits=['Instantaneous','Round','Minute','Hour','Day','Until dispelled',
  'Until dispelled or triggered','Special']
export const rarities=['Common','Uncommon','Rare','Very Rare','Legendary','Artifact','Varies']
export const itemCategories=['Weapon','Armor','Ammunition','Adventuring Gear','Tool','Spellcasting Focus',
  'Mount or Vehicle','Trade Good','Wondrous Item','Potion','Ring','Rod','Staff','Wand','Scroll']
export const weaponProperties=['Ammunition','Finesse','Heavy','Light','Loading','Reach','Thrown','Two-Handed','Versatile']
export const masteries=['Cleave','Graze','Nick','Push','Sap','Slow','Topple','Vex']
export const armorTraining=['Light','Medium','Heavy','Shields']
export const progressions=['Full','Half','Third','Pact']
export const featCategories=['Origin','General','Fighting Style','Epic Boon']

// ---- Types
export type Scores=Partial<Record<Ability,number>>
export type Extra={label:string,text:string}
export type Damage={dice:string,type?:string,average?:number}
export type Attack={kind:'Melee'|'Ranged'|'Melee or Ranged',bonus:number,note?:string,reach?:number,range?:string,damage?:Damage[]}
/** `target` follows the DC. `damage` is dealt on a failure. `text` is the rest, with its _Failure:_ and _Success:_ labels. */
export type Save={ability:Ability,dc:number,target?:string,damage?:Damage[],text?:string}
/** Printed order: name (recharge, uses, note), attack, text, save. */
export type Entry={name:string,note?:string,recharge?:string,uses?:{count:number,lair?:number},attack?:Attack,text?:string,save?:Save}
export type Named={name:string,text:string,level?:number}
export type Base={schema:1,text?:string,extra?:Extra[]}

export type Monster=Base&{type:'monster',
  size?:string[],swarm?:string,creature?:string,tags?:string[],alignment?:string,
  ac?:number,acNote?:string,hp?:number,hpFormula?:string,initiative?:number,
  speeds?:{mode:string,feet:number,note?:string}[],scores?:Scores,saves?:Scores,skills?:{name:string,bonus:number}[],
  vulnerabilities?:string[],resistances?:string[],immunities?:string[],conditionImmunities?:string[],
  gear?:string[],senses?:{name:string,feet:number,note?:string}[],passive?:number,languages?:string,
  cr?:string,xp?:number,xpLair?:number,
  traits?:Entry[],actions?:Entry[],bonusActions?:Entry[],reactions?:Entry[],
  legendary?:{uses?:number,lairUses?:number,text?:string},legendaryActions?:Entry[],lairActions?:Entry[]}
export type Spell=Base&{type:'spell',level?:number,school?:string,classes?:string[],
  casting?:{unit:string,amount?:number,note?:string},ritual?:boolean,range?:{unit:string,amount?:number,note?:string},
  components?:string[],material?:string,duration?:{unit:string,amount?:number,upTo?:boolean,note?:string},
  concentration?:boolean,higher?:string,attack?:'Melee'|'Ranged',save?:Ability,damage?:Damage[]}
export type Item=Base&{type:'item',category?:string,base?:string,group?:string,rarity?:string,rarityNote?:string,
  attunement?:boolean,attunementBy?:string,requirements?:string,price?:number,weight?:number,
  weapon?:{category?:'Simple'|'Martial',kind?:'Melee'|'Ranged',damage?:Damage[],properties?:string[],
    versatile?:string,range?:string,ammunition?:string,mastery?:string},
  armor?:{category?:'Light'|'Medium'|'Heavy'|'Shield',ac?:number,dexCap?:number,strength?:number,stealth?:boolean},
  bonus?:number,charges?:number,recharge?:string}
export type Species=Base&{type:'species',creature?:string,size?:string[],sizeNote?:string,speed?:number,traits?:Named[]}
export type Casting={progression?:string,ability?:Ability,list?:string}
export type Feature={level:number,name:string,note?:string,text?:string}
export type Class=Base&{type:'class',die?:number,primary?:Ability[],primaryAny?:boolean,saves?:Ability[],
  skills?:{choose?:number,from?:string[]},weapons?:string,armor?:string[],tools?:string,equipment?:string,
  multiclass?:string,casting?:Casting,subclassLevels?:number[],features?:Feature[],
  resources?:{name:string,values:string[]}[]}
export type Subclass=Base&{type:'subclass',parent?:string,casting?:Casting,features?:Feature[]}
export type Background=Base&{type:'background',abilities?:Ability[],feat?:string,skills?:string[],tool?:string,equipment?:string}
export type Feat=Base&{type:'feat',category?:string,prerequisite?:{level?:number,abilities?:Ability[],score?:number,other?:string},
  repeatable?:boolean,increase?:{abilities?:Ability[],amount?:number,max?:number},benefits?:Named[]}
export type Condition=Base&{type:'condition',effects?:Named[]}
/** With several columns a row's text holds the cells joined by ' | '. */
export type TableRow={min?:number,max?:number,text:string,table?:string}
export type Table=Base&{type:'table',dice?:string,columns?:string[],rows?:TableRow[]}
export type Recipe=Base&{type:'recipe',output?:string,materials?:string,tools?:string,cost?:number,days?:number,progress?:number}
export type Brew=Monster|Spell|Item|Species|Class|Subclass|Background|Feat|Condition|Table|Recipe
export type BrewType=Brew['type']
export type BrewOf<T extends BrewType>=Extract<Brew,{type:T}>

// ---- Descriptors: one per type, used by forms and by validate().
/** Value held by each control:
 * text, area (Markdown), dice, ref (record id): string · number · toggle: boolean · select: one of `options`
 * tags: string[] (closed when `options` is set) · levels: number[] · scores: {STR: number, ...}
 * group: object described by `fields` · list: array of such objects, `item` names one of them. */
export type Control='text'|'area'|'dice'|'ref'|'number'|'toggle'|'select'|'tags'|'levels'|'scores'|'group'|'list'
export type Field={key:string,label:string,control:Control,options?:readonly string[],suggest?:readonly string[],
  min?:number,max?:number,step?:number,required?:boolean,section?:string,help?:string,
  /** Maximum entries for tags, levels and lists. */ limit?:number,
  /** Record kind a ref points to. */ kind?:string,
  item?:string,fields?:readonly Field[]}
export type Descriptor={type:BrewType,label:string,kind:string,group?:string,fields:readonly Field[]}

type More=Omit<Field,'key'|'label'|'control'>
const f=(control:Control)=>(key:string,label:string,more:More={}):Field=>({key,label,control,...more})
const text=f('text'),area=f('area'),dice=f('dice'),toggle=f('toggle'),tags=f('tags'),ref=f('ref')
const number=(key:string,label:string,min:number,max:number,more:More={}):Field=>({key,label,control:'number',min,max,step:1,...more})
const select=(key:string,label:string,options:readonly string[],more:More={}):Field=>({key,label,control:'select',options,...more})
const group=(key:string,label:string,fields:Field[],more:More={}):Field=>({key,label,control:'group',fields,...more})
const list=(key:string,label:string,item:string,fields:Field[],more:More={}):Field=>({key,label,control:'list',item,fields,...more})
const within=(section:string,...fields:Field[])=>fields.map(x=>({...x,section}))

const damage=(label='Damage')=>list('damage',label,'damage',[
  dice('dice','Dice',{required:true,help:'For example 2d6 + 3, or a flat number.'}),
  text('type','Damage type',{suggest:damageTypes}),
  number('average','Printed average',0,9999,{help:'Only when it differs from the calculated average.'})])
const entryFields=[
  text('name','Name',{required:true}),
  select('recharge','Recharge',recharges),
  group('uses','Uses',[number('count','Per day',1,99,{required:true}),number('lair','Per day in lair',1,99)]),
  text('note','Limit',{help:'Shown after the name, for example Wolf Form Only.'}),
  group('attack','Attack',[
    select('kind','Kind',['Melee','Ranged','Melee or Ranged'],{required:true}),
    number('bonus','To hit',-10,99,{required:true}),
    text('note','Condition on the roll'),
    number('reach','Reach (ft.)',0,999),
    text('range','Range (ft.)',{help:'For example 60 or 30/120.'}),
    damage('Damage on a hit')]),
  area('text','Text',{help:'Follows the attack and comes before the saving throw.'}),
  group('save','Saving throw',[
    select('ability','Ability',abilityKeys,{required:true}),
    number('dc','DC',1,99,{required:true}),
    text('target','Targets'),
    damage('Damage on a failure'),
    area('text','Results',{help:'Label the results with _Failure:_ and _Success:_.'})])
]
const entries=(key:string,label:string,item:string)=>list(key,label,item,entryFields)
const named=(key:string,label:string,item:string,levels=false)=>list(key,label,item,[
  text('name','Name',{required:true}),...(levels?[number('level','From character level',1,20)]:[]),area('text','Text',{required:true})])
const features=list('features','Features','feature',[
  number('level','Level',1,20,{required:true}),text('name','Name',{required:true}),
  text('note','Detail in the table',{help:'For example two uses.'}),area('text','Text')],{required:true,limit:200})
const casting=group('casting','Spellcasting',[
  select('progression','Spell slots',progressions,{required:true}),
  select('ability','Spellcasting ability',abilityKeys,{required:true}),
  text('list','Spell list',{suggest:classNames})])
const extra=list('extra','Other details','detail',[text('label','Label',{required:true}),area('text','Text',{required:true})],
  {section:'More',help:'Kept word for word because it does not fit a field above.'})
const describe=(type:BrewType,label:string,kind:string,shelf:string|undefined,fields:Field[]):Descriptor=>
  ({type,label,kind,...(shelf?{group:shelf}:{}),fields:[...fields,extra]})

export const descriptors:Record<BrewType,Descriptor>={
  monster:describe('monster','Monster','Monsters',undefined,[
    ...within('Identity',
      tags('size','Size',{options:sizes,required:true,limit:6}),
      select('swarm','Swarm of',sizes,{help:'Size of the creatures in a swarm.'}),
      text('creature','Creature type',{suggest:creatureTypes,required:true}),
      tags('tags','Tags',{help:'For example Goblinoid or Devil.'}),
      text('alignment','Alignment',{suggest:alignments})),
    ...within('Defence',
      number('ac','Armor Class',1,99,{required:true}),text('acNote','Armor note'),
      number('hp','Hit points',1,99999,{required:true}),dice('hpFormula','Hit dice',{help:'For example 9d8 + 18.'}),
      tags('vulnerabilities','Vulnerabilities',{suggest:damageTypes}),tags('resistances','Resistances',{suggest:damageTypes}),
      tags('immunities','Damage immunities',{suggest:damageTypes}),
      tags('conditionImmunities','Condition immunities',{suggest:conditionNames})),
    ...within('Abilities',
      {key:'scores',label:'Ability scores',control:'scores',min:1,max:30,required:true},
      {key:'saves',label:'Saving throw bonuses',control:'scores',min:-10,max:40,help:'Only where it differs from the ability modifier.'},
      list('skills','Skills','skill',[text('name','Skill',{suggest:skillNames,required:true}),
        number('bonus','Bonus',-10,40,{required:true})]),
      number('initiative','Initiative bonus',-10,60)),
    ...within('Movement and senses',
      list('speeds','Speeds','speed',[text('mode','Mode',{suggest:speedModes,required:true}),
        number('feet','Feet',0,9999,{required:true}),text('note','Note',{help:'For example hover.'})]),
      list('senses','Senses','sense',[text('name','Sense',{suggest:senseNames,required:true}),
        number('feet','Feet',0,99999,{required:true}),text('note','Note')]),
      number('passive','Passive Perception',0,99),text('languages','Languages'),
      tags('gear','Gear')),
    ...within('Challenge',
      select('cr','Challenge Rating',challenges,{required:true}),
      number('xp','XP',0,9999999),number('xpLair','XP in lair',0,9999999)),
    ...within('Traits and actions',
      entries('traits','Traits','trait'),entries('actions','Actions','action'),
      entries('bonusActions','Bonus actions','bonus action'),entries('reactions','Reactions','reaction'),
      group('legendary','Legendary action uses',[number('uses','Uses',1,20),number('lairUses','Uses in lair',1,20),
        area('text','Introduction')]),
      entries('legendaryActions','Legendary actions','legendary action'),entries('lairActions','Lair actions','lair action')),
    ...within('More',area('text','Description'))]),
  spell:describe('spell','Spell','Homebrew','spells',[
    ...within('Identity',
      number('level','Level (0 for a cantrip)',0,9,{required:true}),text('school','School',{suggest:schools,required:true}),
      tags('classes','Spell lists',{suggest:classNames})),
    ...within('Casting',
      group('casting','Casting time',[select('unit','Unit',castingUnits,{required:true}),number('amount','Amount',1,999),
        text('note','Trigger or note')],{required:true}),
      toggle('ritual','Ritual'),
      group('range','Range',[select('unit','Unit',rangeUnits,{required:true}),number('amount','Amount',1,99999),
        text('note','Note')],{required:true}),
      tags('components','Components',{options:['V','S','M'],limit:3}),text('material','Material component'),
      group('duration','Duration',[select('unit','Unit',durationUnits,{required:true}),number('amount','Amount',1,9999),
        toggle('upTo','Up to'),text('note','Note')],{required:true}),
      toggle('concentration','Concentration')),
    ...within('Effect',
      select('attack','Spell attack',['Melee','Ranged']),select('save','Saving throw',abilityKeys),damage(),
      area('text','Text',{required:true}),area('higher','At higher levels',{help:'Higher spell slot, or cantrip upgrade.'}))]),
  item:describe('item','Item','Gear',undefined,[
    ...within('Identity',
      select('category','Category',itemCategories,{required:true}),text('base','Applies to',{help:'For example Longsword or Any Medium.'}),
      text('group','Library group',{help:'Leave empty to follow the category.'}),
      select('rarity','Rarity',rarities),text('rarityNote','Rarity by version'),
      toggle('attunement','Requires attunement'),text('attunementBy','Attunement by',{help:'For example a Wizard.'}),
      text('requirements','Other requirements')),
    ...within('Trade',number('price','Price (cp)',0,Number.MAX_SAFE_INTEGER),number('weight','Weight (lb.)',0,1e7,{step:0.01})),
    ...within('Use',
      group('weapon','Weapon',[select('category','Training',['Simple','Martial']),select('kind','Kind',['Melee','Ranged']),damage(),
        tags('properties','Properties',{suggest:weaponProperties}),dice('versatile','Versatile damage'),
        text('range','Range (ft.)',{help:'For example 20/60.'}),text('ammunition','Ammunition'),
        text('mastery','Mastery',{suggest:masteries})]),
      group('armor','Armor',[select('category','Training',['Light','Medium','Heavy','Shield']),number('ac','Armor Class',0,50),
        number('dexCap','Maximum Dexterity bonus',0,20,{help:'Empty for no limit, 0 for none.'}),
        number('strength','Strength needed',1,30),toggle('stealth','Disadvantage on Stealth')]),
      number('bonus','Magic bonus',-10,10),number('charges','Charges',0,999),
        text('recharge','Recharge',{help:'For example 1d6 + 1 at dawn.'})),
    ...within('More',area('text','Description'))]),
  recipe:describe('recipe','Recipe','Recipes',undefined,[
    ...within('Recipe',ref('output','Makes',{required:true,kind:'Gear'}),text('materials','Materials'),text('tools','Tools')),
    ...within('Work',number('cost','Materials cost (cp)',0,Number.MAX_SAFE_INTEGER,{required:true}),
      number('days','Days',1,99999,{step:0.5,required:true}),number('progress','Days worked',0,99999,{step:0.5})),
    ...within('More',area('text','Description'))]),
  species:describe('species','Species','Homebrew','species',[
    ...within('Identity',text('creature','Creature type',{suggest:creatureTypes,required:true}),
      tags('size','Size',{options:sizes,required:true,limit:6}),text('sizeNote','Size note'),
        number('speed','Speed (ft.)',0,999,{required:true}),
      area('text','Description')),
    ...within('Traits',named('traits','Traits','trait',true))]),
  class:describe('class','Class','Homebrew','classes',[
    ...within('Core traits',
      number('die','Hit Point Die (sides)',4,20,{step:2,required:true}),
        tags('primary','Primary ability',{options:abilityKeys,required:true,limit:6}),
      toggle('primaryAny','Any one of them'),tags('saves','Saving throws',{options:abilityKeys,required:true,limit:6}),
      group('skills','Skill choices',[number('choose','Choose',0,18,{required:true}),
        tags('from','From',{suggest:skillNames,help:'Empty means any skill.'})]),
      text('weapons','Weapon proficiencies'),tags('armor','Armor training',{options:armorTraining,limit:4}),
        text('tools','Tool proficiencies'),
      text('equipment','Starting equipment'),area('multiclass','As a multiclass character')),
    ...within('Spellcasting',casting),
    ...within('Levels',{key:'subclassLevels',label:'Subclass feature levels',control:'levels',min:1,max:20,limit:20},features,
      list('resources','Resources by level','resource',[text('name','Name',{required:true}),
        tags('values','Value at each level',{required:true,limit:20,help:'Twenty values, one for each level.'})])),
    ...within('More',area('text','Description'))]),
  subclass:describe('subclass','Subclass','Homebrew','subclasses',[
    ...within('Identity',text('parent','Class',{suggest:classNames,required:true}),area('text','Description')),
    ...within('Spellcasting',casting),...within('Levels',features)]),
  background:describe('background','Background','Homebrew','backgrounds',[
    ...within('Background',tags('abilities','Ability scores',{options:abilityKeys,required:true,limit:6}),
      text('feat','Origin feat',{required:true}),
      tags('skills','Skill proficiencies',{suggest:skillNames,required:true}),text('tool','Tool proficiency'),text('equipment','Equipment'),
      area('text','Description'))]),
  feat:describe('feat','Feat','Homebrew','feats',[
    ...within('Identity',select('category','Category',featCategories,{required:true}),
      group('prerequisite','Prerequisite',[number('level','Level',1,20),
        tags('abilities','Any of these abilities',{options:abilityKeys,limit:6}),
        number('score','At least',1,30),text('other','Other')]),
      toggle('repeatable','Repeatable'),
      group('increase','Ability score increase',[
        tags('abilities','Abilities',{options:abilityKeys,limit:6,help:'Empty means any ability.'}),
        number('amount','Increase',1,10,{required:true}),number('max','Maximum score',1,30,{required:true})])),
    ...within('Effect',area('text','Text'),named('benefits','Benefits','benefit'))]),
  condition:describe('condition','Condition','Homebrew','conditions',[
    ...within('Condition',area('text','Introduction'),named('effects','Effects','effect'))]),
  table:describe('table','Table','Homebrew','tables',[
    ...within('Table',dice('dice','Dice',{help:'For example 1d100. Leave empty for a table that is only read.'}),
      tags('columns','Columns',{help:'Separate the cells of a row with | when there is more than one.'}),
      list('rows','Rows','row',[number('min','From',-9999,99999),number('max','To',-9999,99999),
        text('text','Result',{required:true}),ref('table','Then roll on',{kind:'Homebrew'})],{required:true,limit:2000}),
      area('text','Description'))])
}
export const brewTypes=Object.keys(descriptors) as BrewType[]
/** The type a vault record holds, or undefined when it is not structured homebrew (rules and glossary entries). */
export function typeOf(record:{kind:string,fields?:Record<string,unknown>}):BrewType|undefined{
  const shelf=String(record.fields?.group||'').toLowerCase()
  // Entries older than 0.7.0 name the type in a free `Type` field.
  const label=String(record.fields?.Type||'').trim().toLowerCase()
  const kind=record.kind==='Monster'?'Monsters':record.kind
  return brewTypes.find(t=>{
    const d=descriptors[t]
    return d.kind===kind&&(!d.group||(shelf?d.group===shelf:d.type===label))
  })
}
export const blank=<T extends BrewType>(type:T)=>({schema:version,type}) as BrewOf<T>
