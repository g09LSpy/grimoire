import {abilityNames,damageTypes,type Ability,type Damage,type Extra,type Spell} from './schema.ts'
import {ability,bullet,capital,commas,extraBullets,extraSections,join,lines,clean,readBullet,readNamed,tidy} from './text.ts'

const units=(n:number,unit:string)=>n+' '+unit.toLowerCase()+(n===1?'':'s')
const head=/^_(?:Level (\d) ([A-Za-z]+)|([A-Za-z]+) Cantrip)(?: \(([^()]*)\))?_\s*$/

function readCasting(text:string):Partial<Spell>{
  const ritual=/ or Ritual$/i.test(text),rest=text.replace(/ or Ritual$/i,'').trim(),base=ritual?{ritual}:{}
  const plain=/^(Bonus Action|Action|Reaction)(?:, (.+))?$/i.exec(rest),long=/^(\d+) (minute|hour)s?$/i.exec(rest)
  if(plain){
    const unit=plain[1].split(' ').map(capital).join(' ')
    return {casting:{unit,...(plain[2]?{note:plain[2]}:{})},...base}
  }
  if(long)return {casting:{unit:capital(long[2].toLowerCase()),amount:Number(long[1])},...base}
  return {casting:{unit:'Special',note:rest},...base}
}
function readRange(text:string):Partial<Spell>{
  const m=/^(\d+) ?(feet|foot|ft\.?|miles?)$/i.exec(text)
  if(m)return {range:{unit:/^mi/i.test(m[2])?'Miles':'Feet',amount:Number(m[1])}}
  return {range:/^(Self|Touch|Sight|Unlimited|Special)$/i.test(text)?{unit:capital(text.toLowerCase())}:{unit:'Special',note:text}}
}
function readDuration(text:string):Partial<Spell>{
  const m=/^(Concentration,? )?(up to )?(\d+) (round|minute|hour|day)s?$/i.exec(text)
  if(m)return {concentration:!!m[1]||undefined,duration:{unit:capital(m[4].toLowerCase()),amount:Number(m[3]),...(m[2]?{upTo:true}:{})}}
  const plain=/^(Instantaneous|Until dispelled(?: or triggered)?|Special)$/i.test(text)
  return {duration:plain?{unit:capital(text.toLowerCase())}:{unit:'Special',note:text}}
}
function readComponents(text:string):Partial<Spell>|undefined{
  const m=/^([VSM](?:, [VSM])*)(?: \((.+)\))?$/.exec(text)
  return m?{components:m[1].split(', '),material:m[2]}:undefined
}
const rows:Record<string,(text:string)=>Partial<Spell>|undefined>={
  'Casting Time':readCasting,Range:readRange,Components:readComponents,Duration:readDuration
}
/** What the rules text says in so many words. Only taken when there is a single possible answer. */
export function effects(text:string):Partial<Spell>{
  const one=<T>(all:T[])=>new Set(all).size===1?all[0]:undefined
  const attack=one([...text.matchAll(/\b(melee|ranged) spell attack/gi)].map(m=>capital(m[1].toLowerCase()) as 'Melee'))
  const saves=new RegExp('\\b('+Object.values(abilityNames).join('|')+') saving throw','g')
  const save:Ability|undefined=one([...text.matchAll(saves)].map(m=>ability(m[1])!))
  const hits=[...text.matchAll(new RegExp('\\b(\\d+d\\d+(?: \\+ \\d+)?) ('+damageTypes.join('|')+') damage','g'))]
  const damage:Damage[]=new Set(hits.map(m=>m[0])).size===1?[{dice:hits[0][1],type:hits[0][2]}]:[]
  return {attack,save,damage}
}
export function parseSpell(source:string):Spell{
  const spell:Spell={schema:1,type:'spell'},extra:Extra[]=[],free:string[]=[]
  let started=false,done=false
  for(const line of lines(source)){
    const title=!started&&!free.length?head.exec(line):null
    if(title){
      Object.assign(spell,{level:Number(title[1]??0),school:title[2]??title[3],classes:commas(title[4]??'')})
      started=true
      continue
    }
    const row=done?undefined:readBullet(line)
    if(row&&Object.hasOwn(rows,row.label)){
      const read=rows[row.label](row.text)
      if(read)Object.assign(spell,read)
      else extra.push(row)
      started=true
    }else if(line.trim()||free.length){free.push(line);done=true}
  }
  const text=tidy(free.join('\n'))
  // Text for higher levels is only split off when nothing follows it.
  const last=readNamed(text).found.at(-1),title=spell.level===0?'Cantrip Upgrade':'Using a Higher-Level Spell Slot'
  const mark='_**'+title+'.**_ ',cut=last?.name===title?text.lastIndexOf(mark):-1
  spell.text=cut<0?text:text.slice(0,cut).trim()
  if(cut>=0)spell.higher=text.slice(cut+mark.length)
  return clean({...spell,...effects(spell.text),extra})
}
const remark=(note:string|undefined)=>note?' ('+note+')':''
function writeCasting(c:Spell['casting']){
  if(!c)return ''
  if(c.unit==='Special'&&c.note)return c.note
  return (c.amount&&/^(Minute|Hour)$/.test(c.unit)?units(c.amount,c.unit):c.unit??'?')+(c.note?', '+c.note:'')
}
function writeRange(r:Spell['range']){
  if(!r)return ''
  if(r.unit==='Special'&&r.note)return r.note
  const unit=r.unit==='Miles'&&r.amount===1?'mile':r.unit?.toLowerCase()??'?'
  return (r.amount===undefined?r.unit??'?':r.amount+' '+unit)+remark(r.note)
}
function writeDuration(d:Spell['duration']){
  if(!d)return ''
  if(d.unit==='Special'&&d.note)return d.note
  return (d.amount===undefined?d.unit??'?':(d.upTo?'up to ':'')+units(d.amount,d.unit??'?'))+remark(d.note)
}
export function renderSpell(s:Spell){
  const casting=writeCasting(s.casting),range=writeRange(s.range),time=writeDuration(s.duration)
  const lists=s.classes?.length?' ('+s.classes.join(', ')+')':''
  const title=s.level===undefined?s.school||lists?[s.school,lists.trim()].filter(Boolean).join(' '):'':
    s.level?'Level '+s.level+' '+(s.school??'spell')+lists:(s.school?s.school+' ':'')+'Cantrip'+lists
  return join([
    title&&'_'+title+'_',
    [casting||s.ritual?bullet('Casting Time:',casting+(s.ritual?casting?' or Ritual':'Ritual':'')):'',range?bullet('Range:',range):'',
      s.components?.length||s.material?bullet('Components:',(s.components??[]).join(', ')+(s.material?' ('+s.material+')':'')):'',
      time||s.concentration?bullet('Duration:',s.concentration?'Concentration'+(time?', '+time:''):capital(time)):'',
      ...extraBullets(s.extra,':')].filter(Boolean).join('\n'),
    s.text,
    s.higher&&'_**'+(s.level===0?'Cantrip Upgrade':'Using a Higher-Level Spell Slot')+'.**_ '+s.higher,
    ...extraSections(s.extra)])
}
