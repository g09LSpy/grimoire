// Growing: making and undoing choices, gaining and losing levels, multiclassing. What a choice gives is written on the sheet
// itself (scores, feats, skills, spells), and `growth` remembers where it came from. No DOM.
import {abilities as A,classFacts,countLevels,derive,picked,subclassIn} from './engine.ts'
import {origin} from './catalog.ts'
import {anyTool,choices,made,offers,openChoices,score,spellsFrom,words,type Choice,type ChoiceKind} from './choices.ts'
import type {Growth,Hero} from './draft.ts'
import {list,names,offered,optionBrew,type Catalog} from './lists.ts'
import {spellPlan} from './spell-plan.ts'

/** What later levels added to each score. */
export const raises=(c:Hero)=>A.map((_,i)=>Object.values(c.growth).reduce((sum,g)=>sum+(g.raise?.[i]??0),0))
/** The scores the character started with, before increases of later levels. */
export const startScores=(c:Hero)=>{const more=raises(c);return c.scores.map((n,i)=>n-more[i])}
export const setStart=(c:Hero,scores:number[])=>{const more=raises(c);c.scores=scores.map((n,i)=>n+more[i])}

const field:Partial<Record<ChoiceKind,'feats'|'proficient'|'expertise'|'spells'>>=
  {feat:'feats',skill:'proficient',expertise:'expertise',spell:'spells'}
const line:Partial<Record<ChoiceKind,'languages'|'mastery'>>={language:'languages',mastery:'mastery'}

const holds=(c:Hero,kind:ChoiceKind,p:string)=>{
  const f=field[kind],l=line[kind]
  return f?c[f].includes(p):l?words(c[l]).includes(p):false
}
function give(c:Hero,x:Pick<Choice,'kind'|'source'>,p:string){
  const f=field[x.kind],l=line[x.kind]
  if(p===anyTool||holds(c,x.kind,p))return
  if(f)c[f]=[...c[f],p]
  if(l)c[l]=[c[l].trim().replace(/,$/,''),p].filter(Boolean).join(', ')
  if(x.kind==='subclass')setPath(c,x.source,p)
}
/** Takes back what a pick gave, unless the character has it from somewhere else as well. */
function take(c:Hero,id:string,g:Growth,p:string){
  const other=Object.entries(c.growth).some(([k,h])=>k!==id&&h.kind===g.kind&&h.picks.includes(p))
  if(g.had?.includes(p)||other)return
  const o=origin(c.background)
  if(g.kind==='skill'&&o.skills.includes(p)||g.kind==='feat'&&o.feat===p)return
  const f=field[g.kind],l=line[g.kind]
  if(f)c[f]=c[f].filter(x=>x!==p)
  if(l&&words(c[l]).includes(p))c[l]=c[l].split(/,\s*/).filter(x=>x.trim()!==p).join(', ')
  if(g.kind==='subclass')setPath(c,sourceOf(id)[0],'')
}

/** Expertise goes with a skill that went. The choice that asked for it stands open again. `before` is what the character was proficient in. */
export function dropExpertise(c:Hero,before:string[]){
  const gone=before.filter(p=>!c.proficient.includes(p)&&c.expertise.includes(p))
  if(!gone.length)return
  c.expertise=c.expertise.filter(p=>!gone.includes(p))
  c.growth=Object.fromEntries(Object.entries(c.growth).map(([k,g]):[string,Growth]=>[k,g.kind==='expertise'?{...g,picks:g.picks.filter(p=>!gone.includes(p))}:g])
    .filter(([,g])=>g.kind!=='expertise'||g.picks.length))
}

/** "Witch/Warden/3/Subclass" is asked by the Witch/Warden at level 3. */
const sourceOf=(id:string):[source:string,at:number]=>{const m=/^(.*?)\/(\d+)\//.exec(id);return m?[m[1],Number(m[2])]:[id,0]}
/** True when whoever asked is homebrew that this vault does not have. It cannot say what it asked, so its choices stay. */
function silent(c:Hero,data:Catalog,id:string,asked:(id:string)=>boolean):boolean{
  const parent=Object.keys(c.growth).filter(k=>id.startsWith(k+'>')).sort((a,b)=>b.length-a.length)[0]
  if(parent){
    if(!asked(parent))return silent(c,data,parent,asked)
    const pick=id.slice(parent.length+1).split('>')[0].replace(/ #\d+$/,''),g=c.growth[parent]
    return g.kind==='feat'&&g.picks.includes(pick)&&!offered(data,c,'feats',pick)
  }
  const [source,at]=sourceOf(id),klass=countLevels(c.levels)[source]
  if(source==='Background')return !offered(data,c,'backgrounds',c.background)
  if(klass>=at){
    const sub=subclassIn(c,source)
    return !offered(data,c,'classes',source)||!!sub&&!offered(data,c,'subclasses',sub)
  }
  return source===c.species&&!offered(data,c,'species',source)
}

/** The old field names the subclass of the first class that has one, so older versions show it. */
export function setPath(c:Hero,klass:string,subclass:string){
  if(!Object.keys(c.paths).length&&c.subclass){
    const before=Object.keys(countLevels(c.levels)).find(k=>subclassIn(c,k)===c.subclass)
    if(before)c.paths={[before]:c.subclass}
  }
  const {[klass]:_old,...rest}=c.paths
  c.paths=subclass?{...rest,[klass]:subclass}:rest
  c.subclass=Object.keys(countLevels(c.levels)).map(k=>c.paths[k]).find(Boolean)??''
}

function raise(c:Hero,x:Choice,picks:string[]){
  const out=A.map(()=>0)
  for(const p of picks){
    const i=A.indexOf(p),room=(x.max??20)-score(c,p)-out[i]
    out[i]+=Math.max(0,Math.min(x.amount??1,room))
  }
  return out
}

/** Makes a choice, or makes it again. An empty list takes it back. */
export function choose(c:Hero,data:Catalog,x:Choice,picks:string[]){
  const before=Object.hasOwn(c.growth,x.id)?c.growth[x.id]:undefined,skills=c.proficient
  // What was on the sheet before this choice stays when the choice goes.
  const had=picks.filter(p=>before?.picks.includes(p)?before.had?.includes(p):holds(c,x.kind,p))
  if(before)undo(c,x.id)
  if(picks.length){
    const add=x.kind==='raise'?raise(c,x,picks):undefined
    if(add)c.scores=c.scores.map((n,i)=>n+add[i])
    c.growth={...c.growth,[x.id]:{kind:x.kind,picks:picks.slice(0,x.count),...(add?{raise:add}:{}),...(had.length?{had}:{})}}
    for(const p of picks.slice(0,x.count))if(!isOption(c,data,x,p))give(c,x,p)
  }
  dropExpertise(c,skills)
  reconcile(c,data)
}
// "Blessed Warrior" stands among the feats, but is none.
const isOption=(c:Hero,data:Catalog,x:Choice,p:string)=>x.kind==='feat'&&!names(list(data,c,'feats')).includes(p)

function undo(c:Hero,id:string){
  const g=c.growth[id]
  for(const p of g.picks)take(c,id,g,p)
  if(g.raise)c.scores=c.scores.map((n,i)=>n-(g.raise![i]??0))
  const {[id]:_gone,...rest}=c.growth
  c.growth=rest
}

/** Adds one pick, or takes it out when it was there. A full choice of one is replaced. */
export function pick(c:Hero,data:Catalog,x:Choice,p:string){
  const now=made(c,x)
  if(now.includes(p)&&!(x.repeat?.(p)&&now.length<x.count))return choose(c,data,x,now.filter((_,i)=>i!==now.lastIndexOf(p)))
  if(!offers(c,x).includes(p))return
  choose(c,data,x,now.length<x.count?[...now,p]:x.count===1?[p]:now)
}

/** Brings the choices in line with levels, species and background: gives what the rules give, takes back what no longer fits. */
export function reconcile(c:Hero,data:Catalog){
  c.settled=Math.min(c.settled,c.levels.length)
  for(let round=0;round<30;round++){
    const all=choices(c,data),byId=new Map(all.map(x=>[x.id,x]))
    const stray=Object.keys(c.growth).find(id=>!byId.has(id)&&!silent(c,data,id,k=>byId.has(k)))
    if(stray){
      const skills=c.proficient
      undo(c,stray);dropExpertise(c,skills)
      continue
    }
    const granted=origin(c.background).skills
    const twice=all.find(x=>x.kind==='skill'&&picked(c,x.id).some(p=>granted.includes(p)&&!c.growth[x.id].had?.includes(p)))
    if(twice){
      const left=picked(c,twice.id).filter(p=>!granted.includes(p))
      const g=c.growth[twice.id]
      c.growth={...c.growth,[twice.id]:{...g,picks:left}}
      continue
    }
    const due=all.find(x=>x.auto&&x.level>c.settled&&!Object.hasOwn(c.growth,x.id))
    if(!due)return
    const add=due.kind==='raise'?raise(c,due,due.auto!):undefined
    if(add)c.scores=c.scores.map((n,i)=>n+add[i])
    const had=due.auto!.filter(p=>holds(c,due.kind,p))
    c.growth={...c.growth,[due.id]:{kind:due.kind,picks:due.auto!,...(add?{raise:add}:{}),...(had.length?{had}:{})}}
    for(const p of due.auto!)give(c,due,p)
  }
}

/** Takes every choice back, to start over. */
export function forgetChoices(c:Hero){for(const id of Object.keys(c.growth))undo(c,id)}

/** Follows a tick on the sheet: a skill the DM ticks answers an open choice, one unticked opens it again. */
export function follow(c:Hero,data:Catalog){
  for(const [id,g] of Object.entries(c.growth)){
    if(!field[g.kind])continue
    const feats=g.kind==='feat'?names(list(data,c,'feats')):[]
    const left=g.picks.filter(p=>p===anyTool||holds(c,g.kind,p)||g.kind==='feat'&&!feats.includes(p))
    if(left.length===g.picks.length)continue
    if(left.length)c.growth={...c.growth,[id]:{...g,picks:left}}
    else{const {[id]:_gone,...rest}=c.growth;c.growth=rest}
  }
  reconcile(c,data)
}
export function adopt(c:Hero,data:Catalog,kind:ChoiceKind,p:string){
  const claimed=Object.values(c.growth).some(g=>g.kind===kind&&g.picks.includes(p))
  if(claimed||kind==='skill'&&origin(c.background).skills.includes(p))return
  // The choice with the fewest options goes first, so a free one stays free.
  const x=openChoices(c,data).filter(x=>x.kind===kind&&x.from().includes(p)).sort((a,b)=>a.from().length-b.from().length)[0]
  if(!x)return
  const g=c.growth[x.id]
  c.growth={...c.growth,[x.id]:{kind,picks:[...g?.picks??[],p],...(g?.had?{had:g.had}:{})}}
  reconcile(c,data)
}

/** Languages and masteries are free text. What the DM wrote there answers the choices that ask for it. */
export function adoptWritten(c:Hero,data:Catalog){
  for(const kind of ['language','mastery'] as const)for(const p of words(c[line[kind]!]))adopt(c,data,kind,p)
}
/** The subclass picked from the plain list of the form. */
export function chooseSubclass(c:Hero,data:Catalog,subclass:string){
  const parent=subclass?list(data,c,'subclasses').find(r=>r.title===subclass)?.parent:
    Object.keys(countLevels(c.levels)).find(k=>subclassIn(c,k)===c.subclass)
  if(!parent){c.subclass=subclass;return}
  const x=choices(c,data).find(x=>x.kind==='subclass'&&x.source===parent)
  if(x)choose(c,data,x,subclass?[subclass]:[])
  setPath(c,parent,subclass)
  reconcile(c,data)
}

// ---- Levels
export type HitPoints={mode:'Average'|'Roll'|'Typed',typed?:number}
/** What a level adds before the Constitution modifier. 0 stands for the average. */
export function hitPointRoll(name:string,{mode,typed}:HitPoints,rng=Math.random){
  const die=classFacts(name)?.die??8
  return mode==='Roll'?1+Math.floor(rng()*die):mode==='Typed'?Math.max(1,Math.min(die,Math.trunc(typed||1))):0
}
export function gainLevel(c:Hero,data:Catalog,name:string,roll=0){
  if(c.levels.length>=20||!name)return false
  const before=derive(c).hp
  c.levels=[...c.levels,name];c.rolls=[...c.rolls,roll]
  reconcile(c,data)
  keepWounds(c,before)
  return true
}
export function loseLevel(c:Hero,data:Catalog){
  if(c.levels.length<2)return false
  const before=derive(c).hp
  c.levels=c.levels.slice(0,-1);c.rolls=c.rolls.slice(0,c.levels.length)
  for(const k of Object.keys(c.paths))if(!c.levels.includes(k))setPath(c,k,'')
  reconcile(c,data)
  keepWounds(c,before)
  return true
}
/** A wounded character stays as wounded as it was: current Hit Points move with the maximum. */
export function keepWounds(c:Hero,before:number){
  if(!c.current.trim()||!Number.isFinite(+c.current)||+c.current===0)return
  c.current=String(Math.max(1,+c.current+derive(c).hp-before))
}

/** Scores that stand in the way of a class. Multiclassing asks 13 in the main abilities of the old and the new classes. */
export function multiclassProblem(c:Hero,data:Catalog,name:string):string{
  return c.levels.includes(name)||!c.levels.length?'':unmetScores(c,data,[name,...new Set(c.levels)])
}
/** Scores a character with several classes should have and does not. */
export function unmetScores(c:Hero,data:Catalog,classes=[...new Set(c.levels)]):string{
  if(classes.length<2)return ''
  const missing=classes.flatMap(k=>{
    const brew=optionBrew(data,c,'classes',k,'class'),need=brew?.primary?.length?brew.primary:[classFacts(k)?.primary].filter(Boolean) as string[]
    const low=need.filter(a=>score(c,a)<13)
    return !low.length||brew?.primaryAny&&low.length<need.length?[]:[k+' needs '+low.join(brew?.primaryAny?' or ':' and ')+' 13']
  })
  return missing.join('. ')
}

/** Experience points for each level, SRD 5.2.1. */
export const experience=[0,300,900,2700,6500,14000,23000,34000,48000,64000,85000,100000,120000,140000,165000,195000,225000,265000,305000,355000]
// "2 500" counts as one number, but "Level 3 900 XP" does not say 3,900.
const amount=String.raw`\d{1,3}(?:[.,']\d{3})+(?!\d)|(?<!\b(?:level|lvl)\.?\s*)\d{1,3}(?:[ \u00a0\u2009\u202f]\d{3})+(?!\d)|\d+`
/** "900/2700" and "900 of 2700" say how far the next level is. */
const goal=`(?:\\s*(?:/|of)\\s*(?:${amount}))?`
/** Where the number of Experience Points stands in the free text: beside the letters XP, or alone in the field. */
function xpAt(progress:string){
  const found=new RegExp(`(?<![\\d.,'])(${amount})${goal}\\s*(?:xp|experience)\\b`,'i').exec(progress)??
    new RegExp(`\\b(?:xp|experience(?: points)?)\\s*[:=]?\\s*(${amount})`,'i').exec(progress)??new RegExp(`^\\s*(${amount})${goal}\\s*$`,'i').exec(progress)
  if(!found)return
  const at=found.index+found[0].indexOf(found[1])
  return {at,end:at+found[1].trimEnd().length,n:Number(found[1].replace(/\D/g,''))}
}
export const xpOf=(progress:string)=>xpAt(progress)?.n
/** Whoever never counted points begins with what the level is worth. */
export function addXp(progress:string,more:number,level=1){
  const now=xpAt(progress)
  if(!now)return (experience[level-1]??0)+more+' XP'+(progress.trim()?' · '+progress.trim():'')
  return progress.slice(0,now.at)+(now.n+more)+progress.slice(now.end)
}
export const levelFor=(xp:number)=>experience.filter(n=>xp>=n).length

// ---- Filling in for the DM
const any=<T,>(a:T[],rng:()=>number)=>a[Math.floor(rng()*a.length)]
function favourite(c:Hero,x:Choice,from:string[],rng:()=>number):string{
  if(x.kind==='raise'){
    const main=classFacts(c.levels[0])?.primary??'STR'
    return [main,...derive(c).casters.map(k=>k.ability),'CON','DEX',...A].find(a=>from.includes(a)&&score(c,a)<(x.max??20))??from[0]
  }
  if(x.kind==='feat'&&from.includes('Ability Score Improvement')&&x.name!=='Epic Boon')return 'Ability Score Improvement'
  if(x.kind==='feat'&&x.name==='Epic Boon')return any(from.filter(t=>/^Boon/.test(t)),rng)??any(from,rng)
  return any(from.filter(p=>p!==anyTool),rng)??from[0]
}
/** Makes every open choice, and fills the spells a class can have. Everything stays open to change. */
export function suggest(c:Hero,data:Catalog,rng=Math.random){
  for(let round=0;round<200;round++){
    // Spells first: some choices ask for a spell the character knows.
    fillSpells(c,data,rng)
    const x=openChoices(c,data)[0]
    if(!x)return
    const from=offers(c,x),now=picked(c,x.id),fresh=from.filter(p=>!now.includes(p)||x.repeat?.(p))
    if(!fresh.length)return
    choose(c,data,x,[...now,favourite(c,x,fresh,rng)])
  }
}
export function fillSpells(c:Hero,data:Catalog,rng=Math.random){
  for(const plan of spellPlan(c,data)){
    const fill=(missing:number,min:number,max:number)=>{
      for(let i=0;i<missing;i++){
        const left=spellsFrom(data,c,plan.lists,min,max).filter(s=>!c.spells.includes(s)&&!plan.always.includes(s))
        if(!left.length)return
        c.spells=[...c.spells,any(left,rng)]
      }
    }
    if(plan.cantrips)fill(plan.cantrips.max-plan.cantrips.have,0,0)
    if(plan.spells&&plan.top)fill(plan.spells.max-plan.spells.have,1,plan.top)
  }
}
