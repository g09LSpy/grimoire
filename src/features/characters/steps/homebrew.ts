import {escape as e} from '../../../core/journal.ts'
import {abilities as A,derive,skills} from '../engine.ts'
import {groups,type Hero} from '../draft.ts'
import type {Builder} from '../state.ts'
import {list,names,type Catalog} from '../lists.ts'
import {area,button,input,select} from '../ui.ts'

function newRule(b:Builder){
  const c=b.hero
  const parent=b.brewGroup==='subclasses'?select('parent','Class',names(list(b.data,c,'classes')),c.levels[0]):''
  return '<div class="hero-form">'+select('group','Rule type',groups,b.brewGroup)+input('brewName','Title','')+parent+
    area('brewBody','Rules and effects','')+'</div>'+button('addbrew','Add rule')
}

const rules=(c:Hero)=>c.brew.map((r,i)=>'<details><summary>'+e(r.title+' · '+r.group)+'</summary>'+
  area('rule:'+i,'Description',r.body)+button('remove:'+i,'Remove rule')+'</details>').join('')

const plainNames:Record<string,string>={hp:'Hit Points',ac:'Armor Class',shield:'Shield bonus',pb:'Proficiency Bonus',initiative:'Initiative',speed:'Speed',
  passive:'Passive Perception',insight:'Passive Insight',investigation:'Passive Investigation',attack:'Attack bonus',dc:'Spell save DC'}
export const overrideName=(key:string)=>{
  const [kind,of]=key.split(':')
  return kind==='save'?of+' save':kind==='skill'?of:kind==='slot'?'Level '+of+' slots':plainNames[key]??key
}

function adjustments(c:Hero){
  const keys=['hp','ac','shield','pb','initiative','speed','passive','insight','investigation','attack','dc',...A.map(a=>'save:'+a),
    ...Object.keys(skills).map(k=>'skill:'+k),...derive(c).slots.map((_,i)=>'slot:'+(i+1))]
  return '<h3>Manual adjustments</h3><p>Enter the final value. Leave blank for automatic calculation. '+
    'Custom effects require manual adjustments.</p><div class="hero-form">'+
    keys.map(k=>input('override:'+k,overrideName(k),c.overrides[k]??'','number')).join('')+'</div>'
}

export function homebrew(b:Builder){
  return '<h3>Custom rules for this character</h3>'+newRule(b)+rules(b.hero)+adjustments(b.hero)
}

export function addRule(c:Hero,data:Catalog,group:string,title:string,body:string,parent:string){
  const taken=names(list(data,c,group)).some(s=>s.toLowerCase()===title.toLowerCase())
  if(!title||Object.hasOwn(Object.prototype,title)||taken)throw Error('Use a unique rule name.')
  c.brew.push({title,body,group,parent})
}

export function setOverride(c:Hero,key:string,value:string,n:number){
  if(value==='')delete c.overrides[key]
  else c.overrides[key]=n
}
