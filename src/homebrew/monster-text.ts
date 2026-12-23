import {abilityKeys,abilityNames,challenges,conditionNames,creatureTypes,recharges,sizes,
  type Ability,type Damage,type Entry,type Extra,type Monster,type Scores} from './schema.ts'
import {modifier,proficiency,saveBonus,signed,sixScores} from './calc.ts'
import {ability,bullet,clean,commas,digits,extraBullets,extraSections,heading,isRow,join,lines,prune,readBullet,readDamage,
  readNamed,thousands,tidy,writeDamage} from './text.ts'

/** Evens out spacing and the few places where the SRD conversion strays from its own format. */
export const normalise=(text:string)=>text.replace(/\r\n?/g,'\n').replace(/[ \t]+/g,' ').replace(/ +$/gm,'')
  .replace(/Attack Roll:_ [+-]\d+[^\n]*?_?Hit(?::_|_:|:)/g,head=>head.replace(' to hit,',',')
    .replace(/(reach|range) ([\d/]+) (?:feet|ft)\.?/g,'$1 $2 ft.').replace(/_?Hit(?::_|_:|:)$/,'_Hit:_'))
  .replace(/\(([\d,]+) XP; PB/g,'(XP $1; PB').replace(/\n{3,}/g,'\n\n').trim()

// ---- Attacks, saving throws and entries
// An unfinished entry can lack a number. It is printed as a question mark.
const some=(n:number|undefined,text:(n:number)=>string)=>n===undefined?'?':text(n)
const damaged=/^(\d+)(?: \(([^()]+)\))? ([A-Z][a-z]+) damage/
function readDamages(text:string):[Damage[],string]{
  const list:Damage[]=[]
  let rest=text
  for(let m=damaged.exec(rest);m;m=damaged.exec(rest.replace(/^ plus /,''))){
    if(list.length)rest=rest.replace(/^ plus /,'')
    list.push(readDamage(m[1],m[2],m[3]))
    rest=rest.slice(m[0].length)
    if(!/^ plus \d/.test(rest))break
  }
  return [list,rest]
}
/** What follows damage is printed in the same sentence when it starts in lower case or with a dash. */
function follow(text:string|undefined){
  if(!text)return '.'
  if(text.startsWith('\n'))return '.'+text
  if(text.startsWith(','))return text
  if(/^(—|plus\b|damage\b)/.test(text))return ' '+text
  return (/^\p{Ll}/u.test(text)?', ':'. ')+text
}
const unfollow=(rest:string)=>rest==='.'?'':/^, plus\b/.test(rest)?rest:rest.replace(/^(?:\. ?(?=\n)|\. |, | )/,'')
const attack=new RegExp('^_(Melee or Ranged|Melee|Ranged) Attack Roll:_ ([+-]\\d+)(?: \\(([^()]*)\\))?'+
  '(?:, reach (\\d+) ft\\.)?(?:(?:,| or) range (\\d+(?:/\\d+)?) ft\\.)? _Hit:_ ?')
const saving=/_(Strength|Dexterity|Constitution|Intelligence|Wisdom|Charisma) Saving Throw:_ DC (\d+)/

function readSave(text:string):Pick<Entry,'text'|'save'>{
  const m=saving.exec(text)
  // A save inside a list item belongs to that item.
  if(!m||/(^|\n)[-*|][^\n]*$/.test(text.slice(0,m.index)))return {text}
  let rest=text.slice(m.index+m[0].length),target=''
  const aimed=/^, ([\s\S]*?)\.?(?=$| _(?:[A-Z][a-z]+ )*(?:Failure|Success)[^_\n]*:_)/.exec(rest)
  if(aimed){target=aimed[1];rest=rest.slice(aimed[0].length)}
  rest=rest.replace(/^\. ?/,'').replace(/^ /,'')
  const failed=/^_Failure:_ /.exec(rest)
  const [damage,after]=failed?readDamages(rest.slice(failed[0].length)):[[],'']
  return {text:text.slice(0,m.index).replace(/ $/,''),
    save:{ability:ability(m[1])!,dc:Number(m[2]),target,damage,text:damage.length?unfollow(after):rest}}
}
const writeSave=({ability:key,dc,target,damage,text}:NonNullable<Entry['save']>)=>
  '_'+(key?abilityNames[key]+' ':'')+'Saving Throw:_ DC '+(dc??'?')+(target?', '+target:'')+'.'+
    (damage?.length?' _Failure:_ '+damage.map(writeDamage).join(' plus ')+follow(text):text?(text.startsWith('\n')?'':' ')+text:'')
function writeAttack(a:NonNullable<Entry['attack']>,text?:string){
  const reach=[a.reach===undefined?'':'reach '+a.reach+' ft.',a.range?'range '+a.range+' ft.':''].filter(Boolean).join(' or ')
  return '_'+(a.kind?a.kind+' ':'')+'Attack Roll:_ '+some(a.bonus,signed)+(a.note?' ('+a.note+')':'')+(reach?', '+reach:'')+' _Hit:_ '+
    (a.damage?.length?a.damage.map(writeDamage).join(' plus ')+follow(text):text??'')
}
function qualifiers(e:Entry){
  const recharge=e.recharge&&(/^\d/.test(e.recharge)?'Recharge '+e.recharge:'Recharge after a '+e.recharge)
  const uses=e.uses&&(e.uses.count??'?')+'/Day'+(e.uses.lair?', or '+e.uses.lair+'/Day in Lair':'')
  return [recharge,uses,e.note].filter(Boolean).join('; ')
}
export function renderEntry(e:Entry){
  const extra=qualifiers(e)
  const name=e.name||extra?heading(e.name+(extra?' ('+extra+')':'')):''
  const body=e.attack?writeAttack(e.attack,e.text):e.text??''
  const save=e.save?writeSave(e.save):''
  return [name,body&&save&&body.endsWith('\n')?body+save:[body,save].filter(Boolean).join(' ')].filter(Boolean).join(' ')
    .replace(/ (?=\n)/g,'')
}
function readName(name:string):Entry{
  const m=/^(.+?) \(([^()]*)\)$/.exec(name)
  if(!m)return {name}
  const entry:Entry={name:m[1]},notes:string[]=[]
  for(const part of m[2].split('; ')){
    const recharge=/^Recharge (?:after an? )?(.+)$/i.exec(part)?.[1].replace('–','-')
    const uses=/^(\d+)\/Day(?:, or (\d+)\/Day in Lair)?$/i.exec(part)
    if(recharge&&recharges.includes(recharge)&&!entry.recharge)entry.recharge=recharge
    else if(uses&&!entry.uses)entry.uses={count:Number(uses[1]),...(uses[2]?{lair:Number(uses[2])}:{})}
    else notes.push(part)
  }
  if(notes.length)entry.note=notes.join('; ')
  return entry
}
/** Structures one entry. Falls back to plain text whenever printing it again would not give the same words. */
export function readEntry(name:string,source:string):Entry{
  const plain:Entry={name,text:source},text=normalise(source)
  const entry=readName(name),m=attack.exec(text)
  let result:Entry
  if(m){
    const [damage,rest]=readDamages(text.slice(m[0].length))
    result={...entry,attack:{kind:m[1] as 'Melee',bonus:Number(m[2]),note:m[3],reach:m[4]?Number(m[4]):undefined,range:m[5],damage},
      ...readSave(damage.length?unfollow(rest):rest)}
  }else result={...entry,...readSave(text)}
  const same=(e:Entry)=>normalise(renderEntry(prune(e)))===normalise(renderEntry(plain))
  return prune([result,{...entry,text:source}].find(same)??plain)
}
export function readEntries(text:string):Entry[]{
  const {intro,found}=readNamed(text)
  return [...(intro?[readEntry('',intro)]:[]),...found.map(x=>readEntry(x.name,x.text))]
}

// ---- Single values. Each reader returns undefined when it cannot account for all of the text.
type Part=Partial<Monster>
const plurals:Record<string,string>={Undead:'Undead',Fey:'Fey',Monstrosity:'Monstrosities'}
const plural=(type:string)=>plurals[type]??type+'s'
const singular=(type:string)=>creatureTypes.find(t=>plural(t).toLowerCase()===type.toLowerCase())
const sizeList=(text:string)=>{
  const found=text.trim().split(/\s*(?:,|\/|\bor\b)\s*/i).map(s=>sizes.find(z=>z.toLowerCase()===s.toLowerCase()))
  return found.length&&found.every(Boolean)?found as string[]:undefined
}
export const readSize=(text:string):Part|undefined=>{const size=sizeList(text);return size&&{size}}
export function readKind(text:string):Part|undefined{
  const m=/^([^()]+?)(?: \(([^()]+)\))?$/.exec(text.trim())
  return m?{creature:m[1],...(m[2]?{tags:commas(m[2])}:{})}:undefined
}
const anySize='(?:'+sizes.join('|')+')'
const creatureText=new RegExp('^('+anySize+'(?:(?:,| or) (?:or )?'+anySize+')*) (.+?)(?:, ([^,()]+))?$')
export function readCreature(text:string):Part|undefined{
  const m=creatureText.exec(text)
  if(!m)return
  const swarm=/^Swarm of (\w+) ([^()]+?)( \(.*\))?$/.exec(m[2])
  const type=swarm?singular(swarm[2]):undefined
  const kind=readKind(swarm&&type?type+(swarm[3]??''):m[2])
  return kind&&{...readSize(m[1]),...(swarm&&type?{swarm:swarm[1]}:{}),...kind,alignment:m[3]}
}
export const readAC=(text:string):Part|undefined=>{
  const m=/^(\d{1,2})(?: \((.+)\))?$/.exec(text)
  return m?{ac:Number(m[1]),acNote:m[2]}:undefined
}
export const readHP=(text:string):Part|undefined=>{
  const m=/^([\d,]+)(?: ?\((\d+d\d+(?: ?[+-] ?\d+)?)\))?$/.exec(text)
  return m?{hp:digits(m[1]),hpFormula:m[2]?.replace(/ ?([+-]) ?/,' $1 ')}:undefined
}
export function readSpeeds(text:string):Part|undefined{
  const speeds=text.split(/[,;]\s*(?![^()]*\))/).map(part=>{
    const m=/^(?:([A-Za-z][A-Za-z ]*?) )?(\d+) ?(?:ft\.?|feet)?(?: \(([^()]+)\))?$/.exec(part.trim())
    return m&&{mode:m[1]?m[1][0].toUpperCase()+m[1].slice(1):'Walk',feet:Number(m[2]),...(m[3]?{note:m[3]}:{})}
  })
  return speeds.every(Boolean)?{speeds:speeds as Monster['speeds']}:undefined
}
export function readSkills(text:string):Part|undefined{
  const skills=commas(text).map(part=>{
    const m=/^([A-Za-z][A-Za-z' ]*?) ([+-]?\d+)$/.exec(part)
    return m&&{name:m[1],bonus:Number(m[2])}
  })
  return skills.length&&skills.every(Boolean)?{skills:skills as Monster['skills']}:undefined
}
export function readSenses(text:string):Part|undefined{
  const result:Part={},senses:NonNullable<Monster['senses']>=[]
  for(const part of text.split(/[,;]\s*(?![^()]*\))/).map(s=>s.trim()).filter(Boolean)){
    const passive=/^Passive Perception (\d+)$/i.exec(part)
    const m=/^([A-Za-z][A-Za-z ]*?) (\d+) ?(?:ft\.?|feet)?(?: \(([^()]+)\))?$/.exec(part)
    if(passive)result.passive=Number(passive[1])
    else if(m)senses.push({name:m[1][0].toUpperCase()+m[1].slice(1),feet:Number(m[2]),...(m[3]?{note:m[3]}:{})})
    else return
  }
  return {...result,senses}
}
const isCondition=(s:string)=>conditionNames.some(c=>s.toLowerCase().startsWith(c.toLowerCase()))
export function readImmunities(text:string):Part{
  const parts=text.split(/;\s*(?![^()]*\))/)
  if(parts.length===2&&commas(parts[1]).every(isCondition))return {immunities:commas(parts[0]),conditionImmunities:commas(parts[1])}
  const all=parts.flatMap(commas)
  return {immunities:all.filter(s=>!isCondition(s)),conditionImmunities:all.filter(isCondition)}
}
const decimals:Record<string,string>={'0.125':'1/8','0.25':'1/4','0.5':'1/2','⅛':'1/8','¼':'1/4','½':'1/2'}
export function readCR(text:string):Part|undefined{
  const value=text.trim().replace(/^CR /i,''),cr=decimals[value]??value
  return challenges.includes(cr)?{cr}:undefined
}
/** Six numbers in STR to CHA order, or numbers that each follow an ability name. */
export function readSix(text:string):Scores|undefined{
  const plain=text.replace(/[,/|;\s]+/g,' ').trim()
  if(/^[+-]?\d+(?: [+-]?\d+){5}$/.test(plain)){
    return Object.fromEntries(plain.split(' ').map((n,i)=>[abilityKeys[i],Number(n)])) as Scores
  }
  const pairs=[...plain.matchAll(/([A-Za-z]+)\.?:? ([+-]?\d+) ?/g)]
  if(!pairs.length||pairs.map(p=>p[0]).join('').trim()!==plain||!pairs.every(p=>ability(p[1])))return
  return Object.fromEntries(pairs.map(p=>[ability(p[1])!,Number(p[2])])) as Scores
}
/** Keeps only the saves that differ from the plain ability modifier. */
export const notableSaves=(saves:Scores,scores?:Scores):Scores=>Object.fromEntries(abilityKeys
  .filter(k=>saves[k]!==undefined&&(scores?.[k]===undefined||saves[k]!==modifier(scores[k]!))).map(k=>[k,saves[k]]))

// ---- Printing single values, also used for the 0.7.0 fields
const note=(s?:string)=>s?' ('+s+')':''
export const printed={
  size:(m:Monster)=>(m.size??[]).join(' or '),
  type:(m:Monster)=>m.creature??'',
  speed:(m:Monster)=>(m.speeds??[]).map(s=>(s.mode==='Walk'?'':s.mode+' ')+(s.feet??'?')+' ft.'+note(s.note)).join(', '),
  skills:(m:Monster)=>(m.skills??[]).map(s=>s.name+' '+some(s.bonus,signed)).join(', '),
  senses:(m:Monster)=>[(m.senses??[]).map(s=>s.name+' '+(s.feet??'?')+' ft.'+note(s.note)).join(', '),
    m.passive===undefined?'':'Passive Perception '+m.passive].filter(Boolean).join('; '),
  languages:(m:Monster)=>m.languages??'',
  vulnerabilities:(m:Monster)=>(m.vulnerabilities??[]).join(', '),
  resistances:(m:Monster)=>(m.resistances??[]).join(', '),
  immunities:(m:Monster)=>[(m.immunities??[]).join(', '),(m.conditionImmunities??[]).join(', ')].filter(Boolean).join('; '),
  scores:(m:Monster)=>(sixScores(m.scores)??[]).join(', '),
  saves:(m:Monster)=>{
    const all=abilityKeys.map(k=>saveBonus(m,k))
    return all.every(n=>n!==undefined)?all.join(', '):''
  }
}

// ---- The whole stat block
const lists={Traits:'traits',Actions:'actions','Bonus Actions':'bonusActions',Reactions:'reactions',
  'Legendary Actions':'legendaryActions','Lair Actions':'lairActions'} as const
type List=typeof lists[keyof typeof lists]
const listOf=(title:string)=>Object.entries(lists).find(([k])=>k.toLowerCase()===title.trim().replace(/[.:]$/,'').toLowerCase())?.[1]
const legend=/^_Legendary Action Uses: (\d+)(?: \((\d+) in Lair\))?\.\s*([\s\S]*)_$/

const stats:Record<string,(text:string,m:Monster)=>Part|undefined>={
  AC:readAC,HP:readHP,Speed:readSpeeds,Skills:readSkills,Senses:readSenses,Immunities:readImmunities,
  Vulnerabilities:s=>({vulnerabilities:commas(s)}),Resistances:s=>({resistances:commas(s)}),Gear:s=>({gear:commas(s)}),
  Languages:s=>({languages:s}),
  Initiative(text,m){
    const r=/^([+-]\d+)(?: \((\d+)\))?$/.exec(text)
    if(!r)return
    if(r[2]&&Number(r[2])!==10+Number(r[1]))keep(m,'Printed Initiative score',r[2])
    return {initiative:Number(r[1])}
  },
  CR(text,m){
    const r=/^(\S+)(?: \((?:XP ([\d,]+)(?:, or ([\d,]+) in lair)?)?(?:; )?(?:PB \+(\d+))?\))?$/.exec(normalise('('+text).slice(1))
    const cr=r&&readCR(r[1])
    if(!r||!cr)return
    if(r[4]&&Number(r[4])!==proficiency(cr.cr))keep(m,'Printed Proficiency Bonus','+'+r[4])
    return {...cr,xp:r[2]?digits(r[2]):undefined,xpLair:r[3]?digits(r[3]):undefined}
  },
  XP:text=>/^[\d,]+$/.test(text)?{xp:digits(text)}:undefined,
  'Ability scores'(text){const scores=readSix(text);return scores&&{scores}},
  'Saving Throws'(text){const saves=readSix(text);return saves&&{saves}}
}
export const keep=(m:{extra?:Extra[]},label:string,text:string)=>{(m.extra??=[]).push({label,text})}

function readMatrix(rows:string[],m:Monster){
  const line=(label:string)=>rows.find(r=>r.includes('**'+label+'**'))
  const scores=readSix((line('Score')??'').split('**')[2]??''),saves=readSix((line('Saving Throw')??'').split('**')[2]??'')
  if(!scores||rows.length>5)return false
  m.scores=scores
  if(saves)m.saves=notableSaves(saves,scores)
  const mods=readSix((line('Modifier')??'').split('**')[2]??'')
  for(const key of abilityKeys){
    if(mods&&mods[key]!==modifier(scores[key]!))keep(m,'Printed '+key+' modifier',signed(mods[key]!))
  }
  return true
}
/** Reads an SRD stat block, or any part of one. Text it does not recognise ends up in `text` or `extra`. */
export function parseMonster(source:string):Monster{
  const m:Monster={schema:1,type:'monster'},all=lines(source),free:string[]=[]
  const parts:{list?:List,title:string,text:string[]}[]=[]
  let stat=false,sheet=false
  for(let i=0;i<all.length;i++){
    const line=all[i],title=/^#{1,6}\s+(.+?)\s*#*$/.exec(line)?.[1]
    const list=title?listOf(title):undefined
    if(title&&(list||parts.length)){parts.push({list,title,text:[]});continue}
    if(parts.length){parts[parts.length-1].text.push(line);continue}
    if(!sheet&&!stat&&!free.some(s=>s.trim())){
      const creature=/^_([^_*].*)_\s*$/.exec(line),read=creature&&readCreature(creature[1])
      if(read){Object.assign(m,read);sheet=true;continue}
    }
    if(isRow(line)&&/Str\b.*Dex\b.*Con\b/i.test(line)){
      let end=i
      while(end<all.length&&end<i+6&&isRow(all[end]))end++
      if(readMatrix(all.slice(i,end),m)){i=end-1;stat=true;continue}
    }
    const row=readBullet(line)
    if(row&&(sheet||stat||Object.hasOwn(stats,row.label))){
      const read=Object.hasOwn(stats,row.label)?stats[row.label](row.text,m):undefined
      if(read)Object.assign(m,read)
      else keep(m,row.label,row.text)
      stat=true
      continue
    }
    free.push(line)
  }
  m.text=tidy(free.join('\n'))
  for(const {list,title,text} of parts){
    let body=tidy(text.join('\n'))
    if(!list){keep(m,title,body);continue}
    if(list==='legendaryActions'){
      const cut=body.search(/\n\n/),first=cut<0?body:body.slice(0,cut),intro=legend.exec(first)
      if(intro){
        m.legendary={uses:Number(intro[1]),...(intro[2]?{lairUses:Number(intro[2])}:{}),text:intro[3]}
        body=body.slice(first.length)
      }
    }
    m[list]=[...(m[list]??[]),...readEntries(body)]
  }
  return clean(m)
}

const matrix=(m:Monster)=>{
  const row=(label:string,values:string[])=>'| '+label.padEnd(16)+' | '+values.map(v=>v.padStart(6)).join(' | ')+' |'
  const each=(value:(k:Ability)=>number|undefined,sign=true)=>abilityKeys.map(k=>{
    const n=value(k)
    return n===undefined?'—':sign?signed(n):String(n)
  })
  return [row('',['Str.','Dex.','Con.','Int.','Wis.','Cha.']),'|'+'-'.repeat(18)+('|'+'-'.repeat(8)).repeat(6)+'|',
    row('**Score**',each(k=>m.scores?.[k],false)),
    row('**Modifier**',each(k=>m.scores?.[k]===undefined?undefined:modifier(m.scores[k]!))),
    row('**Saving Throw**',each(k=>saveBonus(m,k)))].join('\n')
}
function creatureLine(m:Monster){
  const type=m.creature??(m.tags?.length||m.alignment||m.size?.length?'Creature':'')
  if(!type)return ''
  const kind=(m.swarm?'Swarm of '+m.swarm+' '+plural(type):type)+note(m.tags?.join(', '))
  return '_'+[printed.size(m),kind].filter(Boolean).join(' ')+(m.alignment?', '+m.alignment:'')+'_'
}
/** Prints the stat block in the same Markdown as the SRD library. */
export function renderMonster(m:Monster):string{
  const shown=(label:string,text:string|undefined)=>text?bullet(label,text):''
  const rows=(...list:string[])=>list.filter(Boolean).join('\n')
  const when=<T>(v:T|undefined,text:(v:T)=>string)=>v===undefined?'':text(v)
  const xp=when(m.xp,n=>'XP '+thousands(n)+when(m.xpLair,x=>', or '+thousands(x)+' in lair'))
  const legendary=m.legendary&&(m.legendary.uses?'_Legendary Action Uses: '+m.legendary.uses+
    (m.legendary.lairUses?' ('+m.legendary.lairUses+' in Lair)':'')+'.'+(m.legendary.text?' '+m.legendary.text:'')+'_':m.legendary.text)
  return join([
    creatureLine(m),
    rows(shown('AC',when(m.ac,n=>n+note(m.acNote))),shown('Initiative',when(m.initiative,n=>signed(n)+' ('+(10+n)+')')),
      shown('HP',when(m.hp,n=>n+note(m.hpFormula))),shown('Speed',printed.speed(m))),
    m.scores||m.saves?matrix(m):'',
    rows(shown('Skills',printed.skills(m)),shown('Vulnerabilities',printed.vulnerabilities(m)),
      shown('Resistances',printed.resistances(m)),shown('Immunities',printed.immunities(m)),shown('Gear',m.gear?.join(', ')),
      shown('Senses',printed.senses(m)),shown('Languages',m.languages),
      m.cr?bullet('CR',m.cr+' ('+[xp,when(proficiency(m.cr),n=>'PB +'+n)].filter(Boolean).join('; ')+')'):shown('XP',when(m.xp,thousands)),
      ...extraBullets(m.extra)),
    m.text,
    ...Object.entries(lists).map(([title,key])=>{
      const intro=key==='legendaryActions'?legendary:''
      return m[key]?.length||intro?join(['#### '+title,intro,...(m[key]??[]).map(renderEntry)]):''
    }),
    ...extraSections(m.extra)
  ])
}
