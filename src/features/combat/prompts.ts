// What the DM should not forget right now. Worked out from the fight each time, never stored.
import {combatant,everyone,hasLair,lairKey,legendaryUses,standing,usesOf,type Cast,type Combatant,type State} from './model.ts'
import type {Power,Stats} from './stats.ts'

export type Prompt=
  |{kind:'death',c:Combatant}
  |{kind:'lasts',c:Combatant,amount:number,text:string}
  |{kind:'check',c:Combatant,dc:number,more:number}
  |{kind:'recharge',c:Combatant,name:string,from:number}
  |{kind:'regeneration',c:Combatant,amount:number,text:string}
  |{kind:'turnly',c:Combatant,name:string,at:'start'|'end',text:string}
  |{kind:'save',c:Combatant,name:string}
  |{kind:'legendary',c:Combatant,left:number}

export function promptsOf(s:State,cast:Cast):Prompt[]{
  const {turn}=s.fight,out:Prompt[]=[],all=everyone(s,cast)
  // Damage can come on any turn, so these are not only for the one whose turn it is.
  for(const c of all)if(c.unit.checks?.length)out.push({kind:'check',c,dc:c.unit.checks[0],more:c.unit.checks.length-1})
  const c=turn&&turn!==lairKey?combatant(s,cast,turn):undefined
  const open=(what:string)=>!c?.unit.answered?.includes(what)
  if(c?.state==='dying'&&c.saves&&open('death'))out.push({kind:'death',c})
  if(c?.state==='dying'&&c.lasts)out.push({kind:'lasts',c,...c.stats!.regeneration!})
  if(c&&standing(c)&&c.stats){
    const {regeneration,powers,turnly}=c.stats
    if(regeneration&&c.hp<c.max&&open('regeneration'))out.push({kind:'regeneration',c,...regeneration})
    for(const p of powers)if(p.recharge&&c.unit.used?.[p.name]&&open(p.name))out.push({kind:'recharge',c,name:p.name,from:p.recharge})
    for(const t of turnly)out.push({kind:'turnly',c,...t})
  }
  if(c&&standing(c))for(const t of c.unit.timers??[])if(t.when==='save'&&open('save '+t.name))out.push({kind:'save',c,name:t.name})
  // Legendary actions are taken after the turn of somebody else.
  if(turn)for(const x of all){
    const left=legendaryUses(x,s.fight.lair)-(x.unit.legendary??0)
    if(x.key!==turn&&standing(x)&&left>0)out.push({kind:'legendary',c:x,left})
  }
  return out
}

export type Limited={name:string,count:number,recharge?:number,rest?:boolean}
const dayList=/^[-*]?\s*\*\*(\d{1,2})\/Day(?: Each)?:?\*\*:?(.+)$/gm
/** Spells that can be cast a few times a day, from the list in the Spellcasting entry. */
export function dailySpells(powers:Power[]):Limited[]{
  return powers.filter(p=>/spell/i.test(p.name)).flatMap(p=>[...p.text.matchAll(dayList)]
    .flatMap(([,n,names])=>[...names.matchAll(/_([^_]+)_/g)].map(m=>({name:m[1].trim(),count:Number(n)}))))
}
const known=new WeakMap<Stats,[Limited[],Limited[]]>()
/** Everything with a number of uses, legendary actions and resistances left out. */
export function limitedOf(stats:Stats|undefined,lair=false):Limited[]{
  if(!stats)return []
  let found=known.get(stats)
  const list=(inLair:boolean)=>[
    ...stats.powers.filter(p=>(p.recharge||p.rest||p.uses)&&!/^legendary resistance/i.test(p.name))
      .map(p=>({name:p.name,count:usesOf(p,inLair),...(p.recharge?{recharge:p.recharge}:{}),...(p.rest?{rest:true}:{})})),
    ...dailySpells(stats.powers)]
  if(!found)known.set(stats,found=[list(false),list(true)])
  return found[lair?1:0]
}
export const lairActions=(s:State,cast:Cast)=>s.foes.flatMap(f=>cast.stats(f).powers.filter(p=>p.section==='lairActions').map(p=>({...p,of:f.name})))
export {hasLair}
