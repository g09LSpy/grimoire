// How many cantrips and spells each class of a character can have, and which it always has ready. SRD 5.2.1. No DOM.
import {countLevels,derive,picked,subclassIn} from './engine.ts'
import {allInvocations,spellsOf} from './choices.ts'
import type {Hero} from './draft.ts'
import {optionBrew,type Catalog} from './lists.ts'
import {lineageReady} from './resources.ts'

type Count={have:number,max:number}
export type SpellPlan={
  klass:string,ability:string,dc:number,attack:number,/** Highest spell level. */ top:number,
  /** Class lists it chooses from. */ lists:string[],
  cantrips?:Count,/** Prepared spells, or for a Wizard those in the book. */ spells?:Count,
  /** A Wizard prepares this many from the book. */ prepares?:number,
  /** Ready without counting, for this whole character. */ always:string[]
}

const italics=(text:string)=>[...text.matchAll(/_([^_\n]+)_/g)].map(m=>m[1].trim())
/** Spells a feature text always has ready at this class level, from its sentence or its table. */
export function readyIn(text:string,level:number,part=''):string[]{
  const section=part?text.split(/^#{3,6} /m).find(s=>s.startsWith(part))??'':text
  const rows=[...section.matchAll(/^\| *(\d+) *\| *(.+?) *\|/gm)].filter(m=>+m[1]<=level).flatMap(m=>italics(m[2]))
  const said=[...text.matchAll(/always have (?:the )?((?:_[^_]+_(?:,? and |, )?\s*)+)(?:spells? )?prepared/gi),
    ...text.matchAll(/always have (?:the )?((?:_[^_]+_(?:,? and |, )?\s*)+)\s*spells?\s+prepared/gi)].flatMap(m=>italics(m[1]))
  return [...new Set([...said,...rows])]
}

export function alwaysReady(c:Hero,data:Catalog):{spell:string,source:string}[]{
  const out:{spell:string,source:string}[]=[]
  const add=(source:string,list:string[])=>list.forEach(spell=>{if(!out.some(x=>x.spell===spell))out.push({spell,source})})
  add(c.species,lineageReady(c,c.levels.length))
  for(const [klass,n] of Object.entries(countLevels(c.levels))){
    const brew=optionBrew(data,c,'classes',klass,'class'),sub=n>=(brew?.subclassLevels?.[0]??3)?subclassIn(c,klass):''
    const features=[...(brew?.features??[]).map(f=>({...f,source:klass})),...(sub?optionBrew(data,c,'subclasses',sub,'subclass')?.features??[]:[]).map(f=>({...f,source:sub}))]
    for(const f of features)if(f.level<=n&&f.text){
      const land=f.name==='Circle of the Land Spells'?picked(c,'Druid/3/'+f.name)[0]??'none':''
      add(f.source,readyIn(f.text,n,land))
    }
  }
  if(allInvocations(c).includes('Pact of the Chain'))add('Pact of the Chain',['Find Familiar'])
  return out
}

/** Spells that a feat, a species or a feature gave as a pick of its own. */
const chosen=(c:Hero)=>Object.values(c.growth).filter(g=>g.kind==='spell').flatMap(g=>g.picks)

export function spellPlan(c:Hero,data:Catalog):SpellPlan[]{
  const always=alwaysReady(c,data).map(x=>x.spell),apart=new Set([...always,...chosen(c)])
  const known=spellsOf(data,c).filter(s=>c.spells.includes(s.title)&&!apart.has(s.title))
  const plans=derive(c).casters.map(({name,level,ability,dc,attack,top}):SpellPlan=>{
    const brew=optionBrew(data,c,'classes',name,'class'),sub=optionBrew(data,c,'subclasses',subclassIn(c,name),'subclass')
    const list=brew?.casting?.list??(brew?.casting?.progression?name:sub?.casting?.list??name)
    const at=(column:string)=>{
      const value=Number(brew?.resources?.find(r=>r.name===column)?.values[level-1])
      return Number.isFinite(value)&&value>0?value:undefined
    }
    const extra=picked(c,'Cleric/1/Divine Order').includes('Thaumaturge')&&name==='Cleric'||
      picked(c,'Druid/1/Primal Order').includes('Magician')&&name==='Druid'?1:0
    const cantrips=at('Cantrips'),prepared=at('Prepared Spells'),book=name==='Wizard'
    // Evocation Savant adds two spells at level 3 and one for each new spell level.
    const savant=book&&subclassIn(c,name)==='Evoker'?2+Math.max(0,top-2):0
    return {
      klass:name,ability,dc,attack,top,always,lists:name==='Bard'&&level>=10?['Bard','Cleric','Druid','Wizard']:[list],
      ...(cantrips?{cantrips:{have:0,max:cantrips+extra}}:{}),
      ...(prepared?{spells:{have:0,max:book?6+2*(level-1)+savant:prepared}}:{}),
      ...(book?{prepares:prepared}:{})
    }
  })
  // Two classes can share a spell. It goes where it fits and where there is room.
  for(const s of known){
    const part=s.level===0?'cantrips':'spells'
    const fits=plans.filter(p=>p[part]&&s.classes?.some(k=>p.lists.includes(k))&&(s.level??0)<=p.top)
    const to=fits.find(p=>p[part]!.have<p[part]!.max)??fits[0]
    if(to)to[part]!.have++
  }
  return plans
}
/** One sentence for each class that has too many or too few. */
export const spellRemarks=(plans:SpellPlan[])=>plans.flatMap(p=>{
  const say=(count:Count|undefined,one:string)=>!count||count.have===count.max?[]:
    count.have<count.max?[p.klass+': choose '+(count.max-count.have)+' more '+one+(count.max-count.have===1?'':'s')+'.']:
    p.prepares&&one==='spell'?[]:[p.klass+': '+(count.have-count.max)+' '+one+(count.have-count.max===1?'':'s')+' over the limit of '+count.max+'.']
  return [...say(p.cantrips,'cantrip'),...say(p.spells,'spell')]
})
