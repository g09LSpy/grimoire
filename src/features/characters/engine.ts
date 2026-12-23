// SRD 5.2.1, CC BY 4.0 (see LICENSES.md). No DOM or vault side effects.
export const abilities=['STR','DEX','CON','INT','WIS','CHA']
export const skills:Record<string,string>={
  Acrobatics:'DEX','Animal Handling':'WIS',Arcana:'INT',Athletics:'STR',
  Deception:'CHA',History:'INT',Insight:'WIS',Intimidation:'CHA',
  Investigation:'INT',Medicine:'WIS',Nature:'INT',Perception:'WIS',
  Performance:'CHA',Persuasion:'CHA',Religion:'INT','Sleight of Hand':'DEX',
  Stealth:'DEX',Survival:'WIS'
}
export const classes:Record<string,{die:number,saves:string[],primary:string}>={
  Barbarian:{die:12,saves:['STR','CON'],primary:'STR'},
  Bard:{die:8,saves:['DEX','CHA'],primary:'CHA'},
  Cleric:{die:8,saves:['WIS','CHA'],primary:'WIS'},
  Druid:{die:8,saves:['INT','WIS'],primary:'WIS'},
  Fighter:{die:10,saves:['STR','CON'],primary:'STR'},
  Monk:{die:8,saves:['STR','DEX'],primary:'DEX'},
  Paladin:{die:10,saves:['WIS','CHA'],primary:'STR'},
  Ranger:{die:10,saves:['STR','DEX'],primary:'DEX'},
  Rogue:{die:8,saves:['DEX','INT'],primary:'DEX'},
  Sorcerer:{die:6,saves:['CON','CHA'],primary:'CHA'},
  Warlock:{die:8,saves:['WIS','CHA'],primary:'CHA'},
  Wizard:{die:6,saves:['INT','WIS'],primary:'INT'}
}

export type Casting={progression?:string,ability?:string}
export type ClassFacts={die:number,saves:string[],primary:string,casting?:Casting,/** The level that brings the subclass. */ subclassAt?:number}
/** What the campaign's homebrew adds to the tables in this file. Every lookup is by title, as a character stores it. */
export type Homebrew={
  classOf:(name:string)=>ClassFacts|undefined
  subclassOf:(name:string)=>{parent:string,casting?:Casting}|undefined
  /** `ac` includes the magic bonus. No `cap` means the full Dexterity modifier counts. */
  armorOf:(name:string)=>{ac:number,cap?:number}|undefined
  /** What a homebrew shield adds now. Without it the bonus noted on the character counts. */
  shieldOf?:(name:string)=>number|undefined
  weaponBonus:(name:string)=>number
  weaponRanged?:(name:string)=>boolean
  speedOf?:(species:string)=>number|undefined
  /** Uses a class has at this level, by the names of its columns. */
  countersOf?:(name:string,level:number)=>[name:string,max:number,reset:'short'|'long'][]
}
const none:Homebrew={classOf:()=>undefined,subclassOf:()=>undefined,armorOf:()=>undefined,weaponBonus:()=>0}
let homebrew=none
/** Counters of a homebrew class. A column of plain numbers is something to spend. */
export const homebrewCounters=(name:string,level:number)=>homebrew.countersOf?.(name,level)??[]
/** Official names always win, so homebrew can never change an SRD class or armor. */
export const useHomebrew=(source:Homebrew=none)=>{homebrew=source}

const prices=[0,1,2,3,4,5,7,9]
export function cost(scores:number[]):number{
  if(scores.length!==6)return Infinity
  let sum=0
  for(const score of scores){
    if(!Number.isInteger(score)||score<8||score>15)return Infinity
    sum+=prices[score-8]
  }
  return sum
}

// Reject impossible ranges up front. Bound random work and history for narrow ranges.
export function roll(formula:string,min=0,max=Infinity,rng=Math.random):{scores:number[],history:string[]}{
  const match=/^(\d{1,2})d(\d{1,3})(?:dl(\d{1,2}))?([+-]\d{1,2})?$/i.exec(formula.replace(/\s/g,''))
  if(!match)throw Error('Use dice such as 4d6dl1, 3d6 or 2d6+6.')
  const n=+match[1],sides=+match[2],drop=Number(match[3]||0),add=Number(match[4]||0)
  if(n<1||n>20||sides<2||sides>100||drop>=n)throw Error('Use 1–20 dice with 2–100 sides and keep at least one die.')
  if(!(Math.ceil(min)<=Math.floor(max))||min>6*((n-drop)*sides+add)||max<6*(n-drop+add))
    throw Error('This dice formula cannot reach that total range.')
  for(let attempt=1;attempt<=1000;attempt++){
    const scores:number[]=[],history:string[]=[]
    for(let i=0;i<6;i++){
      const dice=Array.from({length:n},()=>1+Math.floor(rng()*sides)).sort((a,b)=>a-b)
      const score=dice.slice(drop).reduce((a,b)=>a+b,add)
      scores.push(score)
      history.push((drop?'Dropped '+dice.slice(0,drop).join(', ')+' · ':'')+dice.slice(drop).join(' + ')+
        (add>0?' + '+add:add<0?' − '+Math.abs(add):'')+' = '+score)
    }
    const total=scores.reduce((a,b)=>a+b,0)
    if(total>=min&&total<=max){
      history.unshift(formula+' · total '+total+' · attempt '+attempt)
      return {scores,history}
    }
  }
  throw Error('No matching roll in 1,000 attempts. Widen the total range.')
}

// Each digit is one spell level, starting with 1st. Unlisted levels have zero slots.
const spellSlots=['','2','3','42','43','432','433','4331','4332','43331','43332',
  '433321','433321','4333211','4333211','43332111','43332111','433321111',
  '433331111','433332111','433332211']
const armorTable=new Map<string,[number,number]>([
  ['padded',[11,Infinity]],['leather',[11,Infinity]],['studded leather',[12,Infinity]],
  ['hide',[12,2]],['chain shirt',[13,2]],['scale mail',[14,2]],['breastplate',[14,2]],
  ['half plate',[15,2]],['ring mail',[14,0]],['chain mail',[16,0]],['splint',[17,0]],['plate',[18,0]]
])
/** Facts of an SRD or homebrew class, or undefined for a name nobody described. */
export const classFacts=(name:string):ClassFacts|undefined=>
  Object.hasOwn(classes,name)?classes[name]:homebrew.classOf(name)
const classData=(name:string):ClassFacts=>classFacts(name)??{die:8,saves:[],primary:'STR'}
export const officialArmor=(name:string)=>armorTable.get(name.trim().toLowerCase().replace(/ armor$/,''))
function armorFacts(name:string):[number,number]|undefined{
  const official=officialArmor(name)
  if(official||!name||name==='Unarmored')return official
  const own=homebrew.armorOf(name)
  return own&&[own.ac,own.cap??Infinity]
}

const fullCasters=['Bard','Cleric','Druid','Sorcerer','Wizard'],halfCasters=['Paladin','Ranger']
export const officialSubclasses:Record<string,string>={
  'Path of the Berserker':'Barbarian','College of Lore':'Bard','Life Domain':'Cleric','Circle of the Land':'Druid',Champion:'Fighter',
  'Warrior of the Open Hand':'Monk','Oath of Devotion':'Paladin',Hunter:'Ranger',Thief:'Rogue','Draconic Sorcery':'Sorcerer',
  'Fiend Patron':'Warlock',Evoker:'Wizard'
}
export function countLevels(levels:string[]){
  const counts:Record<string,number>=Object.create(null)
  for(const name of levels)counts[name]=(counts[name]||0)+1
  return counts
}
/** The class a subclass belongs to: by the rules, by the campaign's homebrew, or by a rule written on the character. */
function parentOf(c:any,subclass:string):string|undefined{
  return (Object.hasOwn(officialSubclasses,subclass)?officialSubclasses[subclass]:undefined)??homebrew.subclassOf(subclass)?.parent??
    (Array.isArray(c.brew)?c.brew.find((r:any)=>r?.group==='subclasses'&&r.title===subclass)?.parent:undefined)
}
/** The subclass a character has in one class. Sheets from before 0.13.0 name one subclass for all classes together. */
export function subclassIn(c:any,name:string):string{
  const own=c.paths&&Object.hasOwn(c.paths,name)?String(c.paths[name]):''
  if(own)return own
  const only=String(c.subclass||'')
  if(!only||Object.values(c.paths??{}).includes(only))return ''
  const parent=parentOf(c,only)
  if(parent)return parent===name?only:''
  // Nobody described this subclass, so it stands with the first class that can have one.
  const counts=countLevels(c.levels??[])
  return (Object.keys(counts).find(k=>counts[k]>=3)??c.levels?.[0])===name?only:''
}
/** What was picked for a choice of a class or species, see growth.ts. */
export const picked=(c:any,id:string):string[]=>
  c.growth&&Object.hasOwn(c.growth,id)&&Array.isArray(c.growth[id]?.picks)?c.growth[id].picks:[]

type Progression='Full'|'Half'|'Third'|'Pact'
export type Caster={name:string,level:number,progression:Progression,ability:string,dc:number,attack:number,/** Highest spell level it can prepare. */ top:number}
/** How a class casts. A homebrew subclass casts only when its class does not. */
function castingOf(c:any,name:string,n:number):{progression:Progression,ability:string}|undefined{
  const known=(p:string|undefined,ability:string|undefined)=>p&&['Full','Half','Third','Pact'].includes(p)?
    {progression:p as Progression,ability:ability&&abilities.includes(ability)?ability:'INT'}:undefined
  if(Object.hasOwn(classes,name)){
    const ability=['Cleric','Druid','Ranger'].includes(name)?'WIS':name==='Wizard'?'INT':'CHA'
    const own=fullCasters.includes(name)?'Full':halfCasters.includes(name)?'Half':name==='Warlock'?'Pact':undefined
    if(own)return known(own,ability)
  }else{
    const casting=homebrew.classOf(name)?.casting
    if(casting?.progression)return known(casting.progression,casting.ability)
  }
  const own=n>=(classFacts(name)?.subclassAt??3)?homebrew.subclassOf(subclassIn(c,name)):undefined
  return own?.parent===name?known(own.casting?.progression,own.casting?.ability):undefined
}
/** Slots a class has on its own, one digit per spell level. */
const slotsAlone=(p:Progression,n:number)=>spellSlots[p==='Full'?n:p==='Half'?Math.ceil(n/2):n>=3?Math.ceil(n/3):0]
/** Levels that count for spell slots. */
function casterLevels(list:{progression:Progression,level:number}[]){
  let full=0,half=0,third=0,pact=0
  for(const {progression,level:n} of list){
    if(progression==='Full')full+=n
    if(progression==='Half')half+=n
    if(progression==='Third')third+=n
    if(progression==='Pact')pact+=n
  }
  // On its own a one-third caster rounds up. Combined with other casters it rounds down.
  const thirds=full||half?Math.floor(third/3):third>=3?Math.ceil(third/3):0
  return {level:full+Math.ceil(half/2)+thirds,pact}
}
function shieldAc(c:any){
  const title=String(c.shieldItem||'')
  return title?homebrew.shieldOf?.(title)??number(c.shieldBonus,2):2
}
const number=(value:unknown,fallback=0):number=>typeof value==='number'&&Number.isFinite(value)?value:fallback
export function derive(c:any){
  const levels:string[]=Array.isArray(c.levels)&&c.levels.length?c.levels.slice(0,20):['']
  const level=levels.length,first=classData(levels[0])
  const counts=countLevels(levels)
  const has=(field:string,item:string)=>Array.isArray(c[field])&&c[field].includes(item)
  const value=(key:string,base:number)=>number(c.overrides?.[key],base)
  const pb=value('pb',2+Math.floor((level-1)/4))
  const mods:Record<string,number>={},saves:Record<string,number>={},checks:Record<string,number>={}
  for(const [index,name] of abilities.entries()){
    const score=number(c.scores?.[index],10)+number(c.bonus?.[index])
    mods[name]=Math.floor((score-10)/2)
  }
  const aura=counts.Paladin>=6&&!(/\bincapacitated\b/i.test(String(c.conditions)))?Math.max(1,mods.CHA):0
  for(const name of abilities){
    const trained=first.saves.includes(name)||counts.Monk>=14||(counts.Rogue>=15&&['WIS','CHA'].includes(name))
    saves[name]=value('save:'+name,mods[name]+(trained?pb:0)+aura)
  }
  for(const [skill,ability] of Object.entries(skills)){
    const bonus=has('expertise',skill)?pb*2:has('proficient',skill)?pb:counts.Bard>=2?Math.floor(pb/2):0
    checks[skill]=value('skill:'+skill,mods[ability]+bonus+studied(c,skill,mods.WIS))
  }
  const draconic=counts.Sorcerer>=3&&subclassIn(c,'Sorcerer')==='Draconic Sorcery'
  let maximum=levels.reduce((sum,name,i)=>{
    const die=classData(name).die,rolled=number(c.rolls?.[i])
    const gain=i===0?die:Number.isInteger(rolled)&&rolled>=1&&rolled<=die?rolled:die/2+1
    return sum+Math.max(1,gain+mods.CON)
  },0)
  if(draconic)maximum+=counts.Sorcerer
  if(c.species==='Dwarf')maximum+=level
  if(has('feats','Tough'))maximum+=2*level
  const armor=armorFacts(String(c.armor||''))
  // Alternative AC formulas never stack. A shield disables Monk defense.
  const unarmored=10+mods.DEX+Math.max(0,counts.Barbarian?mods.CON:0,
    counts.Monk&&!c.shield?mods.WIS:0,draconic?mods.CHA:0)
  const base=armor?armor[0]+(armor[1]?Math.min(armor[1],mods.DEX):0)+(has('feats','Defense')?1:0):unarmored
  const casting=Object.entries(counts).flatMap(([name,n])=>{
    const how=castingOf(c,name,n)
    return how?[{...how,name,level:n}]:[]
  })
  const {level:caster,pact:w}=casterLevels(casting)
  const slots=Array.from({length:9},(_,i)=>value('slot:'+(i+1),Number(spellSlots[caster][i]||0)))
  const pact=w?(w>=17?4:w>=11?3:w>=2?2:1)+' × level '+Math.min(5,Math.ceil(w/2)):''
  // The DC written by hand is the one of the ability on the sheet. A second class with another ability keeps its own.
  const casters:Caster[]=casting.map(x=>({...x,dc:casting.length===1||x.ability===c.casting?value('dc',8+pb+mods[x.ability]):8+pb+mods[x.ability],attack:pb+mods[x.ability],
    top:x.progression==='Pact'?Math.min(5,Math.ceil(x.level/2)):slotsAlone(x.progression,x.level).length}))
  const weapon=homebrew.weaponBonus(String(c.weapon||''))
  const archery=has('feats','Archery')&&rangedWeapon(String(c.weapon||''))?2:0
  const modifier=(key:string)=>number(mods[key],mods[first.primary])
  const passive=(skill:string)=>10+checks[skill]
  return {level,pb,mods,hp:value('hp',maximum),ac:value('ac',base+(c.shield?value('shield',shieldAc(c)):0)),saves,skills:checks,
    passive:value('passive',passive('Perception')),insight:value('insight',passive('Insight')),investigation:value('investigation',passive('Investigation')),
    speed:value('speed',speedOf(c,counts,String(c.armor||''),number(c.scores?.[0],10)+number(c.bonus?.[0]))),casters,
    attack:value('attack',pb+modifier(c.weaponAbility)+weapon+archery),
    dc:value('dc',8+pb+modifier(c.casting)),slots,pact,initiative:value('initiative',mods.DEX+(has('feats','Alert')?pb:0))}
}

/** Clerics and Druids who chose study over battle add Wisdom to two kinds of lore. */
function studied(c:any,skill:string,wisdom:number){
  const add=Math.max(1,wisdom)
  return (['Arcana','Religion'].includes(skill)&&picked(c,'Cleric/1/Divine Order').includes('Thaumaturge')?add:0)+
    (['Arcana','Nature'].includes(skill)&&picked(c,'Druid/1/Primal Order').includes('Magician')?add:0)
}
const rangedWeapons=['Dart','Light Crossbow','Shortbow','Sling','Blowgun','Hand Crossbow','Heavy Crossbow','Longbow','Musket','Pistol']
const rangedWeapon=(name:string)=>rangedWeapons.includes(name)||!!homebrew.weaponRanged?.(name)
const heavyArmor:Record<string,number>={'ring mail':0,'chain mail':13,splint:15,plate:15}
/** Walking speed in feet. Exhaustion and magic are for the table. */
function speedOf(c:any,counts:Record<string,number>,armor:string,strength:number){
  const worn=armor.trim().toLowerCase().replace(/ armor$/,''),bare=!armor||armor==='Unarmored'
  const heavy=Object.hasOwn(heavyArmor,worn)||(!officialArmor(armor)&&homebrew.armorOf(armor)?.cap===0)
  let feet=c.species==='Goliath'||picked(c,'Elf/1/Elven Lineage').includes('Wood Elf')?35:homebrew.speedOf?.(String(c.species||''))??30
  if(counts.Barbarian>=5&&!heavy)feet+=10
  if(counts.Ranger>=6&&!heavy)feet+=10
  if(counts.Monk>=2&&bare&&!c.shield)feet+=5+5*Math.floor((counts.Monk+2)/4)
  return feet-(heavy&&strength<(heavyArmor[worn]??0)?10:0)
}
