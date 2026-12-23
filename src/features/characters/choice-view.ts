// The choices of a character on screen: what is still open, and what was chosen, with the rules text at hand.
import {escape as e,markdown} from '../../core/journal.ts'
import {anyTool,choices,made,offers,openChoices,sectionsIn,type Choice} from './choices.ts'
import {act} from './company-view.ts'
import type {Hero} from './draft.ts'
import {list,optionBrew,type Catalog} from './lists.ts'
import {subclassIn} from './engine.ts'

const abilityNames:Record<string,string>={STR:'Strength',DEX:'Dexterity',CON:'Constitution',INT:'Intelligence',WIS:'Wisdom',CHA:'Charisma'}
const label=(x:Choice,p:string)=>x.kind==='raise'?abilityNames[p]??p:p
export const pickKey=(x:Choice,p:string)=>'pick:'+encodeURIComponent(x.id)+':'+encodeURIComponent(p)

/** Rules text of one option, from the library or from the feature that offers it. */
export function explain(c:Hero,data:Catalog,x:Choice,p:string):string{
  if(x.group&&x.group!=='equipment'){
    const rule=list(data,c,x.group).find(r=>r.title===p)
    if(rule)return String(rule.body??'')
  }
  const klass=optionBrew(data,c,'classes',x.source,'class'),sub=optionBrew(data,c,'subclasses',subclassIn(c,x.source),'subclass')
  if(x.name==='Eldritch Invocations'||x.name==='Metamagic'){
    const text=klass?.extra?.map(s=>s.text).join('\n')??''
    return sectionsIn(text).find(s=>s.name===p)?.text??''
  }
  const text=[...klass?.features??[],...sub?.features??[],...optionBrew(data,c,'species',c.species,'species')?.traits??[]].find(f=>f.name===x.name)?.text??''
  const at=text.search(new RegExp('[_*]{2,3}'+p.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')+'\\.'))
  if(at>=0)return text.slice(at).replace(/^[_*]{2,3}[^_*]+\.[_*]{2,3} /,'').split(/\n+[_*]{2,3}/)[0]
  // A row of a table, such as a lineage.
  const row=text.split('\n').find(l=>l.split('|')[1]?.trim()===p)
  return row?row.replace(/\|\s*$/,'').split('|').slice(2).map(s=>s.trim()).filter(Boolean).join(' · '):''
}
const asks:Record<Choice['kind'],string>={feat:'a feat',skill:'a skill',expertise:'a skill for Expertise',option:'one',spell:'a spell',language:'a language',subclass:'a subclass',mastery:'a weapon',raise:'an ability'}
const plenty:Record<Choice['kind'],string>={feat:'feats',skill:'skills',expertise:'skills for Expertise',option:'options',spell:'spells',language:'languages',subclass:'subclasses',mastery:'weapons',raise:'increases'}
export const task=(x:Choice)=>x.count===1?'Choose '+asks[x.kind]:'Choose '+x.count+' '+plenty[x.kind]+(x.kind==='raise'?', on one ability or two':'')
export const where=(x:Choice)=>[x.source,x.at>1||x.source!=='Character'?'level '+x.at:''].filter(Boolean).join(', ')

const short=(text:string)=>{const plain=text.replace(/^_[^_\n]*Feat[^_\n]*_\s*/,'').replace(/^_Prerequisite[^_]*_\s*/,'').replace(/^You gain the following benefits\.\s*/,'').replace(/[*_#|]/g,'').replace(/\s+/g,' ').trim();return plain.length>150?plain.slice(0,148).replace(/\s\S*$/,'')+'…':plain}

function options(c:Hero,data:Catalog,x:Choice){
  const now=made(c,x),offer=offers(c,x),all=[...new Set([...now,...offer])],full=now.length>=x.count&&x.count>1
  const times=(p:string)=>now.filter(q=>q===p).length
  const words=['feat','subclass','option'].includes(x.kind)&&x.kind!=='raise'
  // A long list of names is easier to type in than to read through.
  if(all.length>24)return `<div class="taken">${now.map(p=>act(pickKey(x,p),e(label(x,p))+' <span aria-hidden="true">×</span>','chip on','Take out '+label(x,p))).join('')}</div>
    ${full?'':`<label>${now.length&&x.count===1?'Choose another':'Choose'}<input list="list-${e(encodeURIComponent(x.id))}" data-pick="${e(x.id)}" placeholder="Type a name" autocomplete="off"><datalist id="list-${e(encodeURIComponent(x.id))}">${offer.filter(p=>!now.includes(p)).map(p=>`<option value="${e(p)}">`).join('')}</datalist></label>`}`
  return `<div class="${words?'cards':'chips'}">${all.map(p=>{
    const n=times(p),text=words?explain(c,data,x,p):'',off=full&&!n
    return `<button type="button" class="${words?'option':'chip'}${n?' on':''}" data-hero="${e(pickKey(x,p))}" aria-pressed="${!!n}"${off?' disabled':''}><b>${e(label(x,p))}${n>1?' ×'+n:''}</b>${text?`<span>${e(short(text))}</span>`:''}</button>`
  }).join('')}</div>`
}
function rules(c:Hero,data:Catalog,x:Choice){
  if(!['feat','subclass','option','spell'].includes(x.kind))return ''
  const texts=made(c,x).filter(p=>p!==anyTool).map(p=>({p,text:explain(c,data,x,p)})).filter(t=>t.text)
  return texts.map(({p,text})=>`<details class="rule" data-open="rule/${e(x.id)}/${e(p)}"><summary>${e(p)} in full</summary><div class="writing">${markdown(text)}</div></details>`).join('')
}

export function choiceCard(c:Hero,data:Catalog,x:Choice,open:boolean){
  const now=made(c,x),left=x.count-now.length
  const head=`<b>${e(x.name)}</b> <small>${e(where(x))}</small>`,said=now.length?now.map(p=>label(x,p)).join(', '):''
  if(x.auto)return `<div class="choice given"><p>${head}</p><p>${e(x.auto.map(p=>label(x,p)).join(', '))}${x.amount?' +'+x.amount:''}</p></div>`
  return `<details class="choice${open?' open-choice':''}" data-open="choice/${e(x.id)}"${open?' open':''}><summary>${head}<span class="said">${open?e(task(x)+(x.count>1&&now.length?' · '+left+' to go':'')):e(said||'Not noted')}</span></summary>${options(c,data,x)}${rules(c,data,x)}</details>`
}

/** Everything still open, then what was chosen, newest first. `from` leaves out what came before that level. */
export function choicePanel(c:Hero,data:Catalog,from=1){
  const all=choices(c,data).filter(x=>x.level>=from),open=new Set(openChoices(c,data,all).map(x=>x.id))
  const todo=all.filter(x=>open.has(x.id)),done=all.filter(x=>!open.has(x.id)&&(made(c,x).length||x.auto)),older=all.filter(x=>x.level<=c.settled&&!made(c,x).length&&!x.auto&&x.kind!=='raise')
  const cards=(list:Choice[],isOpen=false)=>list.map(x=>choiceCard(c,data,x,isOpen)).join('')
  return `<div class="choices" id="choices">${todo.length?`<div class="section-head"><h4>${todo.length===1?'One choice':todo.length+' choices'} to make</h4><div class="tools">${act('fill','Fill the rest in for me')}</div></div>${cards(todo,true)}`:
    `<p class="hint">${done.length?'Every choice is made. Open one to change it.':'Nothing to choose here.'}</p>`}
    ${done.length?`${todo.length?'<h4>Chosen</h4>':''}${cards([...done].reverse())}`:''}
    ${older.length?`<details class="older" data-open="older"><summary>Choices this sheet does not remember (${older.length})</summary><p class="hint">They were made by hand, so their effect is on the sheet already. Note them here if you like: some, such as a lineage, also give spells or speed.</p>${cards(older)}</details>`:''}</div>`
}
