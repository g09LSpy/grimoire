// Rules applied while building a character. They change the hero they are given and nothing else.
import {abilities as A,classFacts,cost,derive,roll} from './engine.ts'
import {origin} from './catalog.ts'
import {weaponAttack} from '../../homebrew/calc.ts'
import {standard,type Hero} from './draft.ts'
import {list,names,optionBrew,shared,type Catalog} from './lists.ts'

const pick=<T,>(a:T[])=>a[Math.floor(Math.random()*a.length)]

// A background grants increases, skills and a feat. Replace what the previous one granted.
export function applyOrigin(c:Hero,previous=''){
  const o=origin(c.background)
  c.bonus=A.map(a=>o.abilities[0]===a?2:o.abilities[1]===a?1:0)
  const old=origin(previous)
  c.proficient=[...new Set([...c.proficient.filter(k=>!old.skills.includes(k)),...o.skills])]
  c.feats=[...new Set([...c.feats.filter(k=>k!==old.feat),...(o.feat?[o.feat]:[])])]
}

export function setBackground(c:Hero,background:string){
  const previous=c.background
  c.background=background
  applyOrigin(c,previous)
}

function castingFor(k:string,primary:string){
  const own=classFacts(k)?.casting?.ability
  if(own)return own
  if(['INT','WIS','CHA'].includes(primary))return primary
  if(['Paladin','Warlock','Bard','Sorcerer'].includes(k))return 'CHA'
  return ['Ranger','Druid','Cleric'].includes(k)?'WIS':'INT'
}

export function chooseClass(c:Hero,k:string){
  c.levels[0]=k;c.subclass=''
  const primary=classFacts(k)?.primary??'STR'
  c.casting=castingFor(k,primary)
  c.weaponAbility=primary==='DEX'?'DEX':'STR'
  if(c.method!=='Standard array')return
  const order=[...new Set([primary,'CON','DEX',...A])].filter(a=>A.includes(a))
  c.scores=A.map(a=>standard[order.indexOf(a)])
}

// A subclass can bring spellcasting to a class that has none.
export function setSubclass(c:Hero,subclass:string,data:Catalog){
  c.subclass=subclass
  const own=optionBrew(data,c,'subclasses',subclass,'subclass')
  if(own?.casting?.ability&&!classFacts(own.parent??'')?.casting)c.casting=own.casting.ability
}

// The ability the weapon asks for. Monks may use Dexterity for the simple weapons they train with.
export function setWeapon(c:Hero,weapon:string,data:Catalog){
  c.weapon=weapon
  const item=optionBrew(data,c,'equipment',weapon,'item')
  if(!item?.weapon)return
  const {mods}=derive(c)
  const monk=c.levels.includes('Monk')&&item.weapon.category==='Simple'&&item.weapon.kind==='Melee'
  c.weaponAbility=monk?(mods.DEX>mods.STR?'DEX':'STR'):weaponAttack(item,mods)!.ability
}

/** `own` is a homebrew shield. Without it the ordinary shield is meant. */
export function setShield(c:Hero,on:boolean,own?:{title:string,bonus:number}){
  c.shield=on
  c.shieldItem=on&&own?own.title:''
  c.shieldBonus=on&&own?own.bonus:2
  // An older sheet may hold the bonus of the previous shield as a manual adjustment.
  delete c.overrides.shield
}

export type Dice={formula:string,low:number,high:number}
export function rollScores(c:Hero,{formula,low,high}:Dice){
  const result=roll(formula,low,high||Infinity)
  c.scores=result.scores;c.history=[...c.history,...result.history].slice(-150);c.method='Rolled'
}

function randomGear(c:Hero){
  c.weapon=c.weaponAbility==='DEX'?'Shortbow':['Wizard','Sorcerer','Druid','Monk'].includes(c.levels[0])?'Quarterstaff':'Spear'
  c.armor=['Fighter','Paladin'].includes(c.levels[0])?'Chain Mail':
    ['Rogue','Bard','Ranger','Warlock'].includes(c.levels[0])?'Leather Armor':'Unarmored'
  c.equipment=origin(c.background).equipment.split(/\(B\)/)[0]
}

export type Quick=Dice&{hero:Hero,title:string,nextClass:string,locks:Set<string>,data:Catalog}
export function randomize(b:Quick){
  const c=b.hero,{locks,data}=b
  const any=(group:string)=>pick(names(shared(data,group)))
  if(!locks.has('Name')){
    b.title=pick(['Eira','Tarn','Dara','Orrin','Yara','Bram','Vesper','Iven'])+' '+
      pick(['Reed','Blackthorn','of the Vale','Ashfall','Grey','Foxglove'])
  }
  const old=c.scores.slice()
  if(!locks.has('Class')){
    b.nextClass=any('classes')
    chooseClass(c,b.nextClass)
  }
  if(!locks.has('Species'))c.species=any('species')
  if(!locks.has('Background'))setBackground(c,any('backgrounds'))
  if(!locks.has('Equipment'))randomGear(c)
  if(locks.has('Scores'))c.scores=old
  else rollScores(c,b)
}

const hasLevels=(c:Hero,k:string,n:number)=>c.levels.filter(v=>v===k).length>=n

export function warnings(c:Hero,title:string,data:Catalog):string[]{
  const out:string[]=[],o=origin(c.background),points=cost(c.scores)
  if(!title.trim())out.push('Enter a name before saving.')
  if(c.method==='Point buy'&&points!==27)out.push(points>27?'Point buy exceeds 27 or a score is outside 8–15.':'Unspent points remain.')
  if(c.method==='Standard array'&&[...c.scores].sort((a,b)=>b-a).join()!==standard.join()){
    out.push('Standard array requires 15, 14, 13, 12, 10 and 8.')
  }
  if(c.bonus.reduce((a,b)=>a+b,0)!==3||c.bonus.some((n,i)=>n<0||n>2||n&&!o.abilities.includes(A[i]))){
    out.push('Check background increases. Use +2 and +1 or three +1s from the listed abilities.')
  }
  if(c.scores.some((n,i)=>n+c.bonus[i]>20||n+c.bonus[i]<1))out.push('Check scores outside 1–20.')
  if(c.expertise.some(s=>!c.proficient.includes(s)))out.push('Expertise selected without proficiency.')
  if(c.levels.some(k=>!classFacts(k)))out.push('Custom classes use d8 and manual overrides.')
  if(c.levels.some(k=>hasLevels(c,k,3))&&!c.subclass)out.push('Choose a subclass for level 3.')
  if(c.subclass&&!list(data,c,'subclasses').some(r=>r.title===c.subclass&&hasLevels(c,r.parent,3))){
    out.push('Check subclass against class levels.')
  }
  if(c.current!==''&&(+c.current>derive(c).hp||+c.current<0))out.push('Current HP is outside the normal range.')
  return out
}

export function saveProblem(c:Hero,title:string):{tab:number,message:string}|undefined{
  if(!title.trim())return {tab:0,message:'Enter a character name.'}
  if(c.method==='Point buy'&&cost(c.scores)>27)return {tab:2,message:'Use 27 points or less, or choose Manual.'}
}
