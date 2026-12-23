import {derive} from '../features/characters/engine.ts'
import {xpByCR,abilityKeys,type Ability,type Item,type Monster,type Scores,type Table,type TableRow} from './schema.ts'

export const modifier=(score:number)=>Math.floor((score-10)/2)
export const signed=(n:number)=>(n<0?'-':'+')+Math.abs(n)
/** Challenge Rating as a number, or NaN. */
export function challenge(cr:unknown){
  return typeof cr==='string'&&Object.hasOwn(xpByCR,cr)?(cr.startsWith('1/')?1/Number(cr.slice(2)):Number(cr)):NaN
}
export function proficiency(cr:unknown){
  const n=challenge(cr)
  return Number.isNaN(n)?undefined:Math.max(2,2+Math.floor((n-1)/4))
}
export const experience=(cr:unknown)=>typeof cr==='string'&&Object.hasOwn(xpByCR,cr)?xpByCR[cr]:undefined
export function saveBonus(m:Monster,ability:Ability){
  const score=m.scores?.[ability]
  return m.saves?.[ability]??(score===undefined?undefined:modifier(score))
}
/** Six numbers in STR to CHA order, or undefined while any is unknown. */
export function sixScores(scores?:Scores){
  const all=abilityKeys.map(k=>scores?.[k])
  return all.every(n=>typeof n==='number')?all as number[]:undefined
}

export type Dice={terms:{sign:1|-1,count:number,sides:number}[],flat:number}
/** Reads sums such as 2d6 + 3, 1d8+1d6-1 or 5. Null when it is anything else or too large to roll. */
export function parseDice(formula:unknown):Dice|null{
  if(typeof formula!=='string'||formula.length>100)return null
  const s=formula.replace(/\s+/g,'').replaceAll('−','-').toLowerCase()
  if(!/^[+-]?(\d*d\d+|\d+)([+-](\d*d\d+|\d+))*$/.test(s))return null
  const dice:Dice={terms:[],flat:0}
  for(const [part] of s.matchAll(/[+-]?[^+-]+/g)){
    const sign=part[0]==='-'?-1:1
    const [count,sides]=part.replace(/^[+-]/,'').split('d')
    if(sides===undefined)dice.flat+=sign*Number(count)
    else dice.terms.push({sign,count:count===''?1:Number(count),sides:Number(sides)})
  }
  const fair=dice.terms.every(t=>t.count>=1&&t.count<=1000&&t.sides>=2&&t.sides<=100000)
  return fair&&dice.terms.length<=20&&Math.abs(dice.flat)<=1e9?dice:null
}
const sum=(dice:Dice,value:(t:Dice['terms'][number])=>number)=>dice.terms.reduce((n,t)=>n+t.sign*value(t),dice.flat)
/** Average rounded down, as printed in stat blocks. Undefined for an invalid formula. */
export function average(formula:unknown){
  const dice=parseDice(formula)
  return dice?Math.floor(sum(dice,t=>t.count*(t.sides+1)/2)):undefined
}
export function bounds(formula:unknown):[number,number]|undefined{
  const dice=parseDice(formula)
  if(!dice)return
  return [sum(dice,t=>t.sign>0?t.count:t.count*t.sides),sum(dice,t=>t.sign>0?t.count*t.sides:t.count)]
}
export function rollDice(formula:unknown,rng:()=>number=Math.random){
  const dice=parseDice(formula)
  if(!dice)throw Error('Use dice such as 1d20, 2d6 + 3 or 1d100.')
  return sum(dice,t=>{
    let total=0
    for(let i=0;i<t.count;i++)total+=1+Math.floor(rng()*t.sides)
    return total
  })
}

/** Spell slots of 1st to 9th level for one class. Pact slots are all of the same level. */
export function spellSlots(progression:string|undefined,level:number):number[]{
  const slots=(name:string,n:number)=>derive({levels:Array(Math.max(1,Math.min(20,n))).fill(name)}).slots as number[]
  if(progression==='Full')return slots('Wizard',level)
  if(progression==='Half')return slots('Paladin',level)
  if(progression==='Third'&&level>=3)return slots('Wizard',Math.ceil(level/3))
  const none=Array(9).fill(0)
  if(progression==='Pact'){
    const [count,at]=derive({levels:Array(Math.max(1,Math.min(20,level))).fill('Warlock')}).pact.match(/\d+/g)!.map(Number)
    none[at-1]=count
  }
  return none
}

/** Armor Class while wearing body armor, or the bonus a shield adds. */
export function armorClass(item:Item,dexterity=0){
  const a=item.armor
  if(a?.ac===undefined)return undefined
  const fixed=a.ac+(item.bonus??0)
  return a.category==='Shield'?fixed:fixed+(a.dexCap===undefined?dexterity:Math.min(a.dexCap,dexterity))
}
/** Attack with a weapon item. `mods` are ability modifiers, `pb` is 0 without proficiency. */
export function weaponAttack(item:Item,mods:Scores,pb=0,twoHanded=false){
  const w=item.weapon
  if(!w)return undefined
  const of=(k:Ability)=>mods[k]??0
  const finesse=w.properties?.some(p=>/^finesse\b/i.test(p))
  const ability:Ability=finesse?(of('DEX')>of('STR')?'DEX':'STR'):w.kind==='Ranged'?'DEX':'STR'
  const add=of(ability)+(item.bonus??0)
  const damage=(w.damage??[]).map((d,i)=>{
    const dice=i===0&&twoHanded&&w.versatile?w.versatile:d.dice
    return {...d,dice:i===0&&add?dice+(add<0?' - ':' + ')+Math.abs(add):dice}
  })
  return {ability,bonus:add+pb,damage}
}

export type Coverage={gaps:[number,number][],overlaps:[number,number][],outside:[number,number][]}
const ranged=(r:TableRow):r is TableRow&{min:number}=>typeof r?.min==='number'&&Number.isFinite(r.min)
const span=(r:TableRow&{min:number}):[number,number]=>[r.min,typeof r.max==='number'?r.max:r.min]
/** Compares the rows with what the dice can roll. Undefined when the dice are missing or invalid. */
export function coverage(table:Table):Coverage|undefined{
  const reach=bounds(table.dice)
  if(!reach)return
  const [low,high]=reach,result:Coverage={gaps:[],overlaps:[],outside:[]}
  let next=low
  for(const [min,max] of (table.rows??[]).filter(ranged).map(span).sort((a,b)=>a[0]-b[0]||a[1]-b[1])){
    if(min<low||max>high)result.outside.push([min,max])
    if(min>next&&next<=high)result.gaps.push([next,Math.min(min-1,high)])
    if(min<next&&min>=low&&next>low)result.overlaps.push([min,Math.min(max,next-1)])
    next=Math.max(next,max+1)
  }
  if(next<=high)result.gaps.push([next,high])
  return result
}
export type TableRoll={roll:number,text:string,row:TableRow,next?:TableRoll,warning?:string}
/** Rolls once and follows linked tables. `find` resolves a record id to its table. */
export function rollTable(table:Table,rng:()=>number=Math.random,find:(id:string)=>Table|undefined=()=>undefined,depth=5):TableRoll{
  const check=coverage(table)
  if(!check)throw Error('This table has no valid dice.')
  if(check.gaps.length)throw Error('No result for '+check.gaps.map(([a,b])=>a===b?a:a+'–'+b).join(', ')+'.')
  if(check.overlaps.length)throw Error('More than one result for '+check.overlaps.map(([a,b])=>a===b?a:a+'–'+b).join(', ')+'.')
  const roll=rollDice(table.dice,rng)
  const row=table.rows!.filter(ranged).find(r=>{const [min,max]=span(r);return roll>=min&&roll<=max})!
  const result:TableRoll={roll,text:row.text,row}
  if(!row.table)return result
  const linked=find(row.table)
  if(!linked)result.warning='The linked table is missing.'
  else if(depth<=1)result.warning='Stopped: too many linked tables.'
  else{
    try{result.next=rollTable(linked,rng,find,depth-1)}
    catch(err){result.warning='Linked table: '+(err instanceof Error?err.message:String(err))}
  }
  return result
}
