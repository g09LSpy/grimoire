// Reads the Markdown of a stat block, as the bestiary and homebrew entries hold it, into what a fight needs to know.
// It never throws: whatever cannot be read is left out, and the text itself stays on screen beside it.
import {abilityKeys,type Ability} from '../../homebrew/schema.ts'

export type Section='traits'|'actions'|'bonusActions'|'reactions'|'legendaryActions'|'lairActions'
/** One named entry of a stat block. `text` is its Markdown without the name. */
export type Power={name:string,section:Section,text:string,
  /** The least number on a d6 that brings it back. */ recharge?:number,
  /** Comes back after a rest only, so once per fight. */ rest?:boolean,
  uses?:{count:number,lair?:number},
  /** "can't take this action again until the start of its next turn" */ once?:boolean}
export type Stats={
  ac?:number,initiative?:number,hp?:number,hpFormula?:string,speed?:string,passive?:number,cr?:string,xp?:number,xpLair?:number,
  scores:Partial<Record<Ability,number>>,saves:Partial<Record<Ability,number>>,
  vulnerabilities?:string,resistances?:string,immunities?:string,
  powers:Power[],
  legendary?:{uses:number,lair?:number},
  /** Legendary Resistance per day. */ resist?:{count:number,lair?:number},
  /** `lasts`: at 0 Hit Points it only dies if it starts its turn without regenerating, like a troll. */
  regeneration?:{amount:number,text:string,lasts?:boolean},
  /** Traits and other entries that do something at the start or end of its turns, regeneration left out.
   * `text` is the sentence that says so. The whole entry is in `powers` under the same name. */
  turnly:{name:string,at:'start'|'end',text:string}[]
}

const sections:Record<string,Section>={traits:'traits',actions:'actions','bonus actions':'bonusActions',reactions:'reactions',
  'legendary actions':'legendaryActions','lair actions':'lairActions'}
/** "+12", "−5", "–5" or "11,500" at the start of a text. */
const number=(text?:string)=>{
  const found=/^\s*([+-]?)\s*(\d[\d,]{0,11})/.exec(text??'')
  return found?Number((found[1]==='-'?'-':'')+found[2].replaceAll(',','')):undefined
}
/** Leaves out what is not known, so that a missing number never looks like a zero. */
const known=<T extends object>(x:T)=>Object.fromEntries(Object.entries(x).filter(([,v])=>v!==undefined&&v!=='')) as T
const pair=<K extends string>(key:K,found:RegExpExecArray|null)=>
  found?{[key]:Number(found[1]),...(found[2]?{lair:Number(found[2])}:{})} as Record<K,number>&{lair?:number}:undefined

// ---- The named entries
const perDay=/(\d{1,3})\s*\/\s*Day\b(?:[^()]*?(\d{1,3})\s*\/\s*Day in Lair)?/i
const again=/\bRecharge\s+(\d)/i,afterRest=/\bRecharges? after\b/i
function readName(written:string){
  const usage:Pick<Power,'recharge'|'rest'|'uses'>={}
  const name=written.replace(/\s*\(([^()]*)\)/g,(whole,inside:string)=>{
    const uses=pair('count',perDay.exec(inside)),recharge=again.exec(inside),rest=afterRest.test(inside)
    if(uses)usage.uses=uses
    if(recharge)usage.recharge=Number(recharge[1])
    if(rest)usage.rest=true
    return uses||recharge||rest?'':whole
  })
  return {name:name.trim().replace(/[.:]$/,'').trim(),...usage}
}
const heading=/^#{1,6}\s+(.+?)[\s:#*]*$/
const opening=/^(?:_\*\*|\*\*_|\*{2,3})([^*]{1,200}?[.:]?)(?:\*\*_|_\*\*|\*{2,3})\s*(.*)$/
function readPowers(lines:string[]){
  const powers:Power[]=[]
  let section:Section|undefined='traits',current:Power|undefined
  for(const line of lines){
    const title=heading.exec(line)
    if(title){
      section=sections[title[1].replace(/[*_]/g,'').toLowerCase()]
      current=undefined
      continue
    }
    const found=section&&opening.exec(line)
    // A label such as **AC** has no full stop. The names of entries do.
    if(found&&/[.:]$/.test(found[1])){
      current={section:section!,text:found[2],...readName(found[1])}
      powers.push(current)
    }else if(current)current.text+='\n'+line
  }
  // One SRD dragon lost the heading of its actions. They always begin with Multiattack.
  if(!powers.some(p=>p.section==='actions')){
    const at=powers.findIndex(p=>p.section==='traits'&&p.name==='Multiattack')
    if(at>=0)for(const p of powers.slice(at))if(p.section==='traits')p.section='actions'
  }
  for(const p of powers){
    p.text=p.text.trim()
    if(p.section==='legendaryActions'&&/can['’]t take this action again until the start of/i.test(p.text))p.once=true
  }
  return powers
}

// ---- What happens on its own turns
// The start of "each of its turns" is often the turn of a victim. These words give that away.
const other=String.raw`(?:targets?|creatures?|enem(?:y|ies)|all(?:y|ies)|beasts?|humanoids?|undead|victims?)`
const others=new RegExp(String.raw`\b${other}\b`,'i')
const startsWithOther=new RegExp(String.raw`^(?:the|an?|any|each|every)\s+(?:[\w-]+\s+){0,2}${other}\b`,'i')
const named=/\b(start|end) of (?:each of )?(?:the )?([\w -]{1,40})['’]s? turns?\b/i
const its=/\b(?:(start|end) of (?:each of )?its turns?|(start|end)s? (?:or ends? )?its turn)\b/i
const sentences=(text:string)=>text.split(/\n+(?:[-*]\s+)?|(?<=[.!?])\s+/).map(s=>s.trim()).filter(Boolean)
function ownTurn(sentence:string,before:string):'start'|'end'|undefined{
  const byName=named.exec(sentence)
  if(byName&&!others.test(byName[2])&&!/\buntil the $/i.test(sentence.slice(0,byName.index)))return byName[1].toLowerCase() as 'start'|'end'
  const found=its.exec(sentence)
  if(!found)return
  const lead=sentence.slice(0,found.index)
  if(/\buntil (?:the |it )?$/i.test(lead)||others.test(lead))return
  // "It repeats the save": who "it" is stands at the beginning of the sentence before.
  if(/^it\b/i.test(sentence)&&startsWithOther.test(before))return
  // "At the start of each of its turns, the target takes ..."
  if(/^(?:at the )?$/i.test(lead)&&startsWithOther.test(sentence.slice(found.index).replace(/^[^,]*,\s*/,'')))return
  return (found[1]??found[2]).toLowerCase() as 'start'|'end'
}
const regains=/\bregains (\d{1,4})(?: \([^)]*\))? Hit Points?\b/i
function readTurns(powers:Power[]):Pick<Stats,'regeneration'|'turnly'>{
  const turnly:Stats['turnly']=[]
  let regeneration:Stats['regeneration']
  for(const p of powers){
    const all=sentences(p.text),bare=all.map(s=>s.replace(/^(?:_[^_\n]{1,60}:_\s*)+/,''))
    const own=all.map((text,i)=>({text,at:ownTurn(bare[i],bare[i-1]??'')})).filter(x=>x.at)
    const heals=own.find(x=>x.at==='start'&&regains.test(x.text))
    if(heals&&!regeneration){
      regeneration={amount:Number(regains.exec(heals.text)![1]),text:p.text,...(/dies only if it starts its turn with 0 Hit Points/i.test(p.text)?{lasts:true}:{})}
      continue
    }
    for(const x of own)turnly.push({name:p.name,at:x.at!,text:x.text.replace(/\*\*/g,'')})
  }
  return {...(regeneration?{regeneration}:{}),turnly}
}

// ---- The table of ability scores
function readTable(lines:string[],row:string):Partial<Record<Ability,number>>{
  const cells=(line:string)=>line.split('|').slice(1).map(c=>c.replace(/[*_]/g,'').trim())
  const table=lines.filter(l=>l.trimStart().startsWith('|')).map(cells)
  const values=table.find(c=>c[0]?.toLowerCase()===row),head=table.find(c=>c.some(x=>/^str\b/i.test(x)))
  if(!values||!head)return {}
  return known(Object.fromEntries(abilityKeys.map(k=>{
    const at=head.findIndex(x=>x.slice(0,3).toUpperCase()===k)
    return [k,at<0?undefined:number(values[at])]
  })))
}

function read(body:string):Stats{
  // A minus sign and an en dash both stand for a minus in front of a number.
  const lines=body.replace(/\r\n?/g,'\n').replace(/[−–](?=\s?\d)/g,'-').split('\n')
  const label=(...names:string[])=>{
    for(const line of lines){
      const found=/^\s*(?:[-*]\s+)?\*\*([^*]{1,40}?):?\*\*:?\s*(.*)$/.exec(line)
      if(found&&names.includes(found[1].toLowerCase()))return found[2].trim()
    }
  }
  const hp=label('hp','hit points'),cr=label('cr','challenge','challenge rating'),powers=readPowers(lines)
  const all=lines.join('\n')
  return {...known<Omit<Stats,'scores'|'saves'|'powers'|'turnly'>>({
    ac:number(label('ac','armor class')),initiative:number(label('initiative')),
    hp:number(hp),hpFormula:/\(\s*(\d*d\d+[^()]*?)\s*\)/i.exec(hp??'')?.[1],
    speed:label('speed'),passive:number(/Passive Perception\s+(\d+)/i.exec(label('senses')??'')?.[1]),
    cr:/^\d+(?:\/\d+)?/.exec(cr??'')?.[0],
    xp:number(/\bXP\s+(\d[\d,]*)/i.exec(cr??'')?.[1]??/(\d[\d,]*)\s+XP\b/i.exec(cr??'')?.[1]??label('xp')),xpLair:number(/(\d[\d,]*) in lair/i.exec(cr??'')?.[1]),
    vulnerabilities:label('vulnerabilities'),resistances:label('resistances'),immunities:label('immunities'),
    legendary:pair('uses',/Legendary Action Uses:\s*(\d{1,3})(?:\s*\((\d{1,3}) in Lair\))?/i.exec(all)),
    resist:powers.find(p=>/^Legendary Resistances?$/i.test(p.name)&&p.uses)?.uses
  }),scores:readTable(lines,'score'),saves:readTable(lines,'saving throw'),powers,...readTurns(powers)}
}

// The same stat block is asked for at every redraw. The oldest one gives way when the memory is full.
const memory=new Map<string,Stats>(),mostRemembered=200
/** Reads a stat block. The result is shared between callers, so do not change it. */
export function statsOf(body:string):Stats{
  const text=typeof body==='string'?body:''
  let stats=memory.get(text)
  if(!stats){
    stats=read(text)
    if(memory.size>=mostRemembered)memory.delete(memory.keys().next().value!)
    memory.set(text,stats)
  }
  return stats
}
