// Every choice a character makes on the way to its level: skills, feats, subclass, fighting style, invocations and so on.
// Read from the class, subclass and species text, so homebrew asks its questions too. SRD 5.2.1. No DOM.
import {abilities as A,countLevels,derive,picked,skills,subclassIn} from './engine.ts'
import {origin} from './catalog.ts'
import type {Hero} from './draft.ts'
import {list,names,optionBrew,type Catalog} from './lists.ts'
import type {BrewOf,Feature} from '../../homebrew/schema.ts'

export type ChoiceKind='feat'|'skill'|'expertise'|'option'|'spell'|'language'|'subclass'|'mastery'|'raise'
export type Choice={
  /** "Fighter/4/Ability Score Improvement". What a pick asks in turn comes after a ">". */ id:string,
  /** The class or species that asks, and its level there. */ source:string,at:number,
  /** The character level at which it was made. */ level:number,
  name:string,kind:ChoiceKind,count:number,from:()=>string[],
  /** The same pick may be made more than once. */ repeat?:(pick:string)=>boolean,
  /** For `raise`: how much each pick adds, and how high a score may go. */ amount?:number,max?:number,
  /** Not a choice: the rules give exactly these. */ auto?:string[],
  /** Where the name of a pick is explained. */ group?:string
}

export const languages=['Common Sign Language','Draconic','Dwarvish','Elvish','Giant','Gnomish','Goblin','Halfling','Orc']
export const rareLanguages=['Abyssal','Celestial','Deep Speech','Druidic','Infernal','Primordial','Sylvan',"Thieves' Cant",'Undercommon']
export const anyTool='A tool'

const numbers:Record<string,number>={one:1,two:2,three:3,four:4}
/** Names of the options in a text: "_**Protector.**_ Trained for…" */
const optionsIn=(text='')=>[...text.matchAll(/(?:^|\n)[_*]{2,3}([^_*\n]+?)\.[_*]{2,3} /g)].map(m=>m[1])
/** First cells of the first table in a text. */
const tableIn=(text='')=>[...text.matchAll(/^\| *([^|\n]+?) *\|/gm)].map(m=>m[1]).slice(1).filter(s=>!/^-+$/.test(s))
/** "#### Name" sections of a longer list, with their text. */
export const sectionsIn=(text='')=>text.split(/^#### /m).slice(1).map(s=>{
  const [name,...rest]=s.split('\n')
  return {name:name.trim(),text:rest.join('\n').trim()}
})

type Ask=Omit<Choice,'id'|'source'|'at'|'level'|'name'>
type Where={c:Hero,data:Catalog,klass:string,feature:Feature,/** Levels in this class now. */ count:number,brew?:BrewOf<'class'>}

const allSkills=Object.keys(skills)
const skillAsk=(count:number,from:string[]=allSkills):Ask=>({kind:'skill',count,from:()=>from})
const expertiseAsk=(c:Hero,count:number,from:string[]=allSkills):Ask=>
  ({kind:'expertise',count,from:()=>from.filter(s=>c.proficient.includes(s)||c.expertise.includes(s))})
const optionAsk=(from:string[],count=1):Ask=>({kind:'option',count,from:()=>from})

type Spell={title:string,level?:number,classes?:string[],ritual?:boolean,id?:string}
export const spellsOf=(data:Catalog,c:Hero):Spell[]=>list(data,c,'spells')
/** Spells of these class lists and levels. Without lists every spell counts. */
export const spellsFrom=(data:Catalog,c:Hero,lists:string[]|undefined,min:number,max=min)=>
  spellsOf(data,c).filter(s=>s.level!==undefined&&s.level>=min&&s.level<=max&&(!lists||s.classes?.some(k=>lists.includes(k)))).map(s=>s.title)
const spellAsk=(w:Pick<Where,'c'|'data'>,count:number,lists:string[]|undefined,min:number,max=min):Ask=>
  ({kind:'spell',count,group:'spells',from:()=>spellsFrom(w.data,w.c,lists,min,max)})

export const score=(c:Hero,ability:string)=>{const i=A.indexOf(ability);return (c.scores[i]??10)+(c.bonus[i]??0)}
const fullName:Record<string,string>={Strength:'STR',Dexterity:'DEX',Constitution:'CON',Intelligence:'INT',Wisdom:'WIS',Charisma:'CHA'}

/** What a feat still asks for, or an empty text. Only what can be checked is checked. */
export function featProblem(c:Hero,data:Catalog,title:string,level=c.levels.length):string{
  const brew=optionBrew(data,c,'feats',title,'feat'),p=brew?.prerequisite
  if(!p)return ''
  const wanted=p.level??Number(/Level (\d+)\+/.exec(p.other??'')?.[1]??0)
  if(level<wanted)return 'level '+wanted
  const written=/((?:\w+, )*\w+(?:,? or \w+)?) (\d+)\+/.exec((p.other??'').replace(/Level \d+\+,? ?/,''))
  const need=p.abilities?.length?p.abilities:(written?.[1].split(/, | or /)??[]).map(n=>fullName[n]).filter(Boolean)
  const least=p.score??Number(written?.[2]??13)
  if(need.length&&!need.some(a=>score(c,a)>=least))return need.join(' or ')+' '+least
  if(/Spellcasting Feature/i.test(p.other??'')&&!derive(c).casters.length)return 'a class that casts spells'
  if(/Fighting Style Feature/i.test(p.other??'')&&!hasStyle(c,data))return 'the Fighting Style feature'
  return ''
}
const hasStyle=(c:Hero,data:Catalog)=>Object.entries(countLevels(c.levels)).some(([k,n])=>
  optionBrew(data,c,'classes',k,'class')?.features?.some(f=>f.level<=n&&f.name==='Fighting Style'))
const categoryOf=(c:Hero,data:Catalog,title:string)=>optionBrew(data,c,'feats',title,'feat')?.category
const canRepeat=(c:Hero,data:Catalog)=>(title:string)=>!!optionBrew(data,c,'feats',title,'feat')?.repeatable
const featAsk=({c,data}:Pick<Where,'c'|'data'>,categories:string[],level:number,options:string[]=[]):Ask=>({
  kind:'feat',count:1,group:'feats',repeat:canRepeat(c,data),
  // A feat without a category is a rule the DM wrote. It is offered wherever a General feat is, and the DM decides.
  from:()=>[...names(list(data,c,'feats')).filter(t=>categories.includes(categoryOf(c,data,t)??'General')&&!featProblem(c,data,t,level)),...options]
})

function weaponsFor(w:Pick<Where,'c'|'data'|'klass'>){
  return list(w.data,w.c,'equipment').filter(r=>{
    if(!r.group?.includes('Weapons'))return false
    if(w.klass==='Barbarian')return /Melee/.test(r.group)
    if(w.klass==='Rogue'&&/Martial/.test(r.group))return /Finesse|Light/.test(r.stats?.Properties??r.brew?.weapon?.properties?.join()??'')
    return true
  }).map(r=>r.title)
}

const column=(brew:BrewOf<'class'>|undefined,name:RegExp,n:number)=>Number(brew?.resources?.find(r=>name.test(r.name))?.values[n-1]?.match(/^\d+/)?.[0]??0)
const extra=(brew:BrewOf<'class'>|undefined,label:string)=>sectionsIn(brew?.extra?.find(x=>x.label===label)?.text)

const damaging=/\d+d\d+ \w+ damage/
/** Warlock cantrips the character knows that deal damage. */
const blasts=(c:Hero,data:Catalog)=>list(data,c,'spells').filter(s=>s.level===0&&c.spells.includes(s.title)&&s.classes?.includes('Warlock')&&damaging.test(s.body)).map(s=>s.title)

const onBlasts=['Agonizing Blast','Repelling Blast','Eldritch Spear']
export function invocationProblem(c:Hero,data:Catalog,text:string,own:string[]){
  const p=/_Prerequisite: (.+?)_/.exec(text)?.[1]
  if(!p)return ''
  const level=Number(/Level (\d+)\+ Warlock/.exec(p)?.[1]??0),other=/, (.+?) Invocation/.exec(p)?.[1]
  if((countLevels(c.levels).Warlock??0)<level)return 'Warlock level '+level
  if(other&&!own.includes(other))return other
  return /Cantrip That Deals Damage/.test(p)&&!blasts(c,data).length?'a Warlock cantrip that deals damage':''
}
function invocationAsk({c,data,brew,feature}:Where):Ask{
  const n=feature.level,all=extra(brew,'Eldritch Invocation Options')
  return {
    kind:'option',count:column(brew,/^Eldritch Invocations$/,n)-(n>1?column(brew,/^Eldritch Invocations$/,n-1):0),
    from:()=>{
      const own=allInvocations(c)
      return all.filter(x=>!invocationProblem(c,data,x.text,own)).map(x=>x.name)
    },
    // Each time asks for another cantrip, so it ends when none is left.
    repeat:pick=>/\*\*Repeatable/.test(all.find(x=>x.name===pick)?.text??'')&&
      (!onBlasts.includes(pick)||allInvocations(c).filter(p=>p===pick).length<blasts(c,data).length)
  }
}
export const allInvocations=(c:Hero)=>Object.keys(c.growth).filter(k=>/^Warlock\/\d+\/Eldritch Invocations$/.test(k)).flatMap(k=>picked(c,k))

/** Features that ask something of their own, by name. The rest is read from the text. */
const special:Record<string,(w:Where)=>Ask|Ask[]|undefined>={
  'Ability Score Improvement':w=>featAsk(w,['General','Origin','Fighting Style'],levelAt(w.c,w.klass,w.feature.level)),
  'Epic Boon':w=>featAsk(w,['Epic Boon','General','Origin','Fighting Style'],levelAt(w.c,w.klass,w.feature.level)),
  'Fighting Style':w=>featAsk(w,['Fighting Style'],1,optionsIn(w.feature.text)),
  'Additional Fighting Style':w=>featAsk(w,['Fighting Style'],1),
  Expertise:w=>expertiseAsk(w.c,2),
  'Weapon Mastery':w=>({kind:'mastery',group:'equipment',from:()=>weaponsFor(w),
    count:column(w.brew,/^Weapon Mastery$/,w.feature.level)||numbers[/(\w+) kinds/.exec(w.feature.text??'')?.[1]??'two']||2}),
  'Primal Knowledge':w=>skillAsk(1,w.brew?.skills?.from),
  'Bonus Proficiencies':()=>skillAsk(3),
  'Magical Discoveries':w=>spellAsk(w,2,['Cleric','Druid','Wizard'],0,derive(w.c).casters.find(x=>x.name===w.klass)?.top??3),
  'Deft Explorer':w=>[expertiseAsk(w.c,1),{kind:'language',count:2,from:()=>[...languages,...rareLanguages]}],
  Scholar:w=>expertiseAsk(w.c,1,['Arcana','History','Investigation','Medicine','Nature','Religion']),
  Druidic:()=>({kind:'language',count:1,from:()=>['Druidic'],auto:['Druidic']}),
  "Thieves' Cant":()=>[{kind:'language',count:1,from:()=>["Thieves' Cant"],auto:["Thieves' Cant"]},
    {kind:'language',count:1,from:()=>[...languages,...rareLanguages]}],
  Metamagic:w=>optionAsk(extra(w.brew,'Metamagic Options').map(x=>x.name),2),
  'Elemental Affinity':()=>optionAsk(['Acid','Cold','Fire','Lightning','Poison']),
  'Circle of the Land Spells':()=>optionAsk(['Arid','Polar','Temperate','Tropical']),
  'Fiendish Resilience':()=>optionAsk(['Acid','Bludgeoning','Cold','Fire','Lightning','Necrotic','Piercing','Poison','Psychic','Radiant','Slashing','Thunder']),
  'Mystic Arcanum':w=>spellAsk(w,1,['Warlock'],(w.feature.level+1)/2),
  'Spell Mastery':w=>[1,2].map(n=>optionAsk(inBook(w,n,true))),
  'Signature Spells':w=>optionAsk(inBook(w,3),2),
  'Primal Champion':()=>({kind:'raise',count:2,amount:4,max:25,from:()=>['STR','CON'],auto:['STR','CON']}),
  'Body and Mind':()=>({kind:'raise',count:2,amount:4,max:25,from:()=>['DEX','WIS'],auto:['DEX','WIS']})
}
const inBook=({c,data}:Where,level:number,action=false)=>list(data,c,'spells').filter(s=>s.level===level&&c.spells.includes(s.title)&&
  s.classes?.includes('Wizard')&&(!action||castingAction(data,c,s.title))).map(s=>s.title)
const castingAction=(data:Catalog,c:Hero,title:string)=>(optionBrew(data,c,'spells',title,'spell')?.casting?.unit??'Action')==='Action'

/** Questions that homebrew asks in the words of the rules. */
function fromText(text=''):Ask|undefined{
  const n=(word='one')=>numbers[word.toLowerCase()]??1
  if(/\bone of the following\b[^.]*\b(?:choice|options?|benefits?|roles?)\b/i.test(text)){
    const found=optionsIn(text)
    if(found.length>1)return optionAsk(found)
  }
  if(/\bchoose (?:an?|the kind of|your) [\w ]+ from the table\b/i.test(text)){
    const found=tableIn(text)
    if(found.length>1)return optionAsk(found)
  }
  const named=/\bproficiency in the ([A-Z][^.]*?),? or ([A-Z][\w ]+?) skill\b/.exec(text)
  if(named){
    const from=[...named[1].split(/, /),named[2]].filter(s=>allSkills.includes(s))
    if(from.length>1)return skillAsk(1,from)
  }
  const any=/\bproficiency (?:in|with) (one|two|three|four) skills? of your choice\b/i.exec(text)
  if(any)return skillAsk(n(any[1]))
}

/** The character level at which the nth level of a class was taken. */
export function levelAt(c:Hero,klass:string,n:number){
  let seen=0
  for(const [i,name] of c.levels.entries())if(name===klass&&++seen===n)return i+1
  return c.levels.length
}

function entrySkill(brew:BrewOf<'class'>):Ask|undefined{
  const found=/proficiency in (one|two|three) skills? of your choice( from the)?/i.exec(brew.multiclass??'')
  return found?skillAsk(numbers[found[1].toLowerCase()],found[2]&&brew.skills?.from?.length?brew.skills.from:allSkills):undefined
}

function ofClass(c:Hero,data:Catalog,klass:string,count:number):Choice[]{
  const brew=optionBrew(data,c,'classes',klass,'class'),out:Choice[]=[]
  const add=(at:number,name:string,ask:Ask|Ask[]|undefined)=>[ask??[]].flat().forEach((x,i)=>{
    if(x.count>0)out.push({...x,id:klass+'/'+at+'/'+name+(i?' '+(i+1):''),source:klass,at,level:levelAt(c,klass,at),name})
  })
  const first=c.levels[0]===klass
  if(brew){
    if(first)add(1,'Skills',brew.skills?.choose?skillAsk(brew.skills.choose,brew.skills.from?.length?brew.skills.from:allSkills):undefined)
    else add(1,'Skill on joining',entrySkill(brew))
  }
  const parented=list(data,c,'subclasses').filter(r=>r.parent===klass)
  const when=brew?.subclassLevels?.[0]??3,subclass=subclassIn(c,klass)
  if(count>=when&&(parented.length||subclass))add(when,'Subclass',{kind:'subclass',count:1,group:'subclasses',from:()=>names(parented)})
  const own=count>=when&&subclass?optionBrew(data,c,'subclasses',subclass,'subclass'):undefined
  const features=[...brew?.features??[],...own?.features??[]].filter(f=>f.level<=count)
  const invocations=brew?.resources?.find(r=>r.name==='Eldritch Invocations')
  for(const feature of features){
    const w:Where={c,data,klass,feature,count,brew}
    if(feature.name==='Eldritch Invocations')continue
    add(feature.level,feature.name,Object.hasOwn(special,feature.name)?special[feature.name](w):fromText(feature.text))
  }
  // These two grow by the table and not by a feature of their own.
  for(let n=1;n<=count;n++){
    if(invocations)add(n,'Eldritch Invocations',invocationAsk({c,data,klass,count,brew,feature:{level:n,name:''}}))
    const more=n>1?column(brew,/^Weapon Mastery$/,n)-column(brew,/^Weapon Mastery$/,n-1):0
    if(more>0)add(n,'Weapon Mastery',{kind:'mastery',group:'equipment',count:more,from:()=>weaponsFor({c,data,klass})})
  }
  return out
}

function ofSpecies(c:Hero,data:Catalog):Choice[]{
  const brew=optionBrew(data,c,'species',c.species,'species'),out:Choice[]=[]
  const add=(name:string,ask:Ask|undefined)=>{if(ask)out.push({...ask,id:c.species+'/1/'+name,source:c.species,at:1,level:1,name})}
  for(const trait of brew?.traits??[]){
    const text=trait.text??''
    if(/\bOrigin feat of your choice\b/i.test(text))add(trait.name,featAsk({c,data},['Origin'],1))
    // Which ancestor a Goliath has also names a benefit: "Cloud's Jaunt (Cloud Giant)".
    else add(trait.name,fromText(text)??(c.species==='Goliath'&&trait.name==='Giant Ancestry'?optionAsk(optionsIn(text)):undefined))
  }
  if(c.species)out.push({id:'Languages/1/Languages',source:'Character',at:1,level:1,name:'Languages',kind:'language',count:2,from:()=>languages})
  return out
}

/** What a pick asks in turn: a feat its spells or scores, an invocation its cantrip. */
function nested(c:Hero,data:Catalog,parent:Choice,pick:string,nth:number):Choice[]{
  const base={source:parent.source,at:parent.at,level:parent.level},id=parent.id+'>'+pick+(nth?' #'+(nth+1):'')
  const make=(name:string,ask:Ask,more=''):Choice=>({...ask,...base,id:id+more,name:pick+' · '+name})
  if(parent.kind==='option'){
    if(pick==='Lessons of the First Ones')return [make('Origin feat',featAsk({c,data},['Origin'],parent.level))]
    if(onBlasts.includes(pick))return [make('Cantrip',{...optionAsk(blasts(c,data)),group:'spells'})]
    if(pick==='Pact of the Tome')return [make('Cantrips',spellAsk({c,data},3,undefined,0)),make('Rituals',
      {kind:'spell',count:2,group:'spells',from:()=>spellsOf(data,c).filter(s=>s.level===1&&s.ritual).map(s=>s.title)},'>Rituals')]
    return []
  }
  if(parent.kind!=='feat')return []
  if(pick==='Blessed Warrior')return [make('Cleric cantrips',spellAsk({c,data},2,['Cleric'],0))]
  if(pick==='Druidic Warrior')return [make('Druid cantrips',spellAsk({c,data},2,['Druid'],0))]
  if(pick==='Skilled')return [make('Skills or tools',{...skillAsk(3,[...allSkills,anyTool]),repeat:p=>p===anyTool})]
  if(pick==='Ability Score Improvement')return [make('Scores',{kind:'raise',count:2,amount:1,max:20,from:()=>A,repeat:()=>true})]
  const magic=/^Magic Initiate(?: \((\w+)\))?$/.exec(pick)
  if(magic){
    const lists=['Cleric','Druid','Wizard'],chosen=magic[1]??picked(c,id)[0]
    return [...(magic[1]?[]:[make('Spell list',optionAsk(lists))]),
      ...(chosen&&lists.includes(chosen)?[make('Two '+chosen+' cantrips',spellAsk({c,data},2,[chosen],0),'>Cantrips'),
        make('Level 1 '+chosen+' spell',spellAsk({c,data},1,[chosen],1),'>Spell')]:[])]
  }
  const more=optionBrew(data,c,'feats',pick,'feat')?.increase
  return more?.amount?[make('Score',{kind:'raise',count:1,amount:more.amount,max:more.max??20,from:()=>more.abilities?.length?more.abilities:A})]:[]
}

/** All choices of this character, made or not, in the order of its levels. Under each stands what its picks ask. */
export function choices(c:Hero,data:Catalog):Choice[]{
  const out:Choice[]=[],feat=origin(c.background).feat
  const add=(x:Choice,depth=0)=>{
    out.push(x)
    if(depth>3)return
    const picks=picked(c,x.id)
    picks.forEach((p,i)=>nested(c,data,x,p,picks.slice(0,i).filter(q=>q===p).length).forEach(y=>add(y,depth+1)))
  }
  const roots=Object.entries(countLevels(c.levels)).flatMap(([k,n])=>ofClass(c,data,k,n))
  const given:Choice={id:'Background/1/Feat',source:c.background,at:1,level:1,name:c.background,kind:'feat',count:1,from:()=>[feat]}
  ofSpecies(c,data).forEach(x=>add(x))
  if(feat)nested(c,data,given,feat,0).forEach(x=>add(x,1))
  roots.map((x,i)=>({x,i})).sort((a,b)=>a.x.level-b.x.level||a.i-b.i).forEach(({x})=>add(x))
  return out
}

/** What can be picked now: without what the character has from elsewhere. */
export function offers(c:Hero,x:Choice):string[]{
  const own=picked(c,x.id),elsewhere=Object.keys(c.growth).filter(k=>k!==x.id).flatMap(k=>picked(c,k).map(p=>[k,p]))
  const held:Partial<Record<ChoiceKind,string[]>>={feat:c.feats,skill:c.proficient,expertise:c.expertise,spell:c.spells,
    language:words(c.languages),mastery:words(c.mastery)}
  const settled=x.level<=c.settled
  const taken=(p:string)=>x.repeat?.(p)?false:
    x.kind==='option'?elsewhere.some(([k,q])=>q===p&&sameQuestion(k,x.id)):!settled&&!!held[x.kind]?.includes(p)&&p!==anyTool
  return [...new Set(x.from())].filter(p=>own.includes(p)||!taken(p)&&(x.kind!=='raise'||score(c,p)<(x.max??20)))
}
// Metamagic of level 10 may not repeat that of level 2.
const sameQuestion=(a:string,b:string)=>a.replace(/\/\d+\//,'/').replace(/ \d+$/,'')===b.replace(/\/\d+\//,'/').replace(/ \d+$/,'')
export const words=(text:string)=>text.split(/[,;\n]+/).map(s=>s.trim()).filter(Boolean)

/** What was picked for a choice. A subclass may also stand on the sheet without having been asked here. */
export const made=(c:Hero,x:Choice)=>{
  const own=picked(c,x.id),subclass=x.kind==='subclass'&&!own.length?subclassIn(c,x.source):''
  return subclass?[subclass]:own
}
/** Choices still to be made. What happened before the sheet kept track counts as made by hand. */
export const openChoices=(c:Hero,data:Catalog,all=choices(c,data))=>
  all.filter(x=>x.level>c.settled&&!x.auto&&made(c,x).length<Math.min(x.count,room(c,x)))
// Nobody can pick three when two are left.
const room=(c:Hero,x:Choice)=>{const n=offers(c,x);return n.some(p=>x.repeat?.(p))?x.count:n.length}
