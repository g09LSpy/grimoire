import type {VaultRecord} from '../sync/vault.ts'
import {descriptors,typeOf,version,type Brew,type BrewType,type Extra,type Item,type Monster} from './schema.ts'
import {usable,validate,type Issue} from './validate.ts'
import {keep,normalise,notableSaves,parseMonster,printed,readAC,readCR,readHP,readImmunities,readKind,readSenses,readSix,
  readSize,readSkills,readSpeeds,renderMonster} from './monster-text.ts'
import {parseSpell,renderSpell} from './spell-text.ts'
import {finishItem,groupOf,merge,parseItem,readAttunement,readGroup,readPrice,readProperties,readRarity,readWeaponDamage,readWeight,
  renderItem,writeAttunement,writeProperties,writeRarity,writeWeaponDamage,writeWeight} from './item-text.ts'
import {parseClass,parseSubclass,renderClass,renderSubclass} from './class-text.ts'
import {parseBackground,parseCondition,parseFeat,parseSpecies,parseTable,renderBackground,renderCondition,renderFeat,renderSpecies,
  renderTable} from './option-text.ts'
import {commas,digits,extraBullets,extraSections,join,keeps,clean} from './text.ts'

type Source=Pick<VaultRecord,'kind'|'title'|'body'|'fields'>
type Fields=Record<string,unknown>
export type Mirror={fields:Fields,body:string,group:string}

// ---- Structured data to the flat 0.7.0 fields
const extraOf=(b:Brew,label:string)=>b.extra?.find(x=>x.label===label)?.text??''
const labels:Record<string,string>={speed:'Speed',scores:'Ability scores',saves:'Saving Throws',skills:'Skills',
  senses:'Senses',size:'Size'}
/** The description of an entry as Markdown, in the layout 0.7.0 and the SRD library use. */
export function body(brew:Brew,title=''):string{
  switch(brew.type){
    case 'monster':return renderMonster(brew)
    case 'spell':return renderSpell(brew)
    case 'item':return renderItem(brew)
    case 'species':return renderSpecies(brew)
    case 'class':return renderClass(brew,title||'Class')
    case 'subclass':return renderSubclass(brew)
    case 'background':return renderBackground(brew)
    case 'feat':return renderFeat(brew)
    case 'condition':return renderCondition(brew)
    case 'table':return renderTable(brew)
    case 'recipe':return join([brew.text,extraBullets(brew.extra,':').join('\n'),...extraSections(brew.extra)])
  }
}
/** What 0.7.0 would have written for this entry. It saves an empty string for a field left blank. */
export function mirror(brew:Brew,title=''):Mirror{
  const text=body(brew,title),blank=(v:unknown)=>v??''
  if(brew.type==='monster'){
    const words=Object.fromEntries(Object.entries(printed).map(([key,write])=>[key,write(brew)||extraOf(brew,labels[key]??'')]))
    return {body:text,group:brew.creature??'',fields:{...words,alignment:blank(brew.alignment),cr:brew.cr??extraOf(brew,'CR'),
      xp:blank(brew.xp),ac:blank(brew.ac),hp:blank(brew.hp),initiative:blank(brew.initiative)}}
  }
  if(brew.type==='item'){
    const group=groupOf(brew)
    return {body:text,group,fields:{group,weight:brew.weight===undefined?extraOf(brew,'Weight'):writeWeight(brew.weight),
      price:blank(brew.price),rarity:writeRarity(brew)||extraOf(brew,'Rarity'),
      damage:writeWeaponDamage(brew.weapon?.damage)||extraOf(brew,'Damage'),
      properties:writeProperties(brew.weapon)||extraOf(brew,'Properties'),requirements:blank(brew.requirements),
      attunement:writeAttunement(brew)||extraOf(brew,'Attunement'),charges:blank(brew.charges)}}
  }
  if(brew.type==='recipe'){
    return {body:text,group:'',fields:{item:blank(brew.output),materials:blank(brew.materials),tools:blank(brew.tools),
      cost:blank(brew.cost),days:blank(brew.days),progress:blank(brew.progress)}}
  }
  const group=descriptors[brew.type].group!
  return {body:text,group,fields:{group}}
}

// ---- Flat fields to structured data
const string=(v:unknown)=>typeof v==='string'?v.trim():typeof v==='number'&&Number.isFinite(v)?String(v):''
// Names used before 0.7.0, when every field was free text.
const aliases:Partial<Record<BrewType,Record<string,string>>>={
  monster:{AC:'ac',HP:'hp',CR:'cr',Initiative:'initiative'},item:{Weight:'weight',Value:'price'}
}
/** Whether an older name of a field, such as AC, stands for structured data of this type. */
export const isOlderName=(type:BrewType,key:string)=>Object.hasOwn(aliases[type]??{},key)
type Reader=(text:string)=>Partial<Brew>|undefined
const whole=(key:string):Reader=>s=>/^[+-]?[\d,]+$/.test(s)&&Number.isSafeInteger(digits(s))?{[key]:digits(s)} as Partial<Brew>:undefined
const words=(key:string):Reader=>s=>({[key]:s}) as Partial<Brew>
const tagged=(key:string):Reader=>s=>({[key]:commas(s)}) as Partial<Brew>
const monsterReaders:Record<string,[string,Reader]>={
  type:['Creature type',readKind],size:['Size',readSize],alignment:['Alignment',words('alignment')],
  cr:['CR',readCR],xp:['XP',whole('xp')],
  ac:['AC',readAC],hp:['HP',readHP],
  initiative:['Initiative',whole('initiative')],speed:['Speed',readSpeeds],
  scores:['Ability scores',s=>{const scores=readSix(s);return scores&&{scores}}],
  saves:['Saving Throws',s=>{const saves=readSix(s);return saves&&{saves}}],
  skills:['Skills',readSkills],senses:['Senses',readSenses],languages:['Languages',words('languages')],
  resistances:['Resistances',tagged('resistances')],
  immunities:['Immunities',readImmunities],vulnerabilities:['Vulnerabilities',tagged('vulnerabilities')]
}
const itemReaders:Record<string,[string,Reader]>={
  group:['Group',readGroup],
  weight:['Weight',s=>{const weight=/kg/i.test(s)?undefined:readWeight(s);return weight===undefined?undefined:{weight}}],
  price:['Cost',s=>{const price=/^\d+$/.test(s)?Number(s):readPrice(s);return price===undefined?undefined:{price}}],
  rarity:['Rarity',readRarity],damage:['Damage',s=>{const damage=s==='—'?[]:readWeaponDamage(s);return damage&&{weapon:{damage}}}],
  properties:['Properties',s=>{const weapon=readProperties(s);return weapon&&{weapon}}],requirements:['Requirements',words('requirements')],
  attunement:['Attunement',readAttunement],charges:['Charges',whole('charges')]
}
const readers:Partial<Record<BrewType,Record<string,[string,Reader]>>>={monster:monsterReaders,item:itemReaders}
type Values={key:string,label:string,text:string}[]
/** The legacy values that hold something. A lower-case 0.7.0 field wins over its older name. */
function values(type:BrewType,fields:Fields):Values{
  const found:Values=[],known=readers[type]??{},older=Object.entries(aliases[type]??{})
  for(const [key,[label]] of Object.entries(known)){
    const now=string(fields[key]),before=older.filter(([,to])=>to===key).map(([from])=>[from,string(fields[from])]).find(([,v])=>v)
    if(now)found.push({key,label,text:now})
    if(before&&!now)found.push({key,label,text:before[1]})
    else if(before&&before[1]!==now)found.push({key:'',label:'Older '+before[0],text:before[1]})
  }
  return found
}
function readFields(type:BrewType,fields:Fields){
  let part:Partial<Brew>={}
  const extra:Extra[]=[],read:string[]=[]
  for(const {key,label,text} of values(type,fields)){
    const found=key&&text.length<=4000?readers[type]![key][1](text):undefined
    const value=found&&Object.fromEntries(Object.entries(found).filter(([,v])=>v!==undefined))
    if(value){part=type==='item'?merge(part as Partial<Item>,value as Partial<Item>):{...part,...value} as Partial<Brew>;read.push(key)}
    else extra.push({label,text})
  }
  return {part,extra,read}
}
function parseBody(type:BrewType,raw:string,title:string):Brew{
  const source=raw.replace(/\r\n?/g,'\n').replace(/\n(?:[ \t]*\n){2,}/g,'\n\n')
  switch(type){
    case 'monster':return parseMonster(source)
    case 'spell':return parseSpell(source)
    case 'item':return finishItem(parseItem(source))
    case 'species':return parseSpecies(source)
    case 'class':return parseClass(source,title)
    case 'subclass':return parseSubclass(source)
    case 'background':return parseBackground(source)
    case 'feat':return parseFeat(source)
    case 'condition':return parseCondition(source)
    case 'table':return parseTable(source)
    case 'recipe':return {schema:1,type,text:source.trim()}
  }
}
const plain=(type:BrewType,text:string)=>({schema:1,type,text}) as Brew
// These readers take whole lines or cells and leave the rest alone, and they rewrite values: 10 SP becomes 100 cp and
// 01-05 becomes 1-5. Comparing words would reject them.
const linewise:BrewType[]=['item','table','background']
/** Reads a description, or keeps it whole when structuring it would lose a single word. */
function readBody(type:BrewType,source:string,title:string):Brew{
  // Imported text can be hostile. Far beyond any real entry, it is shown but not analysed.
  if(source.length>400000||source.split('\n').some(line=>line.length>20000))return plain(type,source.trim())
  const parsed=parseBody(type,source,title)
  return linewise.includes(type)||keeps(normalise(source),body(parsed,title))?parsed:plain(type,source.trim())
}
/** The fields win over the description, because that is what 0.7.0 shows and counts with. */
function combine(type:BrewType,base:Brew,part:Partial<Brew>,extra:Extra[],read:string[],title:string):Brew{
  // 0.7.0 only stored the tiers it recognised. The description names the version each tier belongs to.
  const tiers=(base as Item).rarityNote
  if(tiers&&read.includes('rarity')&&keeps((part as Item).rarityNote??(part as Item).rarity??'',tiers)){
    const {rarity:_tier,rarityNote:_note,...rest}=part as Item
    part=rest as Partial<Brew>
    read=read.filter(k=>k!=='rarity')
  }
  const merged=(type==='item'?merge(base as Item,part as Partial<Item>):{...base,...part}) as Brew
  merged.extra=[...(base.extra??[])]
  for(const x of extra)if(!merged.extra.some(y=>y.label===x.label&&y.text===x.text))merged.extra.push(x)
  if(merged.type==='monster'){
    const m=merged as Monster,b=base as Monster
    if((part as Monster).saves)m.saves=notableSaves((part as Monster).saves!,m.scores)
    if(read.includes('type')&&!(part as Monster).tags&&b.tags)m.tags=b.tags
    if(read.includes('hp')&&b.hp!==undefined&&b.hp!==m.hp)delete m.hpFormula
    if(read.includes('ac')&&b.ac!==undefined&&b.ac!==m.ac)delete m.acNote
    if(read.includes('xp')&&b.xp!==undefined&&b.xp!==m.xp)delete m.xpLair
  }
  // Where the two disagree, the value from the description is kept beside the one in use.
  const now=mirror(clean(merged),title).fields,before=mirror(base,title).fields
  for(const key of read){
    const old=String(before[key]??''),label=readers[type]![key][0]
    if(!old||old===String(now[key]))continue
    const lost=[key==='hp'?(base as Monster).hpFormula:key==='ac'?(base as Monster).acNote:key==='xp'?(base as Monster).xpLair:undefined]
    keep(merged,'Description '+label,old+lost.filter(Boolean).map(x=>' ('+x+')').join(''))
  }
  return clean(merged)
}
function liftLegacy(type:BrewType,record:Source):{brew:Brew,issues:Issue[]}|undefined{
  const fields=record.fields&&typeof record.fields==='object'?record.fields:{},source=typeof record.body==='string'?record.body:''
  const issues:Issue[]=[]
  let brew:Brew
  if(type==='recipe'){
    const number=(key:string)=>typeof fields[key]==='number'&&Number.isFinite(fields[key])?fields[key]:undefined
    brew=clean({...plain(type,source.trim()),output:string(fields.item),materials:string(fields.materials),tools:string(fields.tools),
      cost:number('cost'),days:number('days'),progress:number('progress')} as Brew)
    for(const key of ['cost','days','progress'])if(string(fields[key])&&number(key)===undefined)
      keep(brew,key[0].toUpperCase()+key.slice(1),string(fields[key]))
  }else{
    const base=readBody(type,source,record.title),{part,extra,read}=readFields(type,fields)
    brew=combine(type,base,part,extra,read,record.title)
  }
  if(!usable(brew))brew=plain(type,source.trim())
  if(!usable(brew))return
  for(const x of brew.extra??[])if(x.label.length<60)
    issues.push({path:'extra',message:'“'+x.label+'” was kept as text: '+x.text.slice(0,80),level:'warning'})
  return {brew,issues}
}

// ---- Public conversions
export type Lifted=
  /** `stored`: the entry has structured data. `lifted`: built now from older fields and not saved yet.
   * `drift` names the older fields that no longer match, usually because an older version edited them. */
  {status:'stored'|'lifted',type:BrewType,brew:Brew,issues:Issue[],drift:string[]}|
  /** `readonly`: made by a newer version. `damaged`: structured data that cannot be read safely.
   * `other`: not structured homebrew. Show title, fields and body as they are and do not offer editing for the first two. */
  {status:'readonly'|'damaged'|'other',type?:BrewType,reason:string,issues:Issue[]}

/** The text of a class names the class. An older version could rename the entry and leave the text with the old name. */
function sameButForName(brew:Brew,text:string){
  const hole='\uE000',made=normalise(mirror(brew,hole).body),[start,next]=made.split(hole)
  if(!next||!text.startsWith(start))return false
  const end=text.indexOf(next,start.length)
  return end>=0&&made.split(hole).join(text.slice(start.length,end))===text
}
function drifted(brew:Brew,record:Source){
  const was=mirror(brew,record.title),fields=record.fields
  const changed=Object.keys(was.fields).filter(k=>k in fields&&String(fields[k]??'')!==String(was.fields[k]))
  const text=normalise(String(record.body??''))
  if(normalise(was.body)!==text&&!sameButForName(brew,text))changed.push('body')
  return changed
}
/** Structured data for a record. Reading never changes the record. With `rebuild`, stored structured data is ignored
 * and built again from the older fields, for example to accept an edit made by an older version. */
export function lift(record:Source,rebuild=false):Lifted{
  const type=typeOf(record),fields=record.fields??{},stored=fields.brew
  if(stored!==undefined&&!rebuild){
    const issues=validate(stored),brew=stored as Brew,newer=(stored as {schema?:unknown})?.schema
    if(typeof newer==='number'&&newer>version)
      return {status:'readonly',type,issues,reason:'This entry was made by a newer version of Grimoire. Update the app to edit it.'}
    if(issues.some(i=>i.shape)||!type||brew.type!==type)
      return {status:'damaged',type,issues,reason:'The structured data of this entry is damaged or belongs to another type.'}
    // Importing a pack gives records new ids and updates `item`, so that link is the one to trust.
    const linked=brew.type==='recipe'&&string(fields.item)&&fields.item!==brew.output?{...brew,output:string(fields.item)}:brew
    const safe=clean(structuredClone(linked))
    return {status:'stored',type,brew:safe,issues,drift:drifted(safe,record)}
  }
  if(!type)return {status:'other',issues:[],reason:'This entry is free text and has no structured form.'}
  const legacy=liftLegacy(type,record)
  if(!legacy)return {status:'other',type,issues:[],reason:'This entry is too large to structure.'}
  const {brew,issues}=legacy
  return {status:'lifted',type,brew,issues:[...validate(brew),...issues],drift:[]}
}

type Entry={id?:string,title:string,body:string,parent?:string,group?:string}
const official:Record<string,BrewType>={monsters:'monster',equipment:'item','magic-items':'item',spells:'spell',species:'species',
  classes:'class',subclasses:'subclass',backgrounds:'background',feats:'feat',conditions:'condition',tables:'table'}
const subclass=/^### .+? Subclass: (.+)$/m
/** Structured copy of an entry of the reference library. For `subclasses`, pass a class entry or a row of catalog().subclasses. */
export function fromOfficial(category:string,entry:Entry):{title:string,brew:Brew,derivedFrom?:string}{
  const type=Object.hasOwn(official,category)?official[category]:undefined
  if(!type)throw Error('There is no structured form for '+category+'.')
  let {title,body:text}=entry
  const cut=subclass.exec(text)
  if(type==='class'&&cut)text=text.slice(0,cut.index).trim()
  if(type==='subclass'&&cut){title=cut[1].trim();text=text.slice(cut.index+cut[0].length).trim()}
  let brew=parseBody(type,text,title)
  if(type==='subclass')brew={...brew,parent:entry.parent??entry.title} as Brew
  if(type==='item'&&entry.group&&category==='equipment')brew=finishItem(merge(readGroup(entry.group),brew as Item))
  return {title,brew,...(entry.id?{derivedFrom:entry.id}:{})}
}

/** The complete `fields` and `body` to save. Everything else on the record, such as derivedFrom, portrait, relations
 * and dossier, is kept. Call with undefined for a new entry. */
export function store(record:Source|undefined,title:string,brew:Brew):{kind:string,title:string,fields:Fields,body:string}{
  const bad=validate(brew).find(i=>i.shape)
  if(bad)throw Error(bad.message)
  const before=record?.fields??{},held=(before.brew as {schema?:unknown}|undefined)?.schema
  if(typeof held==='number'&&held>version)throw Error('This entry was made by a newer version of Grimoire. Update the app to edit it.')
  if(record&&typeOf(record)&&typeOf(record)!==brew.type)throw Error('This entry is a '+typeOf(record)+' and cannot become a '+brew.type+'.')
  const next=clean(structuredClone(brew)),{fields,body}=mirror(next,title),kept={...before}
  // Pre-0.7.0 names are now part of the structured data. The previous version stays in the history.
  for(const key of Object.keys(aliases[brew.type]??{}))delete kept[key]
  return {kind:record?.kind??descriptors[brew.type].kind,title,body,fields:{...kept,...fields,brew:next}}
}
/** Replaces the record ids a brew refers to, for imports and duplicates. */
export function relink(brew:Brew,target:(id:string)=>string):Brew{
  if(brew.type==='recipe'&&brew.output)return {...brew,output:target(brew.output)}
  if(brew.type==='table')return {...brew,rows:brew.rows?.map(r=>r.table?{...r,table:target(r.table)}:r)}
  return brew
}
