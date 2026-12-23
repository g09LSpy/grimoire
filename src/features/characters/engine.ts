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
export type ClassFacts={die:number,saves:string[],primary:string,casting?:Casting}
/** What the campaign's homebrew adds to the tables in this file. Every lookup is by title, as a character stores it. */
export type Homebrew={
  classOf:(name:string)=>ClassFacts|undefined
  subclassOf:(name:string)=>{parent:string,casting?:Casting}|undefined
  /** `ac` includes the magic bonus. No `cap` means the full Dexterity modifier counts. */
  armorOf:(name:string)=>{ac:number,cap?:number}|undefined
  /** What a homebrew shield adds now. Without it the bonus noted on the character counts. */
  shieldOf?:(name:string)=>number|undefined
  weaponBonus:(name:string)=>number
}
const none:Homebrew={classOf:()=>undefined,subclassOf:()=>undefined,armorOf:()=>undefined,weaponBonus:()=>0}
let homebrew=none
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
/** Levels that count for spell slots. A homebrew subclass casts only when its class does not. */
function casterLevels(counts:Record<string,number>,subclass:string){
  let full=0,half=0,third=0,pact=0
  const own=homebrew.subclassOf(subclass)
  for(const [name,n] of Object.entries(counts)){
    const facts=Object.hasOwn(classes,name)?undefined:homebrew.classOf(name)
    const progression=fullCasters.includes(name)?'Full':halfCasters.includes(name)?'Half':name==='Warlock'?'Pact':
      facts?.casting?.progression??(own?.parent===name&&n>=3?own.casting?.progression:undefined)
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
  const counts:Record<string,number>=Object.create(null)
  for(const name of levels)counts[name]=(counts[name]||0)+1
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
    checks[skill]=value('skill:'+skill,mods[ability]+bonus)
  }
  const draconic=counts.Sorcerer>=3&&c.subclass==='Draconic Sorcery'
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
  const {level:caster,pact:w}=casterLevels(counts,String(c.subclass||''))
  const slots=Array.from({length:9},(_,i)=>value('slot:'+(i+1),Number(spellSlots[caster][i]||0)))
  const pact=w?(w>=17?4:w>=11?3:w>=2?2:1)+' × level '+Math.min(5,Math.ceil(w/2)):''
  const weapon=homebrew.weaponBonus(String(c.weapon||''))
  const modifier=(key:string)=>number(mods[key],mods[first.primary])
  return {level,pb,mods,hp:value('hp',maximum),ac:value('ac',base+(c.shield?value('shield',shieldAc(c)):0)),saves,skills:checks,
    passive:value('passive',10+checks.Perception),attack:value('attack',pb+modifier(c.weaponAbility)+weapon),
    dc:value('dc',8+pb+modifier(c.casting)),slots,pact,initiative:value('initiative',mods.DEX+(has('feats','Alert')?pb:0))}
}