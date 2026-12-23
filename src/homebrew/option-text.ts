import {abilityNames,featCategories,sizes,type Ability,type Background,type Condition,type Extra,type Feat,type Species,
  type Table,type TableRow} from './schema.ts'
import {parseDice} from './calc.ts'
import {abilityList,and,bullet,cells,extraBullets,extraSections,isRow,isRule,join,lines,named,clean,readBullet,readTraits,
  tidy,writeNamed,writeTable} from './text.ts'

/** Takes the detail lines at the start of a text. `read` returns undefined for a value it cannot structure. */
function details<T extends object>(source:string,readers:Record<string,(text:string)=>Partial<T>|undefined>){
  const part:Partial<T>={},extra:Extra[]=[],free:string[]=[],done=new Set<string>()
  for(const line of lines(source)){
    const row=free.some(s=>s.trim())?undefined:readBullet(line)
    // A label that was read already keeps its first value. The second line stays as it was written.
    const read=row&&!done.has(row.label)&&Object.hasOwn(readers,row.label)?readers[row.label](row.text):undefined
    if(read&&row){Object.assign(part,read);done.add(row.label)}
    else if(row&&Object.hasOwn(readers,row.label))extra.push(row)
    else free.push(line)
  }
  return {part,extra,rest:tidy(free.join('\n'))}
}
const shown=(label:string,text:string|undefined)=>text?bullet(label+':',text):''

// ---- Species
const sizeWord=new RegExp('\\b('+sizes.join('|')+')\\b','g')
export function parseSpecies(source:string):Species{
  const {part,extra,rest}=details<Species>(source,{
    'Creature Type':s=>({creature:s}),
    Size(s){
      const found=[...new Set(s.match(sizeWord))],m=/^\w+(?: \(([^()]+)\))?$/.exec(s)
      if(!found.length)return
      return m?{size:found,sizeNote:m[1]}:{size:found,...(s===found.join(' or ')?{}:{sizeNote:s})}
    },
    Speed(s){const m=/^(\d+) ?(?:feet|ft\.?)?$/.exec(s);return m?{speed:Number(m[1])}:undefined}
  })
  const {intro,list}=readTraits(rest)
  return clean({schema:1,type:'species',...part,text:intro,traits:list,extra})
}
const writeSize=(s:Species)=>s.sizeNote?.match(sizeWord)?s.sizeNote:
  [s.size?.join(' or '),s.sizeNote&&'('+s.sizeNote+')'].filter(Boolean).join(' ')
export const renderSpecies=(s:Species)=>join([
  [shown('Creature Type',s.creature),
    shown('Size',writeSize(s)),
    shown('Speed',s.speed===undefined?'':s.speed+' feet'),...extraBullets(s.extra,':')].filter(Boolean).join('\n'),
  s.text,...writeNamed(s.traits),...extraSections(s.extra)])

// ---- Backgrounds
export function parseBackground(source:string):Background{
  const {part,extra,rest}=details<Background>(source,{
    'Ability Scores':s=>{const abilities=abilityList(s);return abilities&&{abilities}},
    Feat:s=>({feat:s.replace(/ \(see [“"]Feats[”"]\)$/,'')}),
    'Skill Proficiencies':s=>({skills:s.split(/,\s*(?:and )?| and /).filter(Boolean)}),
    'Tool Proficiency':s=>({tool:s}),Equipment:s=>({equipment:s})
  })
  return clean({schema:1,type:'background',...part,text:rest,extra})
}
// The character builder splits skills at " and " and ", ", so there is no comma before the last one.
export const renderBackground=(b:Background)=>join([
  [shown('Ability Scores',(b.abilities??[]).map(k=>abilityNames[k]).join(', ')),shown('Feat',b.feat),
    shown('Skill Proficiencies',and(b.skills??[])),
    shown('Tool Proficiency',b.tool),shown('Equipment',b.equipment),...extraBullets(b.extra,':')].filter(Boolean).join('\n'),
  b.text,...extraSections(b.extra)])

// ---- Feats
const repeat='You can take this feat more than once.'
const increaseText=(x:NonNullable<Feat['increase']>)=>'Increase '+(x.abilities?.length?'your '+named(x.abilities,' or ')+' score':
  'one ability score of your choice')+' by '+x.amount+', to a maximum of '+x.max+'.'
function readIncrease(text:string):Feat['increase']{
  const m=/^Increase (?:one ability score of your choice|your (.+) score) by (\d+), to a maximum of (\d+)\.$/.exec(text)
  const abilities=m?.[1]?abilityList(m[1]):[]
  const found=m&&abilities?{...(abilities.length?{abilities}:{}),amount:Number(m[2]),max:Number(m[3])}:undefined
  return found&&increaseText(found)===text?found:undefined
}
function readPrerequisite(text:string):Feat['prerequisite']{
  const result:NonNullable<Feat['prerequisite']>={},other:string[]=[]
  for(const part of text.split(/, (?!(?:or )?(?:Strength|Dexterity|Constitution|Intelligence|Wisdom|Charisma) (?:or|\d))/)){
    const level=/^Level (\d+)\+$/.exec(part),score=/^(.+) (\d+)\+$/.exec(part),abilities=score&&abilityList(score[1])
    if(level&&!result.level)result.level=Number(level[1])
    else if(abilities&&!result.score){result.abilities=abilities as Ability[];result.score=Number(score![2])}
    else other.push(part)
  }
  if(other.length)result.other=other.join(', ')
  return result
}
const writePrerequisite=(p:Feat['prerequisite'])=>[p?.level?'Level '+p.level+'+':'',
  p?.score?(named(p.abilities,' or ')||'Any ability')+' '+p.score+'+':'',p?.other].filter(Boolean).join(', ')
const featHead=new RegExp('^_('+featCategories.join('|')+') Feat(?: \\(Prerequisite: ([^()]+)\\))?_\\s*$')
export function parseFeat(source:string):Feat{
  const all=lines(source),first=all.findIndex(s=>s.trim()),head=featHead.exec(all[first]??'')
  const {intro,list}=readTraits(head?all.slice(first+1).join('\n'):source)
  const feat:Feat={schema:1,type:'feat',category:head?.[1],prerequisite:head?.[2]?readPrerequisite(head[2]):undefined,text:intro}
  if(list.some(b=>b.name==='Repeatable'))feat.repeatable=true
  const rise=list[0]?.name==='Ability Score Increase'?readIncrease(list[0].text):undefined
  if(rise)feat.increase=rise
  // Both are printed again from the structured values.
  feat.benefits=list.filter((b,i)=>!(rise&&i===0)&&!(b.name==='Repeatable'&&b.text===repeat&&i===list.length-1))
  return clean(feat)
}
export function renderFeat(f:Feat){
  const need=writePrerequisite(f.prerequisite),has=(name:string)=>f.benefits?.some(b=>b.name===name)
  const rise=f.increase?.amount&&f.increase.max&&!has('Ability Score Increase')?increaseText(f.increase):''
  return join([
    (f.category||need)&&'_'+(f.category?f.category+' ':'')+'Feat'+(need?' (Prerequisite: '+need+')':'')+'_',
    extraBullets(f.extra,':').join('\n'),f.text,
    ...writeNamed(rise?[{name:'Ability Score Increase',text:rise}]:[]),
    ...writeNamed(f.benefits),
    ...writeNamed(f.repeatable&&!has('Repeatable')?[{name:'Repeatable',text:repeat}]:[]),...extraSections(f.extra)])
}

// ---- Conditions
export function parseCondition(source:string):Condition{
  const {intro,list}=readTraits(source)
  return clean({schema:1,type:'condition',text:intro,effects:list})
}
export const renderCondition=(c:Condition)=>join([
  extraBullets(c.extra,':').join('\n'),c.text,...writeNamed(c.effects),...extraSections(c.extra)])

// ---- Random tables
const dash='—'
function readRange(cell:string,sides:number):Pick<TableRow,'min'|'max'>|undefined{
  const m=/^(\d+)(?: ?[-–—] ?(\d+))?$/.exec(cell)
  if(!m)return cell===dash||!cell?{}:undefined
  // On percentile tables 00 stands for 100.
  const value=(s:string)=>/^0+$/.test(s)&&sides===100?100:Number(s)
  const min=value(m[1])
  return {min,max:m[2]?value(m[2]):min}
}
const bar=(s:string)=>s.replace(/(?<!\\)\|/g,'\\|')
/** Reads the first Markdown table. Text around it is kept in `text`. */
export function parseTable(source:string):Table{
  const all=lines(source),start=all.findIndex((line,i)=>isRow(line)&&isRule(all[i+1]))
  const table:Table={schema:1,type:'table'}
  if(start<0)return clean({...table,text:tidy(source)})
  let end=start+2
  while(end<all.length&&isRow(all[end]))end++
  const head=cells(all[start]),body=all.slice(start+2,end).map(cells)
  const dice=/^\d*d\d+(?: ?[+-] ?\d+)?$/i.test(head[0])&&parseDice(head[0])?head[0]:undefined
  const sides=Number(dice?.toLowerCase().split('d')[1]?.match(/^\d+/)?.[0])
  const ranges=dice?body.map(row=>readRange(row[0],sides)):[]
  // A first column that is not made of numbers is read as text, so nothing is guessed.
  const rolled=!!dice&&head.length>1&&ranges.every(Boolean)
  const from=rolled?1:0
  const text=tidy([...all.slice(0,start),'',...all.slice(end)].join('\n'))
  return clean({...table,...(rolled?{dice}:{}),columns:head.slice(from),
    rows:body.map((row,i)=>({...(rolled?ranges[i]:{}),text:row.slice(from).join(' | ')})),text})
}
export function renderTable(t:Table){
  const many=(t.columns?.length??0)>1,head=t.columns?.length?t.columns:['Result']
  const rows=(t.rows??[]).map(r=>{
    const range=r.min===undefined?dash:r.max===undefined||r.max===r.min?String(r.min):r.min+'-'+r.max
    const text=r.text??''
    return [...(t.dice?[range]:[]),...(many?cells(text):[bar(text)])]
  })
  return join([t.text,rows.length?writeTable([...(t.dice?[t.dice]:[]),...head.map(bar)],rows):t.dice&&'Dice: '+t.dice,
    extraBullets(t.extra,':').join('\n'),...extraSections(t.extra)])
}
