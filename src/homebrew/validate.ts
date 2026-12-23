import {descriptors,version,challenges,abilityKeys,type Brew,type BrewType,type BrewOf,type Field,type Entry,type Table} from './schema.ts'
import {parseDice,average,coverage,experience} from './calc.ts'

export type Issue={path:string,message:string,level:'error'|'warning',
  /** The value cannot be read safely: wrong kind of value, too large or too deep. Such data is never used. */
  shape?:true}
export const limits={depth:8,nodes:60000,chars:2000000,text:200,area:1000000,line:4000,tags:200,list:500}
const forbidden=['__proto__','constructor','prototype']
const object=(v:unknown):v is Record<string,unknown>=>!!v&&typeof v==='object'&&!Array.isArray(v)
const at=(path:string,key:string|number)=>typeof key==='number'?path+'['+key+']':path?path+'.'+key:key
const ordinal=(n:number)=>String(n+1)

/** Rejects data that is too big or too deep before anything walks it. Iterative, so depth cannot exhaust the stack. */
function measure(root:unknown):Issue|undefined{
  const stack:[unknown,number,string][]=[[root,0,'']]
  let nodes=0,chars=0
  const bad=(path:string,message:string):Issue=>({path,message,level:'error',shape:true})
  while(stack.length){
    const [value,depth,path]=stack.pop()!
    if(++nodes>limits.nodes)return bad('','This entry has too many parts to open safely.')
    if(typeof value==='string'&&(chars+=value.length)>limits.chars)return bad('','This entry holds too much text to open safely.')
    if(!value||typeof value!=='object')continue
    if(depth>=limits.depth)return bad(path,'This entry is nested too deeply.')
    const keys=Object.keys(value)
    if(nodes+keys.length>limits.nodes)return bad(path,'This entry has too many parts to open safely.')
    for(const key of keys){
      if(forbidden.includes(key))return bad(path,'This entry uses a reserved name.')
      const next=Array.isArray(value)?path+'['+key+']':at(path,key)
      stack.push([(value as Record<string,unknown>)[key],depth+1,next.slice(0,200)])
    }
  }
}

type Report=(path:string,message:string,level?:Issue['level'],shape?:boolean)=>void
const empty=(v:unknown)=>v===undefined||v===''||Array.isArray(v)&&!v.length||object(v)&&!Object.keys(v).length

function check(f:Field,value:unknown,path:string,report:Report){
  const right=typeof value===kinds[f.control]&&Array.isArray(value)===arrays.includes(f.control)
  if(value===undefined||right&&empty(value)){
    if(f.required)report(path,(f.label||f.key)+' is missing.')
    return
  }
  const wrong=()=>report(path,f.label+' has the wrong kind of value.','error',true)
  const long=(s:string,max:number)=>{if(s.length>max)report(path,f.label+' is too long (at most '+max+' characters).')}
  const inside=(n:number,where=path,label=f.label)=>{
    if(!Number.isFinite(n))return report(where,label+' has the wrong kind of value.','error',true)
    if(f.min!==undefined&&n<f.min||f.max!==undefined&&n>f.max)report(where,label+' must be from '+f.min+' to '+f.max+'.')
    else if(f.step===1&&!Number.isInteger(n))report(where,label+' must be a whole number.')
  }
  switch(f.control){
    case 'text':case 'area':case 'dice':case 'ref':case 'select':{
      if(typeof value!=='string')return wrong()
      long(value,f.control==='area'?limits.area:f.control==='text'?limits.line:limits.text)
      if(f.control==='dice'&&!parseDice(value))report(path,f.label+' must be dice such as 2d6 + 3.')
      if(f.control==='select'&&!f.options!.includes(value))
        report(path,f.label+' cannot be “'+value.slice(0,40)+'”. Choose one of '+brief(f.options!)+'.')
      return
    }
    case 'number':return typeof value==='number'?inside(value):wrong()
    case 'toggle':return typeof value==='boolean'?undefined:wrong()
    case 'tags':case 'levels':{
      if(!Array.isArray(value)||!value.every(x=>typeof x===(f.control==='tags'?'string':'number')))return wrong()
      const most=f.limit??limits.tags
      if(value.length>most)report(path,f.label+' can hold at most '+most+'.')
      value.slice(0,most).forEach((x,i)=>{
        if(f.control==='levels')return inside(x,at(path,i))
        long(x,limits.line)
        if(f.options&&!f.options.includes(x))
          report(at(path,i),f.label+' cannot include “'+x.slice(0,40)+'”. Choose from '+brief(f.options)+'.')
      })
      return
    }
    case 'scores':{
      if(!object(value))return wrong()
      for(const key of Object.keys(value))if(!abilityKeys.includes(key as never))report(at(path,key.slice(0,40)),'Unknown ability.')
      for(const key of abilityKeys){
        const n=value[key]
        if(n===undefined){if(f.required)report(at(path,key),key+' score is missing.')}
        else if(typeof n!=='number')report(at(path,key),key+' has the wrong kind of value.','error',true)
        else inside(n,at(path,key),key)
      }
      return
    }
    case 'group':return object(value)?walk(f.fields!,value,path,report):wrong()
    case 'list':{
      if(!Array.isArray(value))return wrong()
      const most=f.limit??limits.list
      if(value.length>most)report(path,f.label+' can hold at most '+most+'.')
      value.forEach((row,i)=>{
        if(!object(row))report(at(path,i),'This '+f.item+' has the wrong kind of value.','error',true)
        else walk(f.fields!,row,at(path,i),report)
      })
    }
  }
}
const arrays=['tags','levels','list']
const kinds:Record<Field['control'],string>={text:'string',area:'string',dice:'string',ref:'string',select:'string',number:'number',
  toggle:'boolean',tags:'object',levels:'object',list:'object',scores:'object',group:'object'}
const brief=(options:readonly string[])=>options.length>12?options.slice(0,6).join(', ')+' … '+options.at(-1):options.join(', ')

function walk(fields:readonly Field[],value:Record<string,unknown>,path:string,report:Report){
  for(const f of fields)check(f,Object.hasOwn(value,f.key)?value[f.key]:undefined,at(path,f.key),report)
  const known=fields.map(f=>f.key)
  for(const key of Object.keys(value)){
    if(!known.includes(key)&&(path||!['schema','type'].includes(key)))
      report(at(path,key.slice(0,40)),'Unknown detail. It is kept but not used.','warning')
  }
}

// ---- Checks across fields. These only run on data of the right shape.
type Warn=(path:string,message:string)=>void
function entry(e:Entry,path:string,warn:Warn){
  const a=e.attack
  if(a?.kind?.includes('Melee')&&a.reach===undefined)warn(path+'.attack','A melee attack usually has a reach.')
  if(a?.kind?.includes('anged')&&!a.range)warn(path+'.attack','A ranged attack usually has a range.')
  if(a&&!a.damage?.length&&!e.text)warn(path+'.attack','This attack has no damage or effect.')
  if(!a&&!e.save&&!e.text)warn(path,'“'+(e.name||'Unnamed')+'” has no text.')
  for(const [part,list] of [['attack',a?.damage],['save',e.save?.damage]] as const)list?.forEach((d,i)=>{
    if(!d.type)warn(path+'.'+part+'.damage['+i+']','Damage has no type.')
  })
}
const spans=(list:[number,number][])=>list.slice(0,8).map(([a,b])=>a===b?String(a):a+'–'+b).join(', ')+(list.length>8?' …':'')
function rows(t:Table,warn:Warn,report:Report){
  t.rows?.forEach((r,i)=>{
    if(r.max!==undefined&&(r.min===undefined||r.max<r.min))report('rows['+i+']','Row '+ordinal(i)+' ends before it starts.')
    if(t.dice&&r.min===undefined)warn('rows['+i+']','Row '+ordinal(i)+' has no number, so it is never rolled.')
  })
  if(!t.dice)return warn('dice','Without dice this table cannot be rolled.')
  const c=coverage(t)
  if(!c)return
  if(c.gaps.length)warn('rows','No result for '+spans(c.gaps)+'.')
  if(c.overlaps.length)warn('rows','More than one result for '+spans(c.overlaps)+'.')
  if(c.outside.length)warn('rows','The dice never reach '+spans(c.outside)+'.')
}
const cross:{[T in BrewType]?:(b:BrewOf<T>,warn:Warn,report:Report)=>void}={
  monster(m,warn){
    const mean=m.hpFormula?average(m.hpFormula):undefined
    if(mean!==undefined&&m.hp!==undefined&&mean!==m.hp)warn('hp','The hit dice average '+mean+', not '+m.hp+'.')
    const xp=experience(m.cr)
    if(challenges.includes(m.cr??'')&&m.xp===undefined)warn('xp','XP is missing. CR '+m.cr+' is worth '+xp+' XP.')
    else if(xp!==undefined&&m.xp!==xp&&!(m.cr==='0'&&m.xp===0))warn('xp','CR '+m.cr+' is usually worth '+xp+' XP.')
    if(!m.speeds?.length)warn('speeds','No speed is given.')
    if(!m.actions?.length)warn('actions','This monster has no actions.')
    if(m.legendaryActions?.length&&!m.legendary?.uses)warn('legendary.uses','Legendary actions have no number of uses.')
    for(const key of ['traits','actions','bonusActions','reactions','legendaryActions','lairActions'] as const)
      m[key]?.forEach((e,i)=>entry(e,key+'['+i+']',warn))
  },
  spell(s,warn){
    if(s.components?.includes('M')&&!s.material)warn('material','The material component is not described.')
    if(!s.components?.includes('M')&&s.material)warn('components','A material is described but M is not among the components.')
    if(!s.classes?.length)warn('classes','This spell is on no spell list.')
    for(const key of ['casting','range','duration'] as const){
      const part=s[key]
      if(part&&/^(Minute|Hour|Feet|Miles|Round|Day)$/.test(part.unit)&&part.amount===undefined)warn(key+'.amount','The amount is missing.')
    }
  },
  item(i,warn){
    if(i.weapon&&!i.weapon.damage?.length)warn('weapon.damage','This weapon has no damage.')
    if(i.armor&&i.armor.ac===undefined)warn('armor.ac','This armor has no Armor Class.')
    if(i.attunementBy&&!i.attunement)warn('attunement','It names who can attune but does not require attunement.')
  },
  class(c,warn){
    if(c.saves&&c.saves.length!==2)warn('saves','A class usually has two saving throws.')
    if(c.die&&![6,8,10,12].includes(c.die))warn('die','Classes use a d6, d8, d10 or d12.')
    if(!c.subclassLevels?.length)warn('subclassLevels','No level grants a subclass feature.')
    c.resources?.forEach((r,i)=>{
      if(r.values?.length!==20)warn('resources['+i+'].values','“'+r.name+'” needs a value for each of the 20 levels.')
    })
  },
  background(b,warn){
    if(b.abilities?.length!==3)warn('abilities','A background usually lists three abilities.')
    if(b.skills?.length!==2)warn('skills','A background usually gives two skills.')
  },
  feat(f,warn){
    if(!f.text&&!f.benefits?.length)warn('text','This feat has no effect written down.')
    if(f.category==='Epic Boon'&&(f.prerequisite?.level??0)<19)warn('prerequisite.level','Epic Boons usually need level 19.')
  },
  condition(c,warn){if(!c.text&&!c.effects?.length)warn('effects','This condition has no effects.')},
  table:rows,
  recipe(r,_warn,report){
    if(r.days!==undefined&&(r.progress??0)>r.days)report('progress','Days worked cannot exceed the days needed.')
  }
}

/** Checks any value, however malformed. Never throws. */
export function validate(brew:unknown):Issue[]{
  const issues:Issue[]=[]
  const report:Report=(path,message,level='error',shape=false)=>{
    if(issues.length<200||shape&&!issues.some(i=>i.shape))issues.push({path,message,level,...(shape?{shape:true as const}:{})})
  }
  try{
    if(!object(brew)){report('','This is not a homebrew entry.','error',true);return issues}
    const size=measure(brew)
    if(size)return [size]
    if(typeof brew.schema!=='number'||!Number.isInteger(brew.schema)||brew.schema<1){
      report('schema','The schema version is missing or invalid.','error',true)
      return issues
    }
    if(brew.schema>version){
      report('schema','Made by a newer version of Grimoire. Update the app to edit it.','error',true)
      return issues
    }
    if(typeof brew.type!=='string'||!Object.hasOwn(descriptors,brew.type)){
      report('type','Unknown homebrew type.','error',true)
      return issues
    }
    walk(descriptors[brew.type as BrewType].fields,brew,'',report)
    if(!issues.some(i=>i.shape)){
      const extra=cross[brew.type as BrewType] as ((b:Brew,w:Warn,r:Report)=>void)|undefined
      extra?.(brew as Brew,(path,message)=>report(path,message,'warning'),report)
    }
  }catch{
    issues.push({path:'',message:'This entry could not be read.',level:'error',shape:true})
  }
  return issues
}
export const usable=(brew:unknown)=>!validate(brew).some(i=>i.shape)
