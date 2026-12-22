import {abilityNames,armorTraining,progressions,skillNames,type Casting,type Class,type Extra,type Feature,type Subclass} from './schema.ts'
import {proficiency,signed,spellSlots} from './calc.ts'
import {ability,abilityList,and,bullet,cells,extraBullets,extraSections,inlineExtra,isRow,isRule,join,lines,named,clean,readBullet,
  sections,tidy,writeTable} from './text.ts'

const levels=Array.from({length:20},(_,i)=>i+1)
const anyOf=(list:string[])=>list.length>2?list.slice(0,-1).join(', ')+', or '+list.at(-1):list.join(' or ')
const article=(name:string)=>(/^[aeiou]/i.test(name)?'an ':'a ')+name
const ordinals=['1st','2nd','3rd','4th','5th','6th','7th','8th','9th']
/** Slot columns for one table row, or none for a class without spell slots. */
function slotColumns(progression:string|undefined):{name:string,values:string[]}[]{
  const all=levels.map(n=>spellSlots(progression,n))
  if(progression==='Pact')return [{name:'Spell Slots',values:all.map(s=>String(Math.max(...s)))},
    {name:'Slot Level',values:all.map(s=>String(s.findIndex(Boolean)+1))}]
  const top=progression==='Full'?9:progression==='Half'?5:progression==='Third'?4:0
  return ordinals.slice(0,top).map((name,i)=>({name:i?name:'Spell Slots - 1st',values:all.map(s=>String(s[i]||'—'))}))
}
const describeCasting=(c:Casting)=>[c.progression&&c.progression+' caster',c.ability&&abilityNames[c.ability],c.list&&c.list+' spell list']
  .filter(Boolean).join(' · ')
function readCasting(text:string):Casting|undefined{
  const casting:Casting={}
  for(const part of text.split(' · ')){
    const progression=progressions.find(p=>part===p+' caster'),key=ability(part),list=/^(.+) spell list$/.exec(part)?.[1]
    if(progression)casting.progression=progression
    else if(key)casting.ability=key
    else if(list)casting.list=list
    else return
  }
  return casting
}

const featureHead=/^Level (\d{1,2}): (.+)$/
/** Splits "#### Level 3: Name" sections. Anything else is returned as it stands. */
function readFeatures(text:string){
  const [first,...rest]=sections(text,4),features:Feature[]=[],other:Extra[]=[]
  for(const part of rest){
    const m=featureHead.exec(part.heading)
    if(m&&Number(m[1])>=1&&Number(m[1])<=20)features.push({level:Number(m[1]),name:m[2],text:part.text})
    else other.push({label:part.heading,text:part.text})
  }
  return {intro:first.text,features,other}
}
const writeFeatures=(list:Feature[]|undefined)=>(list??[]).filter(f=>f.text).map(f=>'#### Level '+(f.level??'?')+': '+f.name+'\n\n'+f.text)

const core:Record<string,(text:string)=>Partial<Class>|undefined>={
  'Primary Ability'(s){const primary=abilityList(s);return primary&&{primary,...(/ or /.test(s)?{primaryAny:true}:{})}},
  'Hit Point Die'(s){const m=/^D(\d+)\b/i.exec(s);return m?{die:Number(m[1])}:undefined},
  'Saving Throw Proficiencies'(s){const saves=abilityList(s);return saves&&{saves}},
  'Skill Proficiencies'(s){
    const m=/^Choose (any )?(\d+)(?:: (.+)| skills\b.*)$/.exec(s)
    if(!m)return
    // The SRD conversion broke some words in two, such as "Na ture".
    const squash=(t:string)=>t.replace(/\s+/g,'').toLowerCase()
    const from=m[3]?.split(/,\s*(?:or )?| or /).map(t=>skillNames.find(k=>squash(k)===squash(t))??t)
    return from||m[1]?{skills:{choose:Number(m[2]),...(from?{from}:{})}}:undefined
  },
  'Weapon Proficiencies':s=>({weapons:s}),'Tool Proficiencies':s=>({tools:s}),'Starting Equipment':s=>({equipment:s}),
  'Armor Training'(s){
    if(s==='None')return {}
    const armor=armorTraining.filter(a=>s.includes(a))
    return armor.length&&writeTraining(armor)===s.replace('ar mor','armor')?{armor}:undefined
  },
  Spellcasting(s){const casting=readCasting(s);return casting&&{casting}}
}
function writeTraining(list:string[]){
  const worn=list.filter(a=>a!=='Shields'),shields=list.includes('Shields')
  const text=worn.length>2?worn.slice(0,-1).join(', ')+', and '+worn.at(-1):worn.join(' and ')
  return [text&&text+' armor',shields&&'Shields'].filter(Boolean).join(' and ')
}
const asFirst=(name:string)=>'- Gain all the traits in the Core '+name+' Traits table.\n- Gain the '+name+
  "'s level 1 features, which are listed in the "+name+' Class Features table.'
const opening=(name:string)=>'As '+article(name)+', you gain the following class features when you reach the specified '+name+' levels.'

function readLevels(c:Class,rows:string[]){
  const head=cells(rows[0]),body=rows.slice(2).map(cells)
  if(body.length!==20||!body.every((r,i)=>Number(r[0])===i+1&&r.length===head.length)||head[2]!=='Class Features')return false
  const written=c.features??[],listed:Feature[]=[],gained:number[]=[]
  body.forEach((row,i)=>{
    const level=i+1
    for(const name of row[2].split(/, (?![^()]*\))/).filter(s=>s&&s!=='—')){
      if(name==='Subclass feature'){gained.push(level);continue}
      if(/ Subclass$/.test(name))gained.push(level)
      const m=/^(.+?) \(([^()]+)\)$/.exec(name),plain=m?.[1]??name
      const at=written.findIndex(f=>f.level===level&&(f.name===name||f.name===plain))
      const found=at<0?undefined:written.splice(at,1)[0]
      listed.push(found?.name===name||!m?{...found,level,name}:{...found,level,name:plain,note:m[2]})
    }
  })
  c.features=[...listed,...written].sort((a,b)=>a.level-b.level)
  c.subclassLevels=gained
  const columns=head.slice(3).map((name,i)=>({name,values:body.map(r=>r[i+3])}))
  const progression=progressions.find(p=>{
    const slots=slotColumns(p),tail=columns.slice(-slots.length)
    return tail.length===slots.length&&tail.every((x,i)=>x.name===slots[i].name&&x.values.join()===slots[i].values.join())
  })
  if(progression)c.casting={...c.casting,progression}
  c.resources=progression?columns.slice(0,-slotColumns(progression).length):columns
  return true
}
/** Reads the SRD class layout. The class name is needed to recognise the standard sentences. */
export function parseClass(source:string,title:string):Class{
  const c:Class={schema:1,type:'class'},extra:Extra[]=[],text:string[]=[]
  const [first,...parts]=sections(source,3)
  if(!parts.some(p=>/^Core .+ Traits$/.test(p.heading)||/ Class Features$/.test(p.heading)))return clean({...c,text:tidy(source)})
  // A duplicate is called "Fighter (copy)" while its text still says Fighter.
  const name=parts.map(p=>/^Core (.+) Traits$/.exec(p.heading)?.[1]).find(Boolean)??title
  text.push(first.text)
  for(const part of parts){
    const all=lines(part.text)
    if(/^Core .+ Traits$/.test(part.heading)){
      const other:string[]=[]
      for(const [i,line] of all.entries()){
        if(!isRow(line)||isRule(line)){if(!isRule(line))other.push(line);continue}
        const [label,value]=cells(line),read=Object.hasOwn(core,label)?core[label](value):undefined
        if(read)Object.assign(c,read)
        else if(label||value||i)extra.push({label,text:value})
      }
      text.push(tidy(other.join('\n')))
    }else if(part.heading.startsWith('Becoming ')){
      const [intro,...ways]=sections(part.text,4)
      if(intro.text)extra.push({label:part.heading,text:intro.text})
      for(const way of ways){
        if(way.heading==='As a Multiclass Character')c.multiclass=way.text
        else if(way.text!==asFirst(name))extra.push({label:way.heading,text:way.text})
      }
    }else if(/ Class Features$/.test(part.heading)){
      const {intro,features,other}=readFeatures(part.text)
      const start=lines(intro).findIndex((line,i,list)=>isRow(line)&&isRule(list[i+1]))
      c.features=features
      extra.push(...other)
      let rest=lines(intro)
      if(start>=0){
        let end=start
        while(end<rest.length&&isRow(rest[end]))end++
        if(readLevels(c,rest.slice(start,end)))rest=[...rest.slice(0,start),...rest.slice(end)]
      }
      const said=tidy(rest.join('\n'))
      if(said!==opening(name))text.push(said)
    }else extra.push({label:part.heading,text:part.text})
  }
  const says=/Spellcasting Ability\.\*\*_ (\w+) is (?:your|the) spellcasting ability/
  const magic=c.features?.map(f=>says.exec(f.text??'')?.[1]).find(Boolean)
  if(magic&&c.casting&&!c.casting.ability)c.casting.ability=ability(magic)
  return clean({...c,text:join(text),extra})
}
export function renderClass(c:Class,name:string){
  const rows=([['Primary Ability',named(c.primary,c.primaryAny?' or ':' and ')],['Hit Point Die',c.die?'D'+c.die+' per '+name+' level':''],
    ['Saving Throw Proficiencies',named(c.saves,' and ')],
    ['Skill Proficiencies',c.skills?.choose===undefined?'':c.skills.from?.length?'Choose '+c.skills.choose+': '+anyOf(c.skills.from):
      'Choose any '+c.skills.choose+' skills (see "Playing the Game")'],
    ['Weapon Proficiencies',c.weapons],['Tool Proficiencies',c.tools],
    ['Armor Training',c.armor?.length?writeTraining(c.armor):c.die?'None':''],
    ['Starting Equipment',c.equipment],['Spellcasting',c.casting?describeCasting(c.casting):''],
    ...(c.extra??[]).filter(inlineExtra).map(x=>[x.label,x.text])] as [string,string|undefined][]).filter(([,v])=>v) as [string,string][]
  const columns=[...(c.resources??[]),...slotColumns(c.casting?.progression)]
  const gains=(level:number)=>{
    const own=(c.features??[]).filter(f=>f.level===level)
    const sub=c.subclassLevels?.includes(level)&&!own.some(f=>/ Subclass$/.test(f.name))
    return [...own.map(f=>f.name+(f.note?' ('+f.note+')':'')),...(sub?['Subclass feature']:[])].join(', ')||'—'
  }
  const table=levels.map(n=>[String(n),signed(proficiency(String(n))!),gains(n),...columns.map(x=>x.values?.[n-1]||'—')])
  const levelled=!!(c.features?.length||c.resources?.length||c.casting||c.subclassLevels?.length)
  return join([
    c.text,
    rows.length>0&&'### Core '+name+' Traits\n\n'+writeTable(rows[0],rows.slice(1)),
    c.multiclass&&join(['### Becoming '+article(name)+' …','#### As a Level 1 Character',asFirst(name),
      '#### As a Multiclass Character',c.multiclass]),
    levelled&&'### '+name+' Class Features\n\n'+opening(name),
    levelled&&writeTable(['Level','Proficiency Bonus','Class Features',...columns.map(x=>x.name)],table),
    ...writeFeatures(c.features),...extraSections(c.extra,'###')])
}

export function parseSubclass(source:string):Subclass{
  const {intro,features,other}=readFeatures(source),s:Subclass={schema:1,type:'subclass'},free:string[]=[]
  for(const line of lines(intro)){
    const row=readBullet(line)
    if(row?.label==='Class'&&!s.parent)s.parent=row.text
    else if(row?.label==='Spellcasting'&&readCasting(row.text))s.casting=readCasting(row.text)
    else free.push(line)
  }
  return clean({...s,text:tidy(free.join('\n')),features,extra:other})
}
export const renderSubclass=(s:Subclass)=>join([
  [s.parent&&bullet('Class:',s.parent),s.casting&&bullet('Spellcasting:',describeCasting(s.casting)),
    ...extraBullets(s.extra,':')].filter(Boolean).join('\n'),
  s.text,...writeFeatures(s.features),
  // Features without text still have to be visible.
  s.features?.some(f=>!f.text)&&'Also gained: '+and(s.features.filter(f=>!f.text).map(f=>f.name+' (level '+(f.level??'?')+')')),
  ...extraSections(s.extra)])
