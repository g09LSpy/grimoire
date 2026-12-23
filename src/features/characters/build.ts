// Rules applied while building a character. They change the hero they are given and nothing else.
import {abilities as A,classFacts,cost,countLevels,derive,officialSubclasses,roll,subclassIn} from './engine.ts'
import {origin} from './catalog.ts'
import {unmetScores,chooseSubclass,dropExpertise,forgetChoices,reconcile,setStart,startScores,suggest} from './growth.ts'
import {allInvocations,openChoices} from './choices.ts'
import {weaponAttack} from '../../homebrew/calc.ts'
import {standard,type Hero} from './draft.ts'
import {list,names,optionBrew,shared,type Catalog} from './lists.ts'

const pick=<T,>(a:T[])=>a[Math.floor(Math.random()*a.length)]

// A background grants increases, skills and a feat. Replace what the previous one granted.
export function applyOrigin(c:Hero,previous=''){
  const o=origin(c.background)
  c.bonus=A.map(a=>o.abilities[0]===a?2:o.abilities[1]===a?1:0)
  const skills=c.proficient,old=origin(previous),elsewhere=(kind:string,p:string)=>Object.values(c.growth).some(g=>g.kind===kind&&g.picks.includes(p))
  c.proficient=[...new Set([...c.proficient.filter(k=>!old.skills.includes(k)||elsewhere('skill',k)),...o.skills])]
  c.feats=[...new Set([...c.feats.filter(k=>k!==old.feat||elsewhere('feat',k)),...(o.feat?[o.feat]:[])])]
  dropExpertise(c,skills)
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

const firstWeapons:Record<string,string>={Rogue:'Shortsword',Ranger:'Longbow',Monk:'Quarterstaff',Druid:'Quarterstaff',Cleric:'Mace',
  Bard:'Dagger',Sorcerer:'Dagger',Warlock:'Dagger',Wizard:'Dagger'}
/** Something the class knows how to hold, until the DM picks another. */
const firstWeapon=(k:string)=>Object.hasOwn(firstWeapons,k)?firstWeapons[k]:'Longsword'

export function chooseClass(c:Hero,k:string){
  const before=c.levels[0]
  // An older sheet names one subclass and not whose it is. The other classes keep theirs.
  const paths=Object.fromEntries(Object.keys(countLevels(c.levels)).filter(l=>l!==before).map(l=>[l,subclassIn(c,l)]).filter(([,s])=>s))
  // Someone who starts at level 7 as a Bard is a Bard for all seven.
  c.levels=c.levels.map(l=>l===before?k:l)
  if(c.weapon===firstWeapon(before))c.weapon=firstWeapon(k)
  c.paths=paths;c.subclass=Object.keys(countLevels(c.levels)).map(l=>paths[l]).find(Boolean)??''
  const primary=classFacts(k)?.primary??'STR'
  c.casting=castingFor(k,primary)
  c.weaponAbility=primary==='DEX'||c.weapon==='Dagger'?'DEX':'STR'
  if(c.method!=='Standard array')return
  arrange(c,standard)
}
/** The highest score goes to what the class lives by, the next ones to Constitution and Dexterity. */
function arrange(c:Hero,scores:number[]){
  const order=[...new Set([classFacts(c.levels[0])?.primary??'STR','CON','DEX',...A])].filter(a=>A.includes(a)),high=[...scores].sort((a,b)=>b-a)
  setStart(c,A.map(a=>high[order.indexOf(a)]))
}

// A subclass can bring spellcasting to a class that has none.
export function setSubclass(c:Hero,subclass:string,data:Catalog){
  chooseSubclass(c,data,subclass)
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
  setStart(c,result.scores);c.history=[...c.history,...result.history].slice(-150);c.method='Rolled'
}

function randomGear(c:Hero){
  c.weapon=firstWeapon(c.levels[0])
  c.armor=['Fighter','Paladin'].includes(c.levels[0])?'Chain Mail':
    ['Rogue','Bard','Ranger','Warlock'].includes(c.levels[0])?'Leather Armor':'Unarmored'
  c.equipment=origin(c.background).equipment.split(/\(B\)/)[0].replace(/^Choose A or B: \(A\) /,'').replace(/[;,]? or\s*$/,'')
}

export type Quick=Dice&{hero:Hero,title:string,nextClass:string,locks:Set<string>,data:Catalog}
export function randomize(b:Quick){
  const c=b.hero,{locks,data}=b
  const any=(group:string)=>pick(names(shared(data,group)))
  if(!locks.has('Name')){
    b.title=pick(['Eira','Tarn','Dara','Orrin','Yara','Bram','Vesper','Iven'])+' '+
      pick(['Reed','Blackthorn','of the Vale','Ashfall','Grey','Foxglove'])
  }
  const old=startScores(c)
  if(!locks.has('Class')){
    const {weapon,weaponAbility}=c
    forgetChoices(c)
    c.spells=[]
    b.nextClass=any('classes')
    c.levels=c.levels.map(()=>c.levels[0])
    chooseClass(c,b.nextClass)
    if(locks.has('Equipment'))Object.assign(c,{weapon,weaponAbility})
  }
  if(!locks.has('Species'))c.species=any('species')
  if(!locks.has('Background'))setBackground(c,any('backgrounds'))
  if(!locks.has('Equipment'))randomGear(c)
  if(locks.has('Scores'))setStart(c,old)
  else{rollScores(c,b);arrange(c,startScores(c))}
  reconcile(c,data)
  suggest(c,data)
}

/** Whether any of the classes, or a choice that brings it, trains with this weapon. What homebrew does not say counts as training. */
export function trainedWith(c:Hero,data:Catalog,weapon:string){
  const w=optionBrew(data,c,'equipment',weapon,'item')?.weapon
  if(!w||Object.values(c.growth).some(g=>g.picks.some(p=>p==='Protector'||p==='Warden'))||allInvocations(c).includes('Pact of the Blade'))return true
  return Object.keys(countLevels(c.levels)).some(k=>{
    const text=optionBrew(data,c,'classes',k,'class')?.weapons
    if(!text)return true
    if(w.category!=='Martial')return /simple/i.test(text)
    const only=/martial weapons that have the ([\w ]+?) propert/i.exec(text)?.[1]
    return only?only.split(/ or | and /).some(p=>w.properties?.some(q=>q.startsWith(p.trim()))):/martial/i.test(text)
  })
}

const hasLevels=(c:Hero,k:string,n:number)=>c.levels.filter(v=>v===k).length>=n

export function warnings(c:Hero,title:string,data:Catalog):string[]{
  const out:string[]=[],o=origin(c.background),start=startScores(c),points=cost(start)
  if(!title.trim())out.push('Enter a name before saving.')
  if(c.method==='Point buy'&&points!==27)out.push(points>27?'Point buy exceeds 27 or a score is outside 8–15.':'Unspent points remain.')
  if(c.method==='Standard array'&&[...start].sort((a,b)=>b-a).join()!==standard.join()){
    out.push('Standard array requires 15, 14, 13, 12, 10 and 8.')
  }
  if(c.bonus.reduce((a,b)=>a+b,0)!==3||c.bonus.some((n,i)=>n<0||n>2||n&&!o.abilities.includes(A[i]))){
    out.push('Check background increases. Use +2 and +1 or three +1s from the listed abilities.')
  }
  // Epic Boons go past 20, and so do the last levels of a Barbarian and a Monk.
  const top=c.feats.some(f=>/^Boon /.test(f))?30:hasLevels(c,'Barbarian',20)||hasLevels(c,'Monk',20)?25:20
  if(c.scores.some((n,i)=>n+c.bonus[i]>top||n+c.bonus[i]<1))out.push('Check scores outside 1–'+top+'.')
  if(c.expertise.some(s=>!c.proficient.includes(s)))out.push('Expertise selected without proficiency.')
  if(c.levels.some(k=>!classFacts(k)))out.push('Custom classes use d8 and manual overrides.')
  const known=list(data,c,'subclasses'),chosen=[...new Set([...Object.values(c.paths),c.subclass])].filter(Boolean)
  const bare=Object.entries(countLevels(c.levels)).filter(([k,n])=>n>=(optionBrew(data,c,'classes',k,'class')?.subclassLevels?.[0]??3)&&!subclassIn(c,k)).map(([k])=>k)
  if(bare.some(k=>Object.values(officialSubclasses).includes(k)||known.some(r=>r.parent===k)||!chosen.length))out.push('Choose a subclass for level 3.')
  if(chosen.some(s=>!known.some(r=>r.title===s&&hasLevels(c,r.parent,optionBrew(data,c,'classes',r.parent,'class')?.subclassLevels?.[0]??3)))){
    out.push('Check subclass against class levels.')
  }
  if(c.current!==''&&(+c.current>derive(c).hp||+c.current<0))out.push('Current HP is outside the normal range.')
  if(!trainedWith(c,data,c.weapon))out.push('This class has no training with the '+c.weapon+', so the Proficiency Bonus does not count for its attack.')
  const unmet=unmetScores(c,data)
  if(unmet)out.push('Multiclassing asks more: '+unmet+'. You may allow it all the same.')
  const open=openChoices(c,data).filter(x=>x.kind!=='subclass').map(x=>x.name)
  if(open.length)out.push('Still to choose under Levels & choices: '+open.slice(0,3).join(', ')+(open.length>3?' and '+(open.length-3)+' more':'')+'.')
  return out
}

export function saveProblem(c:Hero,title:string):{tab:number,message:string}|undefined{
  if(!title.trim())return {tab:0,message:'Enter a character name.'}
  if(c.method==='Point buy'&&cost(startScores(c))>27)return {tab:2,message:'Use 27 points or less, or choose Manual.'}
}
