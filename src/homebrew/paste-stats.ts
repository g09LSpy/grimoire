import {abilityKeys,conditionNames,creatureTypes,damageTypes,sizes,type Ability,type Monster,type Scores} from './schema.ts'
import {modifier,proficiency,signed} from './calc.ts'
import {ability,capital,commas,digits} from './text.ts'
import {keep,notableSaves,readAC,readCR,readCreature,readHP,readImmunities,readSenses,readSix,readSkills,readSpeeds} from './monster-text.ts'
import {bare,isSmall} from './paste-clean.ts'

// ---- Size, type and alignment
const size='(?:'+sizes.join('|')+')',types=creatureTypes.map(t=>t==='Monstrosity'?'Monstrosit(?:y|ies)':t+'s?').join('|')
export const creatureStart=new RegExp('\\b'+size+'(?:(?:,| or|/) ?(?:or )?'+size+')* (?:swarm of (?:'+size+' )?)?(?:'+types+')\\b','i')
const sized=new RegExp('^'+size+'\\b','i')
export const isCreature=(line:string)=>{
  const s=bare(line)
  return s.length<200&&sized.test(s)&&!/[.!?]$/.test(s)&&(creatureStart.test(s.slice(0,120))||/^[^,.:]{5,80}, (?:any |typically )?(?:lawful|chaotic|neutral|unaligned|good|evil)/i.test(s))
}
const caps=(s:string)=>s.replace(/[\p{L}\d']+/gu,w=>/^(?:of|or|and)$/i.test(w)?w.toLowerCase():w[0].toUpperCase()+(w===w.toUpperCase()?w.slice(1).toLowerCase():w.slice(1)))
export const creatureOf=(line:string)=>readCreature(caps(bare(line)))

// ---- Labelled values
export type Key='ac'|'initiative'|'hp'|'speed'|'saves'|'skills'|'vulnerabilities'|'resistances'|'immunities'|'conditions'|'gear'|
  'senses'|'languages'|'cr'|'pb'|'xp'
const names='(?:str|dex|con|int|wis|cha)'
const shapes:[Key,string,string][]=[
  ['ac','AC|Armou?r Class','(?=\\d)'],['initiative','Initiative','(?=[+-]? ?\\d)'],['hp','HP|Hit Points','(?=\\d)'],
  ['speed','Speed','(?=\\d|(?:walk|fly|swim|climb|burrow)\\w* \\d)'],['saves','Saving Throws?|Saves','(?='+names+')'],
  ['skills','Skills?','(?=[a-z][a-z ]{2,20} ?[+-] ?\\d)'],['vulnerabilities','(?:Damage )?Vulnerabilit(?:y|ies)','(?=[a-z])'],
  ['resistances','(?:Damage )?Resistances?','(?=[a-z])'],['conditions','Condition Immunit(?:y|ies)','(?=[a-z])'],
  ['immunities','(?:Damage )?Immunit(?:y|ies)','(?=[a-z])'],['gear','Gear','(?=[a-z\\d])'],
  ['senses','Senses','(?=blind|dark|trem|true|passive|-|—|none)'],['languages','Languages?','(?=[a-z—\\d-])'],
  ['cr','CR|Challenge(?: Rating)?','(?=[\\d⅛¼½])'],['pb','Proficiency Bonus|PB','(?=\\+ ?\\d)'],['xp','XP','(?=\\d)']
]
const readers=shapes.map(([key,label,value])=>({key,test:new RegExp('^((?:'+label+')\\b)[:.]? *'+value,'i')}))
export const labelOnly=new RegExp('^(?:'+shapes.map(s=>s[1]).join('|')+'):?$','i')
export function labelled(line:string):{key:Key,label:string,value:string}|undefined{
  const s=bare(line).replace(/^[-•] ?(?=[A-Z])/,'')
  if(!/^[A-Z]/.test(s))return
  for(const {key,test} of readers){
    const m=test.exec(s)
    if(m)return {key,label:m[1],value:s.slice(m[0].length)}
  }
}
// Several values on one line, as in "AC 17 Initiative +7 (17)". Labels keep their capital, so prose is left alone.
const inside=new RegExp(' (?=(?:(?:AC|Armou?r Class|HP|Hit Points|CR|Challenge(?: Rating)?|XP):? \\d|(?:Initiative|Proficiency Bonus):? [+-]\\d|'+
  'Speed:? \\d|(?:Saving Throws|SAVING THROWS):? '+names.replace(/\w\w\w/g,w=>w[0].toUpperCase()+w.slice(1))+'|Skills:? [A-Z][A-Za-z ]{2,20} [+-]\\d|'+
  '(?:STR|Str|Strength) (?:DEX|Dex|Dexterity|\\d)|(?:MOD|Mod) (?:SAVE|Save)|Senses:? (?:[Bb]lind|[Dd]ark|[Tt]rem|[Tt]rue|[Pp]assive)|'+
  '(?:Damage (?:Resist|Immun|Vulner)|Condition Immun)|(?<!Damage |Condition )(?:Resistances|Immunities|Vulnerabilities|Languages|Gear):? [A-Z—]))','g')
export const splitLabels=(line:string)=>/^\W*(?:XP|PB)\b/.test(line)?[line]:line.replace(/\((?:[^()]{0,80})\)/g,all=>all.replace(/ /g,'\u0001'))
  .replace(inside,'\n').replace(/\u0001/g,' ').split('\n')

const known=[...damageTypes,...conditionNames]
const listed=(s:string)=>commas(s).map(x=>x.replace(/^(?:and|or) /i,'')).map(x=>{
  const plain=known.find(k=>x.toLowerCase().startsWith(k.toLowerCase()))
  return plain?plain+x.slice(plain.length).replace(/^ damage$/i,''):capital(x)
})
/** "cold; bludgeoning, piercing, and slashing from nonmagical attacks" names each type, with the limit in brackets. */
function defences(text:string){
  return text.split(/; ?(?![^()]*\))/).flatMap(part=>{
    const m=/^([a-z, ]*?\b(?:bludgeoning|piercing|slashing)) (?!damage$)((?:damage )?(?:from|that|dealt|made|while|in|by)\b.*)$/i.exec(part.trim())
    const list=m?m[1].split(/,\s*(?:and |or )?| and | or /).map(s=>s.trim()).filter(Boolean):[]
    if(!m||list.length<2||!list.every(x=>damageTypes.includes(capital(x.toLowerCase()))))return listed(part)
    const limit=' ('+m[2].replace(/^damage /i,'').replace(/[()]/g,'')+')'
    return list.map(x=>capital(x.toLowerCase())+(/^(?:bludg|pierc|slash)/i.test(x)?limit:''))
  })
}
const tight=(s:string)=>s.replace(/([+-]) (?=\d)/g,'$1')
const nothing=/^(?:-+|—|none)?$/i
/** Puts one labelled value into the monster. False when it could not be read. */
export function apply(m:Monster,key:Key,label:string,raw:string):boolean{
  let value=raw.trim().replace(/[,;]$/,'')
  if(value.length>2000)return false
  const add=(part:Partial<Monster>|undefined)=>{if(part)Object.assign(m,part);return !!part}
  const more=(name:'vulnerabilities'|'resistances'|'immunities'|'conditionImmunities',list:string[]|undefined)=>{
    if(list?.length)m[name]=[...new Set([...(m[name]??[]),...list])]
  }
  switch(key){
    case 'ac':{
      const r=/^(\d{1,2})[,;]? +([^(].*)$/.exec(value)
      // "1 7" is a number that was copied in two pieces.
      if(r&&/^\d/.test(r[2]))return false
      return add(r?{ac:Number(r[1]),acNote:r[2]}:readAC(value.replace(/^(\d+)\(/,'$1 (')))
    }
    case 'hp':{
      const r=/^(\d{1,3}(?:[.,]\d{3})+(?!\d)|\d+) ?(\(\d+ ?d ?\d+(?: ?[+-] ?\d+)?\))?(.*)$/i.exec(value)
      if(!r||/^[\d.,/]/.test(r[3].trim()))return false
      r[1]=r[1].replace('.','')
      if(r[3].trim())keep(m,'Hit points note',r[3].trim())
      return add(readHP(r[1]+(r[2]?' '+r[2].toLowerCase().replace(/(\d) ?d ?(\d)/,'$1d$2'):'')))
    }
    case 'initiative':{
      const r=/^([+-]?\d+)(?: ?\((\d+)\))?$/.exec(tight(value))
      if(!r)return false
      if(r[2]&&Number(r[2])!==10+Number(r[1]))keep(m,'Printed Initiative score',r[2])
      return add({initiative:Number(r[1])})
    }
    case 'speed':return add(readSpeeds(value.replace(/^walk(?:ing)? /i,'').replace(/(ft\.|feet) (?=[a-z]+ \d)/gi,'$1, ').replace(/\.$/,m=>/ft\.$/.test(value)?m:'')))
    case 'saves':{
      const saves=readSix(tight(value))
      if(saves)m.saves=saves
      return !!saves
    }
    case 'skills':{
      const read=readSkills(tight(value).replace(/(\d) (?=[A-Z])/g,'$1, ').replace(/ \(([^()]*)\)/g,''))
      if(/\(/.test(value))keep(m,'Skills note',value)
      return add(read&&{skills:read.skills!.map(s=>({...s,name:s.name.replace(/[a-z]+/gi,w=>isSmall(w)?w:capital(w))}))})
    }
    case 'vulnerabilities':case 'resistances':if(!nothing.test(value))more(key,defences(value));return true
    case 'conditions':if(!nothing.test(value))more('conditionImmunities',listed(value.replaceAll(';',',')));return true
    case 'immunities':{
      if(nothing.test(value))return true
      if(/\b(?:from|that)\b/.test(value.replace(/\([^()]*\)/g,''))||/^damage/i.test(label)){more('immunities',defences(value));return true}
      const read=readImmunities(value.split(/; ?(?![^()]*\))/).map(s=>listed(s).join(', ')).join('; '))
      more('immunities',read.immunities)
      more('conditionImmunities',read.conditionImmunities)
      return true
    }
    case 'gear':return add({gear:commas(value)})
    case 'senses':return nothing.test(value)||add(readSenses(value.replace(/([.)\d]) (?=passive)/i,'$1, ').replace(/\bpassive perception:? /i,'Passive Perception ')))
    case 'languages':return /^(?:-+|—)$/.test(value)||add({languages:value})
    case 'pb':{
      const printed=Number(tight(value).match(/\d+/)![0])
      if(!m.cr||printed!==proficiency(m.cr))keep(m,'Printed Proficiency Bonus','+'+printed)
      return /^\+\d+$/.test(tight(value))
    }
    case 'xp':return /^[\d,]+$/.test(value)&&add({xp:digits(value)})
    case 'cr':{
      value=value.replace(/^1 ?\/ ?([248])\b/,'1/$1')
      // "1 0 (5,900 XP)" is a number that was copied in two pieces.
      if(/^\d+ \d{1,2}(?![\d,]| ?XP)|^\d+ ?\//.test(value.replace(/^1\/[248]\b/,'')))return false
      const cr=readCR(value.match(/^[\d/.⅛¼½]+/)?.[0].replace(/[.]$/,'')??'')
      if(!cr)return false
      add(cr)
      const rest=value.replace(/^[\d/.⅛¼½]+/,''),xp=/([\d,]*\d) ?XP|XP:? ?([\d,]*\d)/i.exec(rest),lair=/([\d,]*\d)(?: XP)? in (?:its )?lair/i.exec(rest)
      if(xp)m.xp=digits(xp[1]??xp[2])
      if(lair)m.xpLair=digits(lair[1])
      const pb=/(?:PB|Proficiency Bonus):? ?\+ ?(\d+)/i.exec(rest)
      if(pb&&Number(pb[1])!==proficiency(m.cr))keep(m,'Printed Proficiency Bonus','+'+pb[1])
      const left=[xp?.[0],lair?.[0],pb?.[0]].reduce<string>((s,x)=>x?s.replace(x,''):s,rest).replace(/\bor\b|[\s(),;]/g,'')
      if(left)keep(m,'Challenge note',rest.trim())
      return true
    }
  }
}

// ---- The ability table
/** `sign`: it was printed with a plus or a minus, so it is not a score. */
type Cell={n:number,sign?:boolean}|{label:Ability}
const other=/^(?:mod|mods|modifier|save|saves|saving throws?|score|scores|ability|abilities|ability scores?)$/i
/** The labels and numbers of a line, or undefined when it holds anything else. */
export function tableCells(line:string):Cell[]|undefined{
  if(line.length>400)return
  if(/^\W*Saving Throws?\W+[A-Za-z]/i.test(line))return
  const s=bare(line).replace(/:?-{2,}:?/g,' ').replace(/[|(),/:]/g,' ').replace(/([+-]) (?=\d)/g,'$1').replace(/Saving Throws?/gi,'Save').replace(/Ability Scores?/gi,'Score')
  const found:Cell[]=[]
  for(const word of s.split(' ').filter(Boolean)){
    const key=ability(word)
    if(key)found.push({label:key})
    else if(/^[+-]?\d{1,2}$/.test(word))found.push(/^[+-]/.test(word)?{n:Number(word),sign:true}:{n:Number(word)})
    else if(!other.test(word))return
  }
  return found
}
const tableHead=/^\W*(?:STR|Str|Strength|STRENGTH|MOD|Mod|SAVE|Save|Ability|ABILITY)\b/
export const startsTable=(line:string)=>tableHead.test(line)&&!!tableCells(line)
/** Reads scores, modifiers and saves from the many orders in which a table is copied. */
export function readTable(cells:Cell[],m:Monster):boolean{
  const scores:Scores={},mods:Scores={},saves:Scores={}
  let labels:Ability[]=[],run:{n:number,sign?:boolean}[]=[],good=true
  const place=()=>{
    const k=labels.length,per=run.length/k
    if(!k||![1,2,3].includes(per)){good=false;return}
    const at=(across:boolean,i:number,part:number)=>run[across?i*per+part:part*k+i]
    // Scores have no sign and modifiers do. That decides the order, even when a printed modifier is wrong.
    const fit=(across:boolean)=>per<2?0:labels.reduce((n,_,i)=>n+Number(!at(across,i,0).sign)+Number(!!at(across,i,1).sign)+
      Number(modifier(at(across,i,0).n)===at(across,i,1).n),0)
    const across=k===1||fit(true)>fit(false)
    labels.forEach((key,i)=>{
      const value=(part:number)=>at(across,i,part).n
      scores[key]=value(0)
      if(per>1)mods[key]=value(1)
      if(per>2)saves[key]=value(2)
    })
  }
  for(const cell of cells){
    if('n' in cell){run.push(cell);continue}
    if(run.length){place();labels=[];run=[]}
    labels.push(cell.label)
  }
  place()
  const read=abilityKeys.filter(k=>scores[k]!==undefined)
  if(!good||read.length<3||read.some(k=>scores[k]!<1||scores[k]!>30))return false
  m.scores=scores
  for(const key of read)if(mods[key]!==undefined&&mods[key]!==modifier(scores[key]!))keep(m,'Printed '+key+' modifier',signed(mods[key]!))
  if(Object.keys(saves).length)m.saves=notableSaves(saves,scores)
  return true
}
