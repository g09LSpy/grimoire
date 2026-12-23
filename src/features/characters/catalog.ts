import {escape as e,markdown} from '../../core/journal.ts'
import type {Brew} from '../../homebrew/schema.ts'
import {subclassesOf} from '../library/data.ts'

export type Rule = {
  id?:string, title:string, body:string, group?:string, stats?:Record<string,string>,
  abilities?:string[], feat?:string, skills?:string[], equipment?:string,
  classes?:string[], level?:number, school?:string, ritual?:boolean, concentration?:boolean,
  /** Structured data of a campaign entry. */ brew?:Brew
}

async function load(){
  const [classes,species,backgrounds,feats,spells,equipment]=await Promise.all(
    ['classes','species','backgrounds','feats','spells','equipment'].map(async name=>{
      const response=await fetch('/rules/'+name+'.json')
      if(!response.ok)throw Error('Could not open '+name+' in the local reference library.')
      return await response.json() as Rule[]
    }))
  const subclasses=subclassesOf(classes)
  return {classes,species,backgrounds,feats,spells,equipment,subclasses}
}
let source:ReturnType<typeof load>|undefined
let backgrounds:Rule[]=[]
export async function catalog(){
  source??=load().catch(err=>{source=undefined;throw err})
  const result=structuredClone(await source)
  backgrounds=result.backgrounds
  return result
}
export function origin(title:string){
  const row=backgrounds.find(b=>b.title===title)
  const names=row?.body.match(/\*\*Skill Proficiencies:\*\* (.+)/)?.[1]
  return {
    abilities:(row?.abilities||[]).map(s=>s.slice(0,3).toUpperCase()),
    feat:row?.feat||'',
    skills:row?.skills?.slice()||names?.split(/ and |, /)||[],
    equipment:row?.equipment||row?.body.match(/\*\*Equipment:\*\* (.+)/)?.[1].replaceAll('_','')||''
  }
}

export function spellbook(root:HTMLElement,data:Awaited<ReturnType<typeof catalog>>,selected:string[],changed:()=>void,
  /** Narrows the list to what this character can learn, until the DM wants to see everything. */ fits?:(s:Rule)=>boolean){
  const spells=data.spells.map(s=>({
    ...s,classes:Array.isArray(s.classes)?s.classes:[],
    index:[s.title,s.body].join(' ').toLowerCase()
  }))
  const options=(values:string[])=>[...new Set(values)].sort().map(v=>`<option>${e(v)}</option>`).join('')
  root.innerHTML=`<div class="stack hero-spellbook">
    <label>Find a spell<input type="search" placeholder="Name or description"></label>
    <div class="actions">
      <label>Class<select><option value="">All classes</option>${options(spells.flatMap(s=>s.classes))}</select></label>
      <label>Level<select><option value="">All levels</option><option value="0">Cantrip</option>${options(['1','2','3','4','5','6','7','8','9'])}</select></label>
      <label>School<select><option value="">All schools</option>${options(spells.map(s=>s.school||'').filter(Boolean))}</select></label>
    </div>
    <div class="actions"><label><input type="checkbox"> Ritual</label><label><input type="checkbox"> Concentration</label>
      <label><input type="checkbox"> Selected only</label>${fits?'<label><input type="checkbox" checked> Only what fits this character</label>':''}<button type="button" class="quiet">Clear filters</button></div>
    <small role="status"></small><div class="hero-spells"></div>
    <div class="split"><button type="button">Previous spells</button><button type="button">Next spells</button></div>
  </div>`
  const search=root.querySelector('input')!
  const [byClass,level,school]=Array.from(root.querySelectorAll('select'))
  const [ritual,concentration,chosen,fitting]=Array.from(root.querySelectorAll<HTMLInputElement>('input[type=checkbox]'))
  const [clear,prev,next]=Array.from(root.querySelectorAll('button'))
  const list=root.querySelector<HTMLElement>('.hero-spells')!
  const status=root.querySelector('small')!
  let page=0
  const size=12
  const report=(count:number)=>{
    status.textContent=selected.length+' selected · '+(count?(page*size+1)+'–'+Math.min(count,(page+1)*size)+' of '+count:'No matching spells')
  }
  function draw(){
    const query=search.value.toLowerCase().trim()
    const matches=spells.filter(s=>
      (!query||s.index.includes(query))&&(!byClass.value||s.classes.includes(byClass.value))&&
      (!level.value||String(s.level)===level.value)&&(!school.value||school.value===s.school)&&
      (!ritual.checked||s.ritual)&&(!concentration.checked||s.concentration)&&(!chosen.checked||selected.includes(s.title))&&(!fitting?.checked||chosen.checked||selected.includes(s.title)||fits!(s)))
    page=Math.max(0,Math.min(page,Math.ceil(matches.length/size)-1))
    prev.disabled=!page
    next.disabled=(page+1)*size>=matches.length
    report(matches.length)
    const current=matches.slice(page*size,(page+1)*size)
    list.innerHTML=current.map(s=>{
      const info=[s.level===0?'Cantrip':s.level!=null?'Level '+s.level:'',s.school,s.ritual?'Ritual':'',s.concentration?'Concentration':''].filter(Boolean).join(' · ')
      return `<div class="row"><div><details><summary>${e(s.title)}</summary><div class="writing">${markdown(s.body)}</div></details><small>${e(info)}</small></div>
        <label><input type="checkbox" aria-label="Select ${e(s.title)}" ${selected.includes(s.title)?'checked':''}> Chosen</label></div>`
    }).join('')
    list.querySelectorAll('input').forEach((box,i)=>{
      box.onchange=()=>{
        const title=current[i].title
        const at=selected.indexOf(title)
        if(box.checked&&at<0)selected.push(title)
        if(!box.checked&&at>=0)selected.splice(at,1)
        if(chosen.checked)draw()
        else report(matches.length)
        changed()
      }
    })
  }
  function filter(){page=0;draw()}
  search.oninput=filter
  for(const field of [byClass,level,school,ritual,concentration,chosen,fitting].filter(Boolean))field.onchange=filter
  clear.onclick=()=>{
    search.value=byClass.value=level.value=school.value=''
    ritual.checked=concentration.checked=chosen.checked=false
    if(fitting)fitting.checked=false
    filter()
  }
  prev.onclick=()=>{page--;draw();search.focus()}
  next.onclick=()=>{page++;draw();search.focus()}
  draw()
}
