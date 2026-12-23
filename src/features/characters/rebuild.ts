// Turns a character sheet of the original workbench into a full sheet. Its own fields stay on the entry.
import type {VaultRecord as Row} from '../../sync/vault.ts'
import {abilities as A,classes,derive,skills} from './engine.ts'
import {heroFromEntry} from './convert.ts'
import type {Hero} from './draft.ts'
import type {Catalog} from './lists.ts'

const isSet=(v:unknown)=>v!==undefined&&v!==null&&String(v).trim()!==''
const numeric=(v:unknown)=>isSet(v)&&Number.isFinite(Number(v))?Number(v):undefined

/** True for an entry that carries the numbers of a workbench sheet and has no full sheet yet. */
export const isWorkbenchSheet=(r?:Row)=>!!r&&!r.fields.hero&&
  (A.some(a=>a in r.fields)||['Level','Casting ability','Slots 1','Hit dice'].some(k=>isSet(r.fields[k])))

const officialClass=(text:string)=>Object.keys(classes).find(k=>new RegExp('\\b'+k+'\\b','i').test(text))

// "Fighter (Champion) 5" or "Level 5 Fighter" names a known class. The level may also stand in its own field.
function levels(c:Hero,f:Record<string,unknown>,notes:string[]){
  const written=String(f['Class and levels']??''),level=numeric(f.Level)
  const parts=written.split(/[,/;]+/).map(p=>({name:officialClass(p),count:Number(/\d{1,2}/.exec(p)?.[0]||0)}))
  if(parts.length&&parts.every(p=>p.name)){
    const total=parts.reduce((n,p)=>n+p.count,0)
    if(!total&&level)parts[0].count=Math.max(1,level-parts.length+1)
    c.levels=parts.flatMap(p=>Array(Math.max(1,Math.min(20,p.count))).fill(p.name)).slice(0,20)
  }else if(level&&c.levels.length===1&&level<=20)c.levels=Array(Math.max(1,level)).fill(c.levels[0])
  if(level&&level!==c.levels.length)notes.push('Level says '+level+', the classes add up to '+c.levels.length+'.')
  c.rolls=c.levels.map(()=>0)
}

function training(c:Hero,f:Record<string,unknown>){
  if(!A.some(a=>a in f))return
  // Workbench scores already hold every increase, so nothing may be added again.
  c.method='Manual'
  c.scores=A.map((a,i)=>Math.trunc(numeric(f[a])??c.scores[i]))
  c.bonus=A.map(()=>0)
  const marked=(value:string)=>Object.keys(skills).filter(k=>f[k]===value)
  c.expertise=marked('Expertise')
  c.proficient=[...marked('Proficient'),...c.expertise]
}

// Keep a value that differs from what the rules give, and only then.
function override(c:Hero,key:string,wanted:number|undefined,read:(d:ReturnType<typeof derive>)=>number){
  delete c.overrides[key]
  if(wanted!==undefined&&read(derive(c))!==wanted)c.overrides[key]=wanted
}

function numbers(c:Hero,f:Record<string,unknown>){
  if(A.some(a=>a+' save' in f))for(const a of A){
    const d=derive(c)
    override(c,'save:'+a,d.mods[a]+(f[a+' save']==='Proficient'?d.pb:0),x=>x.saves[a])
  }
  override(c,'hp',numeric(f['Max HP']),d=>d.hp)
  override(c,'ac',numeric(f.AC),d=>d.ac)
  if('DEX' in f)override(c,'initiative',derive(c).mods.DEX+(numeric(f['Initiative bonus'])||0),d=>d.initiative)
}

function spellcasting(c:Hero,f:Record<string,unknown>){
  if(A.includes(String(f['Casting ability'])))c.casting=String(f['Casting ability'])
  const pact=/^(\d+) × level (\d+)/.exec(derive(c).pact)
  for(let i=1;i<=9;i++){
    const slots=numeric(f['Slots '+i])
    // The workbench had one table, so Pact Magic slots stand among the others.
    if(slots===undefined||(pact&&Number(pact[2])===i&&Number(pact[1])===slots))continue
    override(c,'slot:'+i,slots,d=>d.slots[i-1])
  }
}

function spells(c:Hero,text:string,data:Catalog,notes:string[]){
  const known=new Map(data.spells.map(s=>[s.title.toLowerCase(),s.title]))
  const rest:string[]=[]
  for(const part of text.split(/[\n,;•]+/)){
    const name=part.replace(/^[\s\-*]+/,'').replace(/\s*(\(.*\))?\s*\.?\s*$/,'').replace(/^(cantrips?|level \d|\d\w\w level)\s*:\s*/i,'')
    const title=known.get(name.toLowerCase())
    if(title)c.spells=[...new Set([...c.spells,title])]
    else if(part.trim())rest.push(part.trim())
  }
  if(rest.length)notes.push('Not in the spell list, kept under Features: '+rest.join(', '))
  return rest.join(', ')
}

const labelled=(label:string,value:unknown)=>isSet(value)?label+' · '+String(value):''

export type Rebuilt={hero:Hero,body:string,notes:string[]}
/** The sheet made from a workbench entry, and what the DM should check. */
export function rebuild(r:Row,data:Catalog):Rebuilt{
  const f=r.fields,c=heroFromEntry(r),notes:string[]=[]
  levels(c,f,notes)
  training(c,f)
  const text=(key:string)=>isSet(f[key])?String(f[key]):''
  // Do not fill in a species, background, origin feat or weapon the sheet never named.
  c.weapon=''
  c.species=text('Species')||text('Race')
  c.background=text('Background')
  if(!c.background)c.feats=[]
  c.subclass=text('Subclass')
  c.movement=text('Speed')
  c.hitDice=text('Hit dice')
  c.temporary=text('Temp HP')
  c.conditions=text('Conditions')
  c.languages=text('Proficiencies and languages')||c.languages
  c.equipment=text('Equipment and currency')
  c.goals=text('Personality and bonds')
  spellcasting(c,f)
  const spellNotes=spells(c,text('Cantrips and spells'),data,notes)
  c.features=[text('Features and traits'),labelled('Attacks',f['Attacks and damage']),labelled('Spells',spellNotes)]
    .filter(Boolean).join('\n\n')
  c.settled=c.levels.length
  numbers(c,f)
  const story=text('Backstory')
  const body=story&&!r.body.includes(story)?[r.body,'## Backstory\n'+story].filter(s=>s.trim()).join('\n\n'):r.body
  const fixed=Object.keys(c.overrides)
  if(fixed.length)notes.push('Kept as written because the 2024 rules give another number: '+fixed.join(', '))
  notes.push('Weapon and armour are not chosen yet: pick them under Equipment so attacks are worked out.')
  return {hero:c,body,notes}
}
