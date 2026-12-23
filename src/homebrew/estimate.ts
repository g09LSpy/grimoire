// Challenge Rating and balance estimate for homebrew monsters.
// SRD 5.2.1 has no table for building monsters, so the yardstick is measured from its own 330 stat blocks:
// scripts/benchmarks.mjs reads them with offence() and place() below and writes benchmarks.ts. Nothing here comes
// from a commercial book. The result is a guess with a range, and the wording must stay that way.
import {average} from './calc.ts'
import {challenges,conditionNames,damageTypes,type Damage,type Entry,type Monster} from './schema.ts'
import {bench,spells as spellRows} from './benchmarks.ts'

export type Step={label:string,value:string,note:string}
export type Typical={ac:number,hp:number,attack:number,dc:number,damage:number}
export type Estimate={cr:string,low:string,high:string,
  /** While one side is missing its cr repeats the overall estimate and its steps say so. */
  defence:{cr:string,ac?:number,hp?:number,effectiveHp?:number,steps:Step[]},
  offence:{cr:string,damage?:number,attack?:number,dc?:number,steps:Step[]},
  adjustments:Step[],warnings:string[],typical:Typical,stated?:string,unread:string[]}
/** Middle SRD values for each step of `challenges`, and the weights fitted to the printed ratings. */
export type Bench={table:Record<keyof Typical,readonly number[]>,
  fit:{base:number,defence:number,offence:number,conditions:number,reactions:number,pack:number,burst:number}}

// ---- Careful access. The form calls this at every keystroke, so any value can be missing or half typed.
const list=<T extends object>(v:T[]|undefined):T[]=>Array.isArray(v)?v.filter(x=>x&&typeof x==='object').slice(0,60):[]
const word=(v:unknown,size=6000)=>typeof v==='string'?v.slice(0,size):''
const words=(v:unknown)=>Array.isArray(v)?v.map(x=>word(x,200)).filter(Boolean).slice(0,60):[]
const number=(v:unknown,min:number,max:number)=>typeof v==='number'&&Number.isFinite(v)?Math.max(min,Math.min(max,v)):undefined
const most=(all:(number|undefined)[])=>{const known=all.filter(n=>n!==undefined);return known.length?Math.max(...known):undefined}
const total=(all:number[])=>all.reduce((a,b)=>a+b,0)
const roll=(dice:unknown)=>Math.max(0,Math.min(99999,average(dice)??0))

// ---- What one action does
type Hit={damage:number,area:boolean,attack?:number,dc?:number}
const counts:Record<string,number>={a:1,an:1,one:1,two:2,three:3,four:4,five:5,six:6,seven:7,eight:8,nine:9,ten:10,twice:2}
const count=(s:string|undefined)=>Math.min(20,counts[(s??'').toLowerCase()]??(Number(s)||1))
const crowd=/\b(?:each|every|all|any) (?:other )?(?:creature|enemy|enemies|humanoid|target|foe)|\bcreatures (?:in|within)\b/i
const half=/half (?:as much|(?:the |that |of the )?damage)|half damage/i
// 11 (2d10) Necrotic damage, 2d6 fire damage, 12 Fire damage, loses 10 (3d6) Hit Points
const spoken=/(\bor |\bregains? |\breduces? [^.]{0,40}|\bsubtracts? |\bdecreases? by )?(?:\b(\d{1,5}) \((\d*d\d+[^)]{0,20})\)|\((\d*d\d+[^)]{0,20})\)|\b(\d*d\d+(?: ?[+-] ?\d+)?)|\b(\d{1,5})(?= [a-z]+ damage))( [a-z ]{0,30}?damage| hit points)?/gi
/** Damage written in the text. An "or" amount replaces the damage already counted, so it is left out. */
function told(text:string){
  let sum=0
  for(const m of text.split(/_Success:_/i)[0].matchAll(spoken)){
    const [,skip,plain,a,b,c,flat,after]=m
    if(skip||!after||(/hit points/i.test(after)&&!/\bloses $/i.test(text.slice(Math.max(0,m.index-6),m.index))))continue
    if(flat&&!/^ (?:acid|bludgeoning|cold|fire|force|lightning|necrotic|piercing|poison|psychic|radiant|slashing|thunder) damage/i.test(after))continue
    sum+=a||b||c?average(a??b??c)??Number(plain??0):Number(flat)
  }
  return Math.min(99999,sum)
}
const dealt=(damage:Damage[]|undefined)=>total(list(damage).map(d=>average(d.dice)===undefined?number(d.average,0,99999)??0:roll(d.dice)))
/** Two targets stand in an area, and one of them makes the save. */
const spread=(damage:number,area:boolean,halves:boolean)=>area?damage*(halves?1.5:1):damage
function readEntry(e:Entry):Hit{
  const text=word(e.text),attack=e.attack&&typeof e.attack==='object'?e.attack:undefined,save=e.save&&typeof e.save==='object'?e.save:undefined
  const result=word(save?.text),target=word(save?.target)
  const area=crowd.test(save?target:text)&&!attack
  const said=told(text)
  const direct=attack?dealt(attack.damage)+said:0
  const failed=save?dealt(save.damage)+told(result)+(attack?0:said):0
  if(attack||save)return {damage:direct+spread(failed,area,half.test(result)),area,
    attack:attack&&number(attack.bonus,-10,99),dc:save&&number(save.dc,1,99)}
  // Older layouts put everything in the text: "+5 to hit ... Hit: 10 (2d6 + 3) slashing damage".
  const bonus=/([+-]\d{1,2}) to hit/i.exec(text)?.[1],dc=/(?<!escape )(?<!save )DC (\d{1,2})/i.exec(text)?.[1]
  return {damage:spread(said,area&&!bonus,half.test(text)),area:area&&!bonus,attack:bonus?Number(bonus):undefined,dc:dc?Number(dc):undefined}
}

// Each entry is read once for every estimate. The form changes entries in place, so nothing is kept longer.
let seen=new Map<Entry,Hit>()
function read(e:Entry){
  let hit=seen.get(e)
  if(!hit)seen.set(e,hit=readEntry(e))
  return hit
}

// ---- Spells
type SpellRow={level:number,base:number,step:number,area:boolean,half:boolean}
const spellbook=new Map<string,SpellRow|undefined>()
for(const row of spellRows.split(';')){
  const [name,level,base,step,area,halves]=row.split('|')
  if(name)spellbook.set(name.toLowerCase(),level===undefined?undefined:{level:+level,base:+base,step:+step,area:area==='1',half:halves==='1'})
}
type Cast={name:string,damage:number,known:boolean}
function castsIn(text:string):Cast[]{
  return [...text.matchAll(/(?<!_)_(?!_)([^_\n]{2,40})_(?!_)(?: \(level (\d) version\))?( twice)?/gi)].filter(m=>!/:$/.test(m[1])).map(m=>{
    const key=m[1].toLowerCase(),s=spellbook.get(key),times=m[3]?2:1
    const damage=s?spread(s.base+s.step*Math.max(0,Number(m[2]??s.level)-s.level),s.area,s.half)*times:0
    return {name:m[1],damage,known:spellbook.has(key)}
  })
}

// ---- A turn
/** `rounds` is how many of the first three rounds it can be used in. */
export type Option={key:string,label:string,damage:number,rounds:number}
type Book={entries:Entry[],names:{name:string,entry:Entry}[],heads?:number}
const plainName=(s:string)=>s.toLowerCase().replace(/\s*\(.*\)\s*/g,'').trim()
function limitOf(e:Entry){
  const r=word(e.recharge)||/\(recharge ([^)]+)\)/i.exec(word(e.name))?.[1]||''
  const low=/^(\d)(?:[-–]6)?$/.exec(r)
  // Sure once, then a chance at the start of both turns that follow.
  if(low)return 1+2*Math.max(0,Math.min(1,(7-Number(low[1]))/6))
  if(r)return 1
  const uses=number(e.uses?.count,0,99)??Number(/\((\d+)\/day/i.exec(word(e.name))?.[1]??NaN)
  return Number.isNaN(uses)?3:Math.min(3,uses)
}
function mentions(book:Book,text:string){
  let rest=text.toLowerCase()
  const found:Entry[]=[]
  for(const {name,entry} of book.names){
    let at=rest.indexOf(name)
    while(at>=0&&(/[a-z]/.test(rest[at-1]??'')||!/^(?:s|es)?(?![a-z])/.test(rest.slice(at+name.length))))at=rest.indexOf(name,at+1)
    if(at<0)continue
    found.push(entry)
    rest=rest.slice(0,at)+'#'.repeat(name.length)+rest.slice(at+name.length)
  }
  return found
}
type Pick={name:string,damage:number,times:number,limit:number}
type Turn={picks:Pick[],missing:string[]}
const NUM='(?:one|two|three|four|five|six|seven|eight|nine|ten|\\d{1,2}|an?)'
const attacksRule=new RegExp('\\b(as many|'+NUM+')\\b((?:(?!\\b'+NUM+'\\b|\\buses?\\b)[^.;:]){0,120}?)\\battacks?\\b(?! rolls?)(?:,? (?:using|with|from)\\b((?:(?! in any | and uses| and makes)[^.;:]){0,160}))?','gi')
const withRule=new RegExp('\\b('+NUM+') with ((?:(?! and '+NUM+'\\b)[^.;,]){1,60})','gi')
// "two Claw attacks and one Bite" leaves the last word out.
const shortRule=new RegExp('(?:\\band|,) ('+NUM+') ((?:(?!\\battacks?\\b| and )[^.;:,]){1,60})(?=[.,;]|$| and )','gi')
const usesRule=/\buses?\b(?! this| that| it\b)((?:(?! and makes| and it makes| to cast)[^.;]){1,120})/gi
/** Reads sentences such as "makes two Claw attacks and uses Bite". */
function perform(book:Book,text:string,self:Entry|undefined,depth:number):Turn{
  const picks:Pick[]=[],missing:string[]=[]
  const best=(found:Entry[]):Pick|undefined=>found.filter(e=>e!==self&&!isList(e)).map(e=>{
    const limit=limitOf(e)
    return {name:word(e.name,60),damage:worth(book,e,depth+1),times:1,limit}
  }).sort((a,b)=>b.damage*b.limit-a.damage*a.limit)[0]
  const armed=()=>book.entries.filter(e=>read(e).attack!==undefined)
  // Only what follows "makes" is an attack it makes, not "until it is hit by an attack".
  const made=(/\bmakes?\b[^]*/i.exec(text)?.[0]??'')
  const each=new RegExp(withRule).test(text)&&/attacks?\s*:/.test(text)
  if(!each)for(const m of made.matchAll(attacksRule)){
    const named=mentions(book,m[2]).concat(mentions(book,m[3]??''))
    if(!named.length&&/^an?$/i.test(m[1]))continue
    const pick=best(named.length?named:armed())
    const rest=m[2].replace(/\b(?:other|melee|ranged|weapon|of its|more|single)\b/gi,'').trim()
    if(!named.length&&(rest||(m[3]??'').trim()))missing.push((rest||m[3]).trim().slice(0,60))
    if(pick)picks.push({...pick,times:m[1].toLowerCase()==='as many'?book.heads??1:count(m[1])})
  }
  if(each)for(const m of text.matchAll(withRule)){
    const named=mentions(book,m[2]),pick=best(named.length?named:armed())
    if(!named.length)missing.push(m[2].trim().slice(0,60))
    if(pick)picks.push({...pick,times:count(m[1])})
  }
  if(!each)for(const m of made.matchAll(shortRule)){
    const pick=best(mentions(book,m[2]))
    if(pick)picks.push({...pick,times:count(m[1])})
  }
  for(const m of text.matchAll(usesRule)){
    const pick=best(mentions(book,m[1]))
    if(pick)picks.push({...pick,times:/ twice\b/.test(m[1])?2:1})
  }
  if(/\bcasts?\b/.test(text)){
    const spell=castsIn(text).sort((a,b)=>b.damage-a.damage)[0]
    if(spell?.damage)picks.push({name:spell.name,damage:spell.damage,times:1,limit:3})
  }
  return {picks,missing}
}
/** A list of spells is read spell by spell. */
const isList=(e:Entry)=>/following spells|at will/i.test(word(e.text))
const sumOf=(picks:Pick[])=>total(picks.map(p=>p.damage*p.times*Math.min(1,p.limit/3)))
/** Damage of an entry, following references such as "makes one Claw attack". */
function worth(book:Book,e:Entry,depth=0):number{
  const own=read(e).damage
  if(own||depth>2||isList(e))return own
  return sumOf(perform(book,word(e.text),e,depth).picks)
}
// The second half of "or it makes three if ..." is not something to rely on.
const alternatives=(text:string)=>text.split(/,? or (?=(?:it |they )?(?:makes|uses)\b)/i).filter((x,i)=>!i||!/ if (?!available)/.test(x))
const isMulti=(e:Entry)=>/^multi-?\s?attack/i.test(word(e.name))
const describe=(picks:Pick[])=>picks.map(p=>(p.times>1?p.times+' × ':'')+p.name+' at '+Math.round(p.damage)).join(', ')
function multi(book:Book,e:Entry):{options:Option[],missing:string[]}{
  const text=word(e.text),swap=/[^.]{0,200}\bcan replace\b[^.]*/i.exec(text)?.[0]??'',main=text.replace(swap,'')
  const turns=alternatives(main).map(t=>perform(book,t,e,0)).sort((a,b)=>sumOf(b.picks)-sumOf(a.picks)),turn=turns[0]
  const options:Option[]=[]
  let {picks}=turn,damage=sumOf(picks)
  const swaps=/replace (one|two|three|any|the)\b(?: of (?:its|the|these|those))?(.*?)\bwith\b(.*)/i.exec(swap)
  if(swaps&&picks.length){
    const n=count(swaps[1]),dropped=mentions(book,swaps[2])[0]
    const lost=picks.find(p=>p.name===dropped?.name)??[...picks].sort((a,b)=>a.damage-b.damage)[0]
    const spell=castsIn(swaps[3])
    const offers:Pick[]=[...mentions(book,swaps[3]).filter(x=>!spell.length||read(x).damage).map(x=>({name:word(x.name,60),damage:worth(book,x,1),times:1,limit:limitOf(x)})),
      ...spell.map(s=>({name:s.name,damage:s.damage,times:1,limit:3}))]
    for(const o of offers.sort((a,b)=>a.limit===b.limit?b.damage-a.damage:b.limit-a.limit)){
      const next=damage-lost.damage*Math.min(n,lost.times)+o.damage
      if(next<=damage)continue
      const changed=[...picks.map(p=>p===lost?{...p,times:p.times-n}:p).filter(p=>p.times>0),o]
      if(o.limit<3)options.push({key:o.name.toLowerCase(),label:describe(changed),damage:next,rounds:o.limit})
      else{picks=changed;damage=next;break}
    }
  }
  if(damage)options.push({key:'multiattack',label:describe(picks),damage,rounds:3})
  return {options,missing:turns.flatMap(t=>t.missing)}
}
/** Every spell of a list like "**1/Day Each:** _Fireball_ (level 6 version), _Scrying_". */
function spellOptions(e:Entry):{options:Option[],unknown:string[]}{
  const options:Option[]=[],unknown:string[]=[],text=word(e.text),whole=limitOf(e)
  if(!/\bcasts?\b|spell/i.test(text))return {options,unknown}
  let rounds=whole
  for(const line of text.split('\n')){
    const day=/(\d+)\s*\/\s*day/i.exec(line)
    rounds=day?Math.min(whole,Number(day[1])):/at will/i.test(line)?whole:rounds
    for(const s of castsIn(line)){
      if(s.damage)options.push({key:s.name.toLowerCase(),label:s.name,damage:s.damage,rounds:Math.min(3,rounds)})
      else if(!s.known&&/day|at will|casts?/i.test(line))unknown.push(s.name)
    }
  }
  return {options,unknown}
}
/** Spells that can decide a fight without damage. They are named, not weighed. */
const control=new Set(['banishment','charm monster','confusion','dominate monster','dominate person','fear','flesh to stone',
  'forcecage','hold monster','hold person','hypnotic pattern','maze','polymorph','power word kill','power word stun','sleep','slow','web'])
/** The best three rounds, using the strongest things first. */
function threeRounds(options:Option[]){
  const single=new Map<string,Option>()
  for(const o of options)if(!(single.get(o.key)?.damage!>=o.damage))single.set(o.key,o)
  let left=3
  const used:{option:Option,rounds:number}[]=[]
  for(const option of [...single.values()].filter(o=>o.damage>0).sort((a,b)=>b.damage-a.damage)){
    const rounds=Math.min(left,option.rounds)
    if(rounds>0.01){used.push({option,rounds});left-=rounds}
  }
  return {used,average:total(used.map(u=>u.option.damage*u.rounds))/3}
}
type Rounds=ReturnType<typeof threeRounds>
/** `worst` is the largest average damage of one attack or one failed save. */
export type Offence={damage:number,attack?:number,dc?:number,action:Rounds,bonus:Rounds,legendary:{label:string,damage:number}[],
  uses:number,aura:number,worst:number,unread:string[],any:boolean,quietSpells:string[]}
const optionsOf=(book:Book,entries:Entry[])=>entries.filter(e=>!isMulti(e)).flatMap(e=>{
  const listed=spellOptions(e).options,own=read(e).damage,damage=own||(listed.length?0:worth(book,e))
  const name=word(e.name,60)||'Unnamed'
  return [{key:name.toLowerCase(),label:name,damage,rounds:limitOf(e)},...(own?[]:listed)]
})
export function offence(m:Monster):Offence{
  seen=new Map()
  const isAction=(e:Entry)=>isMulti(e)||!!e.attack||(!!e.save&&!!e.recharge)
  // One SRD dragon and many imports list their attacks among the traits.
  const actions=[...list(m.actions),...list(m.traits).filter(isAction)],traits=list(m.traits).filter(e=>!isAction(e))
  const bonus=list(m.bonusActions),legend=list(m.legendaryActions)
  const entries=[...actions,...bonus].filter(e=>!isMulti(e))
  const heads=/\bhas (\w+) heads\b/i.exec(traits.map(e=>word(e.text)).join(' '))?.[1]
  const book:Book={entries:actions.filter(e=>!isMulti(e)),heads:heads?count(heads):undefined,
    names:entries.map(entry=>({name:plainName(word(entry.name,100)),entry})).filter(x=>x.name.length>1).sort((a,b)=>b.name.length-a.name.length)}
  const unread:string[]=[],options=optionsOf(book,actions)
  for(const e of actions.filter(isMulti)){
    const {options:found,missing}=multi(book,e)
    options.push(...found)
    if(missing.length)unread.push('Multiattack: no action is called “'+missing[0]+'”')
    else if(!found.length&&word(e.text))unread.push('Multiattack: the text names no attack that could be counted')
    else if(/\bas many\b/.test(word(e.text))&&!heads)unread.push('Multiattack: the number of attacks is not clear, so one was counted')
  }
  const action=threeRounds(options),extra=threeRounds(optionsOf(book,bonus))
  const uses=legend.length?number(m.legendary?.uses,0,20)??3:0
  const legendary:{label:string,damage:number}[]=[]
  let left=uses
  for(const o of legend.map(e=>({label:word(e.name,60),damage:worth(book,e)||(spellOptions(e).options[0]?.damage??0),
    cost:Number(/costs (\d) actions/i.exec(word(e.name)+word(e.note)+word(e.text))?.[1]??1),
    once:/can(?:'|’)t (?:take|use) this action again/i.test(word(e.text)+word(e.save?.text))||limitOf(e)<3})).filter(o=>o.damage>0).sort((a,b)=>b.damage/b.cost-a.damage/a.cost)){
    while(left>=o.cost){legendary.push({label:o.label,damage:o.damage});left-=o.cost;if(o.once)break}
  }
  // Damage that comes back every turn without an action, such as Fire Aura.
  const aura=total(traits.filter(e=>/\bat the (?:start|end) of (?:each|every|any)\b/i.test(word(e.text))&&/\bcreature/i.test(word(e.text))).map(e=>read(e).damage))
  const all=[...entries,...legend],hits=all.map(read)
  const speech=all.map(e=>word(e.text)).join('\n')
  for(const e of all){
    const u=spellOptions(e).unknown
    if(u.length)unread.push((word(e.name,60)||'Spells')+': the SRD has no spell called '+[...new Set(u)].slice(0,4).join(', '))
    if(/\d\)? (?:[a-z]+ ){0,3}damage(?! rolls)/i.test(word(e.text)+word(e.save?.text))&&!worth(book,e)&&!isList(e))
      unread.push((word(e.name,60)||'Unnamed')+': damage in the text that could not be read')
    for(const d of [...list(e.attack?.damage),...list(e.save?.damage)])
      if(d.dice&&average(d.dice)===undefined&&d.average===undefined)unread.push((word(e.name,60)||'Unnamed')+': the damage “'+word(d.dice,30)+'” is not dice')
  }
  const attack=most([...hits.map(h=>h.attack),...[...speech.matchAll(/([+-]\d{1,2}) to hit with spell/gi)].map(x=>Number(x[1]))])
  const dc=most([...hits.map(h=>h.dc),...[...speech.matchAll(/spell save DC (\d{1,2})/gi)].map(x=>Number(x[1]))])
  return {damage:action.average+extra.average+total(legendary.map(l=>l.damage))+aura,attack,dc,action,bonus:extra,legendary,uses,aura,
    worst:Math.max(0,...hits.map((h,i)=>h.area?h.damage/(half.test(word(all[i].save?.text)||word(all[i].text))?1.5:1):h.damage)),
    unread:[...new Set(unread)].slice(0,12),any:entries.length>0,
    quietSpells:[...new Set(all.filter(isList).flatMap(e=>castsIn(word(e.text))).filter(s=>s.known&&control.has(s.name.toLowerCase())).map(s=>s.name))]}
}

// ---- Placing a monster on the ladder of Challenge Ratings. A position counts steps of `challenges` from 0.
const last=challenges.length-1
const inside=(at:number)=>Math.max(0,Math.min(last,at))
const crAt=(at:number)=>challenges[Math.round(inside(at))]
const log=(n:number)=>Math.log(n+1)
export function valueAt(table:readonly number[],at:number){
  const i=Math.min(last-1,Math.floor(inside(at)))
  return table[i]+(table[i+1]-table[i])*(inside(at)-i)
}
/** Where a hit point or damage value sits. Values above CR 30 run on for three more steps. */
export function positionOf(table:readonly number[],value:number){
  if(value<=table[0])return 0
  for(let i=1;i<=last;i++)if(value<=table[i]&&table[i]>table[i-1])
    return i-1+(log(value)-log(table[i-1]))/(log(table[i])-log(table[i-1]))
  return last+Math.min(3,3*(log(value)-log(table[last]))/(log(table[last])-log(table[last-3])))
}
/** Against middle values about 13 of 20 attacks hit. A point of AC or attack bonus moves that by 5% on the dice, but the
 * printed ratings follow it only partly: 3% fits the SRD monsters best. */
const chance=(points:number)=>Math.max(0.15,Math.min(0.95,0.65+points*0.03))
const physical=['bludgeoning','piercing','slashing']
const elemental=damageTypes.map(t=>t.toLowerCase()).filter(t=>!physical.includes(t))
export type Facts={hp?:number,ac?:number,offence:Offence,physical:number,other:number,shielded:number,magic:boolean,
  resistances:number,regeneration:number,conditions:string[],reactions:boolean,pack:boolean,burst:boolean,flies:boolean}
export function facts(m:Monster):Facts{
  const o=offence(m),traits=list(m.traits),said=traits.map(e=>word(e.name)+'. '+word(e.text)).join('\n')
  const lower=(v:unknown)=>words(v).join(', ').toLowerCase()
  const resist=lower(m.resistances),immune=lower(m.immunities),weak=lower(m.vulnerabilities)
  const has=(text:string,types:string[])=>types.filter(t=>text.includes(t)||/\ball damage\b/.test(text)).length
  const acts=[...list(m.actions),...list(m.bonusActions),...list(m.legendaryActions),...traits.filter(e=>e.attack||e.save)]
    .map(e=>word(e.text)+' '+word(e.save?.text)).join('\n')
  const caused=[...acts.matchAll(/(?:\bha(?:s|ve) the|\b(?:is|are|be|becomes?|falls?|knocked)) ([^.;]{0,70})/gi)].map(x=>x[1].toLowerCase()).join(' ')
  const uses=(name:RegExp)=>{const e=traits.find(x=>name.test(word(x.name)));return e?number(e.uses?.count,0,20)??Number(/\((\d)\/day/i.exec(word(e.name))?.[1]??3):0}
  const formula=number(m.hp,-1e6,1e6)??average(m.hpFormula)
  return {hp:formula!==undefined&&formula>0?Math.min(formula,1e6):undefined,ac:number(m.ac,1,99),offence:o,
    physical:(has(resist,physical)+2*has(immune,physical)-has(weak,physical))/3,
    other:has(resist,elemental)+2*has(immune,elemental)-has(weak,elemental),
    shielded:damageTypes.filter(t=>has(resist+' '+immune,[t.toLowerCase()])).length,
    magic:/magic resistance/i.test(said),resistances:uses(/^legendary resistance/i),
    regeneration:Math.min(9999,Number(/regains? (\d{1,5})(?: \([^)]*\))? hit points? (?:at the (?:start|end) of|each|every)/i.exec(said)?.[1]??0)),
    conditions:conditionNames.filter(c=>c!=='Invisible'&&new RegExp('\\b'+c+'\\b','i').test(caused)),
    reactions:list(m.reactions).some(e=>e.name||e.text),pack:/pack tactics/i.test(said),burst:/death (?:burst|throes)/i.test(said),
    flies:list(m.speeds).some(x=>/^(?:fly|hover)/i.test(word(x.mode))&&!!number(x.feet,0,9999))}
}
/** The shares were chosen on the SRD monsters. Resistances fade because high levels bring more ways around them. */
export function place(f:Facts,b:Bench){
  const {table}=b,o=f.offence
  const fade=f.hp===undefined?1:1-Math.min(1,positionOf(table.hp,f.hp)/last)*0.8
  const guard=Math.max(0.4,1+fade*(0.8*f.physical+0.02*f.other)),will=1+(f.magic?0.05:0)+0.03*f.resistances
  const tough=f.hp===undefined?undefined:(f.hp+3*f.regeneration)*guard*will
  const typicalAc=tough===undefined?undefined:valueAt(table.ac,positionOf(table.hp,tough))
  const effective=tough===undefined?undefined:tough*(f.ac===undefined?1:0.65/chance(typicalAc!-f.ac))
  const defence=effective===undefined?undefined:positionOf(table.hp,effective)
  const known=o.damage>0||(o.any&&!o.unread.length),level=positionOf(table.damage,o.damage)
  const over=o.attack!==undefined?o.attack-valueAt(table.attack,level):o.dc!==undefined?o.dc-valueAt(table.dc,level):0
  const strength=known?positionOf(table.damage,o.damage*chance(over)/0.65):undefined
  return {defence,offence:strength,guard,will,effective,typicalAc,over}
}
export const flags=(f:Facts)=>[f.conditions.length?1:0,f.reactions?1:0,f.pack?1:0,f.burst?1:0]
/** Both sides count about equally. With one side missing, the other stands alone. */
export function score(f:Facts,b:Bench){
  const at=place(f,b),{fit}=b,extra=flags(f),weights=[fit.conditions,fit.reactions,fit.pack,fit.burst]
  const both=at.defence!==undefined&&at.offence!==undefined
  const sides=both?fit.base+fit.defence*at.defence!+fit.offence*at.offence!:at.defence??at.offence
  return {...at,both,total:sides===undefined?undefined:inside(sides+total(extra.map((x,i)=>x*weights[i])))}
}
/** Half the width of the range, in steps. Wider at high ratings, where the SRD has few monsters to compare with. It holds
 * the printed rating of about 9 in 10 SRD monsters when each is left out of the yardstick.
 * Homebrew that is lopsided or only partly read has no such proof, so it gets more room. */
export function range(s:ReturnType<typeof score>,f:Facts){
  const apart=s.both?Math.abs(s.defence!-s.offence!):0
  const room=0.2+0.02*s.total!+Math.max(0,apart-3)*0.3+(s.both?0:3)+Math.min(2,f.offence.unread.length)+(f.ac===undefined?0.5:0)
  return [Math.round(inside(s.total!-room)),Math.round(inside(s.total!+room))]
}

// ---- In words
const whole=(n:number)=>String(Math.round(n))
const signed=(n:number)=>(n<0?'-':'+')+Math.abs(n)
const steps=(n:number)=>(n<0?'-':'+')+Math.abs(n).toFixed(1)+' CR'
const listed=(all:string[])=>all.length<2?all.join(''):all.slice(0,-1).join(', ')+' and '+all.at(-1)
const against=(value:number,typical:number)=>{
  const d=value-Math.round(typical)
  return d?Math.abs(d)+(d>0?' above':' below')+' the '+Math.round(typical)+' that is typical':'typical'
}
function typicalAt(at:number):Typical{
  const pick=(key:keyof Typical)=>Math.round(valueAt(bench.table[key],at))
  return {ac:pick('ac'),hp:pick('hp'),attack:pick('attack'),dc:pick('dc'),damage:pick('damage')}
}
export function typicalFor(cr:string):Typical|undefined{
  const at=challenges.indexOf(cr)
  return at<0?undefined:typicalAt(at)
}
function defenceSteps(f:Facts,s:ReturnType<typeof score>):Step[]{
  if(f.hp===undefined)return [{label:'Hit points',value:'unknown',note:'Enter hit points above 0. Until then the estimate looks at the damage alone.'}]
  const out=[{label:'Hit points',value:whole(f.hp),note:'On their own closest to SRD monsters of CR '+crAt(positionOf(bench.table.hp,f.hp))+'.'}]
  if(f.ac===undefined)out.push({label:'Armor Class',value:'unknown',note:'Treated as typical until it is entered.'})
  else out.push({label:'Armor Class',value:String(f.ac),note:(f.ac===Math.round(s.typicalAc!)?'Typical':capital(against(f.ac,s.typicalAc!)))+' for this many hit points.'})
  if(Math.abs(s.effective!/f.hp-1)>0.02)out.push({label:'Hit points in practice',value:'about '+whole(s.effective!),
    note:'After Armor Class, resistances, healing and saving throw traits. This decides the defence rating.'})
  return out
}
const times=(rounds:number)=>rounds>2.95?'Used every round.':'Used in about '+(rounds<1.05?'1':rounds.toFixed(1).replace('.0',''))+' of the first 3 rounds.'
function offenceSteps(f:Facts,s:ReturnType<typeof score>):Step[]{
  const o=f.offence,out:Step[]=[]
  if(s.offence===undefined)return [{label:'Damage',value:'unknown',note:'No damage could be read yet, so the estimate looks at the defence alone.'}]
  const lines=(rounds:Rounds,label:string)=>{for(const u of rounds.used)out.push({label,value:whole(u.option.damage)+' damage',note:u.option.label+'. '+times(u.rounds)})}
  lines(o.action,'Action')
  lines(o.bonus,'Bonus action')
  if(o.legendary.length)out.push({label:'Legendary actions',value:whole(total(o.legendary.map(l=>l.damage)))+' damage',
    note:listed([...new Set(o.legendary.map(l=>l.label))].map(n=>{const k=o.legendary.filter(l=>l.label===n).length;return n+(k>1?' × '+k:'')}))+' between turns, with '+o.uses+' uses each round.'})
  if(o.aura)out.push({label:'Damage from traits',value:whole(o.aura)+' damage',note:'Assumes one creature is close enough each round.'})
  out.push({label:'Damage each round',value:'about '+whole(o.damage),
    note:o.damage?'Average of the best three rounds if every attack hits. An area is counted as two targets, one of which saves.':'No action deals damage.'})
  const bonus=o.attack!==undefined
  if(o.damage&&(bonus||o.dc!==undefined))out.push({label:bonus?'Attack bonus':'Save DC',value:bonus?signed(o.attack!):String(o.dc),
    note:Math.round(s.over)?Math.abs(Math.round(s.over))+(s.over>0?' above':' below')+' what is typical for this damage.':'Typical for this damage.'})
  return out
}
const capital=(s:string)=>s.charAt(0).toUpperCase()+s.slice(1)
function adjustmentSteps(m:Monster,f:Facts,s:ReturnType<typeof score>):Step[]{
  const out:Step[]=[],o=f.offence,{fit}=bench
  if(f.hp!==undefined){
    const percent=Math.round((s.guard-1)*100)
    if(f.physical||f.other)out.push({label:'Resistances, immunities and vulnerabilities',value:percent?(percent>0?'+':'')+percent+'% hit points':'almost nothing',
      note:f.physical>0?'Bludgeoning, Piercing and Slashing matter most. The effect fades at higher ratings, where characters have more ways around it.':
        'A few special damage types hardly change the rating of SRD monsters.'})
    if(f.regeneration)out.push({label:'Regeneration',value:'+'+3*f.regeneration+' hit points',note:'Three rounds of healing. Worth less if the characters know how to stop it.'})
    if(f.resistances)out.push({label:'Legendary Resistance',value:'+'+3*f.resistances+'% hit points',note:'It mostly protects against being taken out by one spell.'})
    if(f.magic)out.push({label:'Magic Resistance',value:'+5% hit points',note:'SRD monsters with this trait are only slightly weaker elsewhere.'})
  }
  if(o.legendary.length&&o.damage)out.push({label:'Legendary actions',value:Math.round(100*total(o.legendary.map(l=>l.damage))/o.damage)+'% of the damage',
    note:'Already part of the damage each round.'})
  if(f.conditions.length)out.push({label:'Conditions it causes',value:steps(fit.conditions),note:listed(f.conditions)+'. '+
    (f.conditions.some(c=>/Paraly|Stun|Uncon|Petri/.test(c))?'Losing whole turns can hurt a party far more than this number shows.':'How much this matters depends on the party.')})
  if(f.reactions)out.push({label:'Reactions',value:steps(fit.reactions),note:'SRD monsters with a reaction are rated a little higher than their numbers alone. Its damage is not counted.'})
  if(f.pack)out.push({label:'Pack Tactics',value:steps(fit.pack),note:'It hits more often beside an ally.'})
  if(f.burst)out.push({label:'Harm when it dies',value:steps(fit.burst),note:'Based on only a handful of SRD monsters.'})
  if(f.flies)out.push({label:'Flight',value:'no change',note:'Flying SRD monsters are not rated differently. It is much harder for a party without ranged attacks.'})
  if(o.quietSpells.length)out.push({label:'Spells that control',value:'not counted',note:listed(o.quietSpells.slice(0,5))+' can decide a fight, and this estimate cannot weigh them.'})
  if(list(m.lairActions).length)out.push({label:'Lair actions',value:'not counted',note:'Expect a harder fight in the lair.'})
  out.push({label:'Where this comes from',value:'a comparison',
    note:'The free rules have no table for building monsters, so this compares yours with the 330 monsters of SRD 5.2.1. Take it as a starting point and test it at the table.'})
  return out
}
/** Hit points of a level 1 to 20 character with a d6 Hit Die, Constitution 14 and average rolls. */
const frail=(level:number)=>8+6*(level-1)
function warnings(m:Monster,f:Facts,s:ReturnType<typeof score>):string[]{
  const out:string[]=[],o=f.offence,at=s.total!,cr=crAt(at),t=typicalAt(at),level=Math.max(1,Math.min(20,Math.round(inside(at))-3))
  const written=number(m.hp,-1e6,1e6)
  if(written!==undefined&&written<=0)out.push('Hit points must be above 0.')
  if(!s.both)out.push(s.offence===undefined?'No damage was found, so this only looks at how hard it is to defeat.':'Hit points are missing, so this only looks at the damage.')
  const apart=s.both?s.offence!-s.defence!:0
  if(apart>=5)out.push('It hits like CR '+crAt(s.offence!)+' but holds out like CR '+crAt(s.defence!)+'. The fight may be over in a round or two, for either side.')
  if(apart<=-5)out.push('It holds out like CR '+crAt(s.defence!)+' but hits like CR '+crAt(s.offence!)+'. The fight may be long without much danger.')
  if(o.worst>=frail(level))out.push('One hit deals about '+whole(o.worst)+' damage. That can drop a level '+level+' character with few hit points ('+frail(level)+') from full health.')
  if(o.dc!==undefined&&o.dc-t.dc>=4)out.push('Save DC '+o.dc+' is '+against(o.dc,t.dc)+' at CR '+cr+'. Characters may fail most of the time.')
  if(o.attack!==undefined&&o.attack-t.attack>=4)out.push('Attack bonus '+signed(o.attack)+' is '+against(o.attack,t.attack)+' at CR '+cr+'. Armor will hardly help.')
  if(f.ac!==undefined&&f.ac-t.ac>=5)out.push('Armor Class '+f.ac+' is '+against(f.ac,t.ac)+' at CR '+cr+'. Missing again and again can be frustrating.')
  if(f.shielded>=9)out.push('It resists or ignores '+f.shielded+' of the 13 damage types. Some characters may be unable to hurt it much.')
  if(inside(at)>=13&&!o.uses)out.push('It has no legendary actions. If it fights alone, a whole party acts between its turns, and it may feel weaker than CR '+cr+'.')
  if((s.defence??0)>last+0.5||(s.offence??0)>last+0.5)out.push('Some numbers are beyond every SRD monster, so nothing there can be compared.')
  const stated=challenges.indexOf(word(m.cr))
  if(stated>=0&&Math.abs(stated-Math.round(at))>=3)out.push('The stated CR '+m.cr+' is far from this estimate. The numbers look more like CR '+cr+'.')
  if(o.unread.length)out.push('Some parts could not be read and are not counted. The real danger may be different.')
  return out
}
/** Undefined while hit points and actions are both missing. */
export function estimate(m:Monster):Estimate|undefined{
  if(!m||typeof m!=='object')return
  const f=facts(m),s=score(f,bench)
  if(s.total===undefined)return
  const [low,high]=range(s,f),o=f.offence,cr=crAt(s.total)
  return {cr,low:challenges[low],high:challenges[high],
    defence:{cr:s.defence===undefined?cr:crAt(s.defence),ac:f.ac,hp:f.hp,effectiveHp:s.effective===undefined?undefined:Math.round(s.effective),steps:defenceSteps(f,s)},
    offence:{cr:s.offence===undefined?cr:crAt(s.offence),damage:s.offence===undefined?undefined:Math.round(o.damage),attack:o.attack,dc:o.dc,steps:offenceSteps(f,s)},
    adjustments:adjustmentSteps(m,f,s),warnings:warnings(m,f,s),typical:typicalAt(s.total),
    ...(challenges.includes(word(m.cr))?{stated:m.cr}:{}),unread:o.unread}
}
