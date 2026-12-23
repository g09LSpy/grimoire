import type {Entry,Monster} from './schema.ts'
import {modifier,signed} from './calc.ts'
import {clean,tidy} from './text.ts'
import {keep,notableSaves,renderMonster} from './monster-text.ts'
import {bare,cleanText,titled} from './paste-clean.ts'
import {apply,creatureOf,creatureStart,isCreature,labelled,labelOnly,readTable,splitLabels,startsTable,tableCells,type Key} from './paste-stats.ts'
import {entryOf,flow,splitEntries,startAt} from './paste-entries.ts'

export type Pasted={title:string,brew:Monster,
  /** Remarks for the DM in plain words. */ notes:string[],
  /** Lines that could not be placed. They are also kept in `brew.extra`. */ unread:string[]}
export const longest=60000

// ---- Headings
type Section='traits'|'actions'|'bonusActions'|'reactions'|'legendaryActions'|'lairActions'
const sections:Record<string,Section>={TRAITS:'traits',TRAIT:'traits',SPECIALTRAITS:'traits',SPECIALABILITIES:'traits',FEATURES:'traits',
  ACTIONS:'actions',BONUSACTIONS:'bonusActions',REACTIONS:'reactions',LEGENDARYACTIONS:'legendaryActions',LAIRACTIONS:'lairActions'}
// These have no place of their own in a monster and are kept word for word.
const others=['MYTHICACTIONS','VILLAINACTIONS','REGIONALEFFECTS','DESCRIPTION','LAIR','TACTICS','LOOT','TREASURE','LORE']
type Heading={list?:Section,title:string}
function heading(line:string):Heading|undefined{
  const marked=/^#{1,6} *(.+?) *#*$/.exec(line),text=bare(marked?.[1]??line).replace(/[:.]$/,'')
  // PDF copies print small capitals as "A CTIONS" and "L EGENDARY A CTIONS".
  const key=text.length<60?text.replace(/[^A-Za-z]/g,'').toUpperCase():''
  if(!marked&&(!/^[A-Z]/.test(text)||/\.$/.test(line)))return
  if(Object.hasOwn(sections,key))return {list:sections[key],title:text}
  if(marked||others.includes(key))return {title:titled(text)}
}
const headed=/^(Bonus Actions|Lair Actions|Legendary Actions|Reactions|Actions|Traits) (?=(?:["'\p{Lu}][\p{L}\d'’-]*(?: [\p{L}\d'’-]+){0,6}(?: \([^()]{1,40}\))?\. ["\p{Lu}]|Legendary Action Uses|(?:The|This) [^.]{2,40}? can take|On initiative))/iu

// ---- Text copied as one long line
const flatHead=/(?<!Bonus|Lair|Legendary) (?=(?:Bonus Actions|Lair Actions|Legendary Actions|Reactions|Actions|Traits) (?:[A-Z][\w'-]*(?: [\w'-]+){0,6}(?: \([^()]{1,40}\))?\. [A-Z]|Legendary Action Uses|The [\w' -]{2,40} can take|On initiative))/g
const flatEntry=/(?<=[.!)] )(?=[A-Z][\w'-]*(?: (?:[A-Z][\w'-]*|of|the|and|in|to|with|for)){0,6}(?: \([^()]{1,40}\))?\. (?:The|Th[ei]se?|If|When|While|Each|Any|As|At|Melee|Ranged|Once|Whenever|Trigger:|[A-Z][a-z]+ Saving Throw))/g
const isFlat=(s:string)=>s.length>300&&/\b(?:AC|Armor Class):? \d/.test(s)&&/ A(?:ctions|CTIONS) /.test(s)
const unfold=(line:string)=>isFlat(line)?line.replace(flatHead,'\n').replace(flatEntry,'\n').split('\n').map(s=>s.trim()):[line]

// ---- Page numbers and running heads
const running=/^(?:\d{1,4} )?(?:System Reference Document\b.*|.*\bSRD ?5\.\d.*|Chapter \d+\b[^.]*|Monster Manual|Page \d+.*|Appendix [A-Z]\b[^.]*|©.*|https?:\/\/\S+)(?: \d{1,4})?$/i
const cellLike=/^(?:str|dex|con|int|wis|cha|mod|save|score|strength|dexterity|constitution|intelligence|wisdom|charisma|\(?[+-]\d+\)?|\d{1,2}|\d{1,2} ?\([+-]\d+\))$/i
const plainHead=(s:string)=>s.length<60&&!/[.,;:!?|()+]|Perception \d/.test(s)&&!/^(?:AC|DC|HP|CR|XP|PB|Level|Hit Points|Speed|Challenge|Initiative|Armor)\b/i.test(s)&&
  !tableCells(s)&&!labelled(s)&&s.split(' ').every(w=>/^(?:[\p{Lu}\d&—"'-]|of|the|and|in|to|a|an|for)/u.test(w))
// A value that is cut off after one of these words goes on with a number.
const cutOff=/(?:perception|fly|swim|climb|burrow|telepathy|darkvision|blindsight|tremorsense|truesight|\b(?:of|to|and|or|for|within|by)|[+(,;-])$/i
function dropRunning(lines:string[]){
  const kept:string[]=[],dropped:string[]=[],count=new Map<string,number>()
  const base=(s:string)=>s.replace(/^\d{1,4} | \d{1,4}$/g,'')
  for(const l of lines)count.set(base(l),(count.get(base(l))??0)+1)
  const near=(i:number,step:number)=>{for(let j=i+step,n=0;n<4;j+=step,n++)if(lines[j])return lines[j];return ''}
  let stats=false,inside=false
  lines.forEach((l,i)=>{
    const s=bare(l),digit=/^-? ?\d{1,4} ?-?$/.test(s)&&(inside||!cutOff.test(bare(near(i,-1))))&&!cellLike.test(near(i,-1))&&!cellLike.test(near(i,1))
    if(labelled(l)?.key==='ac')stats=true
    if(heading(l)?.list)inside=true
    // A title that comes back, or that stands beside a page number, in the middle of the block.
    const again=stats&&s&&!heading(l)&&plainHead(s)&&!(isCreature(near(i,1))&&!/\d$/.test(s))&&(count.get(base(l))!>1||/^\d{1,4} \D+$|^\D+ \d{1,4}$/.test(s)&&/ /.test(base(s)))
    if(l&&!/^#/.test(l)&&(digit||s.length<100&&running.test(s)||again))dropped.push(s)
    else kept.push(l)
  })
  return {kept,dropped}
}

// ---- One block out of the text
/** D&D Beyond copies "Armor Class" and its value as two lines. */
function pairLabels(lines:string[]){
  const out:string[]=[]
  for(let i=0;i<lines.length;i++){
    const only=labelOnly.test(bare(lines[i]))
    let j=i+1
    while(only&&j<lines.length&&!lines[j])j++
    const both=bare(lines[i])+' '+bare(lines[j]??'')
    if(only&&lines[j]&&!labelOnly.test(bare(lines[j]))&&labelled(both)){out.push(both);i=j}
    else out.push(lines[i])
  }
  return out
}
const settled=(lines:string[],i:number)=>{const s=lines.slice(Math.max(0,i-1),i)[0];return !s||!/^#/.test(s)&&/[.!?)]$/.test(bare(s))||isCreature(s)||!!labelled(s)||!!heading(s)}
/** Index of the line where a second stat block starts, or -1. */
function secondBlock(lines:string[]){
  const armour:number[]=[]
  for(let i=0;i<lines.length;i++)if(labelled(lines[i])?.key==='ac'&&settled(lines,i)&&
    lines.slice(i,i+8).some(l=>splitLabels(l).some(x=>labelled(x)?.key==='hp')))armour.push(i)
  const next=armour.find((n,k)=>k>0&&n>armour[0]+4)
  if(next===undefined)return -1
  let at=next
  const back=()=>{let j=at-1;while(j>armour[0]&&!lines[j])j--;return j}
  if(isCreature(lines[back()]))at=back()
  const title=back(),name=bare(lines[title])
  if(title>armour[0]&&name.length<80&&!/[.;,:)]$/.test(name))at=title
  return at
}
/** Whether every line is a whole paragraph. In wrapped text most of the longest lines stop in the middle of a sentence. */
function unwrapped(lines:string[]){
  const wide=lines.filter(l=>l.length>90)
  return lines.some(l=>l.length>110)&&(lines.some(l=>l.length>200)||wide.filter(l=>!/[.!?:)_*|]$/.test(l)).length<=wide.length*.2)
}
type Part=Heading&{lines:string[]}

function readBlock(lines:string[],m:Monster){
  const unread:string[]=[],before:string[]=[],free:string[]=[],parts:Part[]=[]
  const fields:{key:Key,label:string,value:string}[]=[]
  const width=lines.reduce((n,l)=>Math.max(n,l.length),0)
  let creature='',last='',part:Part|undefined,stats=false,gap=false
  const queue=[...lines].reverse()
  const open=()=>fields.at(-1)
  const wants=(line:string,above:string)=>{
    const f=open()
    if(!f||f.value.length>2000||f.key==='cr'&&!/\([^()]*$/.test(f.value))return false
    if(/\([^()]*$/.test(f.value)||/[,;]$/.test(f.value))return true
    if(gap)return false
    return /^[a-z(+]|^-\d|^\d+ (?:ft|feet|miles?)\b/.test(line)||cutOff.test(f.value)||above.length>.75*width&&!startAt([line,queue.at(-1)??''],0)||f.key==='languages'&&!/[.]$/.test(line)&&line.length<120||/\b(?:and|or|from|by|with|in|of|to|Passive|the|can't|its)$/i.test(f.value)||
      /^(?:skills|saves|resistances|immunities|conditions|vulnerabilities|senses|gear|speed)$/.test(f.key)&&/^[A-Z][\w ]*(?:[,;]| [+-]?\d)|^[+-]\d/.test(line)
  }
  while(queue.length){
    const line=queue.pop()!,above=last
    last=line
    if(!line){gap=true;part?.lines.push('');if(!stats&&!part)before.push('');continue}
    const lead=headed.exec(line),head=lead?{list:sections[lead[1].replace(' ','').toUpperCase()],title:lead[1]}:heading(line)
    const title=head&&!head.list&&!stats
    if(head&&!title&&(stats||head.list)){
      parts.push(part={...head,lines:[]})
      if(lead)queue.push(line.slice(lead[0].length))
      gap=false
      continue
    }
    const previous=part?.lines.findLast(Boolean)??'',quiet=!previous||gap||/[.!?)]$/.test(bare(previous))||!!open()&&!part
    // A bracket that is still open belongs to the value above.
    if(!part&&stats&&(open()?.value.length??999)<400&&/\([^()]*$/.test(open()!.value)&&!startsTable(line)){open()!.value+=' '+bare(line);continue}
    // Inside a section only a line that is nothing but a value counts, so that sentences stay whole.
    if(!part||quiet&&line.length<200){
      const pieces=labelled(line)?splitLabels(bare(line)):part?[line]:splitLabels(line)
      if(pieces.length>1){queue.push(...pieces.reverse());continue}
      const field=labelled(line)
      if(field&&(!part||!/[.!?]$/.test(line)&&!startAt([line],0))&&(field.key!=='languages'&&field.key!=='gear'||stats)){
        const cr=field.key==='cr'?/^([\d/.⅛¼½]+(?: ?\([^()]*\)| ?[\d,]+ XP|(?=\S* ))?(?:[ ,]*PB:? \+\d)?) +(?=[A-Z])(.+)$/.exec(field.value):null
        if(cr){field.value=cr[1];queue.push(cr[2])}
        fields.push(field)
        stats=true;gap=false
        continue
      }
      if(startsTable(line)&&!m.scores){
        const taken=[line]
        for(let blank=0;queue.length&&blank<4;){
          const next=queue.at(-1)!,split=splitLabels(next)
          if(split.length>1&&tableCells(split[0])){queue.pop();queue.push(...split.reverse());continue}
          if(next&&!tableCells(next))break
          blank=next?0:blank+1
          taken.push(queue.pop()!)
        }
        const good=readTable(taken.flatMap(l=>tableCells(l)??[]),m)
        if(!good)unread.push(...taken.filter(l=>/\d/.test(l)))
        if(good||taken.length>1){stats=true;gap=false;continue}
        unread.pop()
      }
    }
    if(part){part.lines.push(line);gap=false;continue}
    if(!creature&&isCreature(line)){
      const next=queue.at(-1)??'',whole=!/,/.test(line.replace(/\([^()]*\)/g,''))||/,$|\([^()]*$|\b(?:any|chaotic|lawful|neutral|typically)$/i.test(bare(line))
      const joined=whole&&next&&next.length<60&&!labelled(next)&&!startsTable(next)&&!heading(next)&&(/[,(]|[a-z]$/.test(line))?bare(line)+' '+bare(next):''
      const read=joined&&/, ?[a-z -]+(?:\([^()]*\))?$/i.test(joined)?creatureOf(joined):undefined
      if(read?.alignment)queue.pop()
      const found=read?.alignment?read:creatureOf(line)
      if(found){creature=line;Object.assign(m,found);gap=false;continue}
    }
    if(stats&&wants(line,above)){open()!.value+=' '+bare(line);gap=false;continue}
    if(stats&&(fields.some(f=>f.key==='hp'||f.key==='ac')||fields.length>2)&&startAt([line,queue.at(-1)??''],0)){
      parts.push(part={list:'traits',title:'Traits',lines:[line]})
      gap=false
      continue
    }
    if(gap&&(stats||creature)&&free.length)free.push('')
    ;(stats||creature?free:before).push(line)
    gap=false
  }
  return {unread,before,free,parts,fields,creature}
}

// ---- Nothing may vanish
const words=(s:string)=>s.replace(/[¼½⅛]/g,c=>({'¼':'1/4','½':'1/2','⅛':'1/8'})[c]!).replace(/(\d),(?=\d{3})/g,'$1').toLowerCase().match(/[\p{L}\p{N}]+/gu)??[]
// Words that belong to the printed form of a stat block and not to this monster.
const form=new Set(words(`armor armour class hit points hp ac speed walk walking str dex con int wis cha strength dexterity constitution intelligence wisdom
  charisma mod mods modifier modifiers save saves saving throw throws score scores ability abilities damage condition immunity immunities resistance
  resistances vulnerability vulnerabilities skill skills sense senses gear language languages challenge rating cr xp pb proficiency bonus initiative
  weapon spell attack to one target feet foot ft none and or of from by trait traits action actions special features recharges a an must make taking on failed half as much
  successful swarm`))
function lost(lines:string[],m:Monster,title:string,unread:string[]){
  const have=new Set(words(title+' '+renderMonster(m)+' '+unread.join(' ')+' '+(m.senses??[]).map(s=>s.name).join(' ')))
  const gone=(s:string)=>words(s).some(w=>!form.has(w)&&!have.has(w)&&!have.has(w.replace(/s$/,'')))
  return lines.filter(l=>!heading(l)?.list&&gone(l)).flatMap(l=>l.length<300?[l]:l.split(/(?<=[.!?]) /).filter(gone)).map(bare)
}
const count=(n:number,word:string)=>n===1?'one '+word:n+' '+word+'s'

export function pasteMonster(text:string):Pasted{
  if(typeof text!=='string'||!text.trim())throw Error('Paste the text of a stat block first.')
  if(text.length>longest)throw Error('This is too long for one stat block (at most 60,000 characters). Paste one monster at a time.')
  const m:Monster={schema:1,type:'monster'},notes:string[]=[]
  const source=pairLabels(cleanText(text).flatMap(unfold)),{kept,dropped}=dropRunning(source)
  const cut=secondBlock(kept),lines=cut<0?kept:kept.slice(0,cut),rest=cut<0?[]:kept.slice(cut)
  const all=lines.join('\n'),long=unwrapped(lines)
  const older=/(?:Weapon|Spell) Attack[_*]*: ?[_*]*[+-]/.test(all)||
    /\bChallenge(?: Rating)?[_*]*:? [\d⅛¼½]|Damage (?:Resistances|Immunities)|Condition Immunities|Armou?r Class/i.test(all)&&
    !/Attack Roll[_*]*:|Saving Throw[_*]*: ?[_*]*DC|PB \+/.test(all)
  const {unread,before,free,parts,fields,creature}=readBlock(lines,m)

  // The name is the line above the size and type, or else the first line.
  let title=''
  const nameAt=creature?before.findLastIndex(Boolean):before.findIndex(Boolean)
  const candidate=nameAt<0?'':bare(before[nameAt].replace(/^#+ */,''))
  if(candidate&&candidate.length<=80&&!/[.;,:]$/.test(candidate)){
    title=candidate
    before.splice(nameAt,1)
  }
  // All on one line, as in "Bog Hag Medium Fey, Chaotic Evil".
  if(!creature){
    const at=creatureStart.exec(title.slice(0,300))
    const kind=at&&at.index>1?creatureOf(title.slice(at.index)):undefined
    if(kind){Object.assign(m,kind);title=title.slice(0,at!.index).trim()}
  }
  if(title&&title===title.toUpperCase())title=titled(title)

  const seen=new Map<Key,string>()
  for(const {key,label,value} of fields){
    if(seen.has(key)&&!/immun|resist|vulner/i.test(label)){
      if(seen.get(key)!==value)unread.push(label+' '+value)
    }else if(!apply(m,key,label,value))unread.push(label+' '+value)
    seen.set(key,value)
  }
  if(m.saves)m.saves=notableSaves(m.saves,m.scores)

  let linked=0
  for(const {list,title:name,lines:body} of parts){
    if(!list){
      const text=flow(body,long)
      if(text)keep(m,name,text)
      else unread.push(name)
      continue
    }
    const {intro,found}=splitEntries(body,long),entries:Entry[]=[]
    const opening=flow(intro,long)
    if(opening&&list==='legendaryActions'){
      const uses=/Legendary Action Uses: (\d+)(?: \((\d+) in Lair\))?\.? ?/i.exec(bare(opening)),can=/can take (\d+|one|two|three|four|five) legendary action/i.exec(opening)
      const number=can&&(Number(can[1])||['one','two','three','four','five'].indexOf(can[1].toLowerCase())+1)
      if(uses)m.legendary={uses:Number(uses[1]),...(uses[2]?{lairUses:Number(uses[2])}:{}),
        text:(bare(opening).slice(0,uses.index)+bare(opening).slice(uses.index+uses[0].length)).trim()}
      else m.legendary={...(number?{uses:number}:{}),text:opening}
    }else if(opening&&list==='lairActions'){
      entries.push(entryOf('Lair Actions',intro,older,long).entry)
    }else if(opening)unread.push(...intro.filter(Boolean).map(bare))
    for(const x of found){
      const {entry,linked:added}=entryOf(x.name,x.lines,older,long)
      entries.push(entry)
      if(added)linked++
    }
    m[list]=[...(m[list]??[]),...entries]
  }
  const evidence=Number(m.scores?Object.keys(m.scores).length>2:0)+[m.ac,m.hp,m.cr,m.creature,m.speeds].filter(x=>x!==undefined).length+(m.actions?.length?1:0)
  if(evidence<2||m.ac===undefined&&m.hp===undefined&&!m.scores)
    throw Error('This does not look like a stat block. Copy the whole block, from the name to the last action.')

  for(let i=free.length-1;i>=0;i--){
    const own=/^([A-Z][A-Za-z ]{2,24}): (?=\S)(.+)$/.exec(bare(free[i]))
    if(own){keep(m,own[1],own[2]);free.splice(i,1)}
  }
  m.text=tidy([flow(before.map(l=>l.replace(/^#+ */,'')),long),flow(free.filter(l=>/[.!?"]$/.test(l)||l.length>60||!l),long)].filter(Boolean).join('\n\n'))
  unread.push(...free.filter(l=>l&&!(/[.!?"]$/.test(l)||l.length>60)).map(bare),...dropped)
  if(!title){
    title='Unnamed monster'
    notes.push('No name was found. Give the monster a name.')
  }
  if(older){
    if(m.initiative===undefined&&m.scores?.DEX!==undefined){
      m.initiative=modifier(m.scores.DEX)
      notes.push('Written in the 2014 layout. Initiative was worked out from Dexterity.')
    }else notes.push('Written in the 2014 layout.')
    if(linked)notes.push('The saving throw of '+count(linked,'entry').replace('entrys','entries')+' was filled in from its text. The older wording is kept beside it.')
  }
  const wrong=(m.extra??[]).flatMap(x=>/^Printed (\w{3}) modifier$/.exec(x.label)?.[1]??[])
  if(wrong.length)notes.push('The printed modifier does not fit the score of '+wrong.join(', ')+'. The scores were kept: '+
    wrong.map(k=>k+' '+m.scores![k as 'STR']+' gives '+signed(modifier(m.scores![k as 'STR']!))).join(', ')+'.')
  const missing=[m.creature?'':'size and type',m.ac===undefined?'Armor Class':'',m.hp===undefined?'hit points':'',m.speeds?'':'speed',
    m.scores&&Object.keys(m.scores).length===6?'':'ability scores',m.cr?'':'Challenge Rating',m.actions?.length?'':'actions'].filter(Boolean)
  if(missing.length)notes.push('Not found in the text: '+missing.join(', ')+'.')
  if(rest.length){
    const name=bare(rest.find(Boolean)!.replace(/^#+ */,''))
    notes.push('More than one stat block was pasted. Only the first was read; the text from “'+name.slice(0,60)+'” on is kept under Other details.')
    keep(m,'Second stat block',tidy(rest.map(l=>l.replace(/^#+ */,'')).join('\n')))
  }
  let brew=clean(m)
  unread.push(...lost(source,brew,title,unread))
  const leftover=[...new Set(unread.map(s=>s.trim()).filter(Boolean))]
  if(leftover.length){
    keep(m,'Could not be placed',leftover.map(l=>l.replace(/^#+ */,'')).join('\n'))
    notes.push(count(leftover.length,'line').replace(/^one/,'One')+' could not be placed. See Other details.')
    brew=clean(m)
  }
  return {title,brew,notes,unread:[...leftover,...rest.filter(Boolean)]}
}
