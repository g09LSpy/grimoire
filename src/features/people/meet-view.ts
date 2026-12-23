// The page where somebody new is made up. It is drawn once; after that only values change, so nothing is lost while typing.
import {escape as e} from '../../core/journal.ts'
import {attrs,icon} from '../../ui/components.ts'
import {ages,faceOf,pronouns,type Draft,type Key} from './generate.ts'
import {species as known} from './names.ts'
import {npc,portrait} from './parts.ts'
import {trades} from './words.ts'

export const labels:Record<Key,string>={name:'Name',species:'Species',who:'Pronouns',age:'Age',calling:'Calling',look:'Look',habit:'Habit',voice:'Voice',
  words:'First words',motive:'Wants',secret:'Secret',stats:'In a fight',face:'Portrait'}
const hints:Partial<Record<Key,string>>={calling:'What they do all day',look:'What you notice first',habit:'What they keep doing',voice:'How they sound',
  words:'The first thing they say',motive:'What they would help you for',secret:'What they hide',stats:'A stat block, such as Commoner'}
const traits:Key[]=['look','habit','voice','words','motive','secret']
export const other='…'

const locked=(d:Draft,key:string)=>d.locks.includes(key as Key)||!!d.bonds.find(b=>b.key===key)?.locked
const lockName=(on:boolean,label:string)=>on?`${label} is kept. Let it change again`:`Keep this ${label.toLowerCase()}`
export const lockButton=(d:Draft,key:string,label:string)=>{const on=locked(d,key);return npc('lock',icon(on?'lock':'unlock'),key,'lock',lockName(on,label),{'aria-pressed':String(on),'data-label':label})}
export function setLock(b:HTMLElement,on:boolean){
  b.setAttribute('aria-pressed',String(on))
  b.title=lockName(on,b.dataset.label!)
  b.setAttribute('aria-label',b.title)
  b.innerHTML=icon(on?'lock':'unlock')
}
const tools=(d:Draft,key:string,label:string,op='reroll')=>`<span class="tools">${npc(op,icon('dice'),key,'die',`Roll another ${label.toLowerCase()}`)}${lockButton(d,key,label)}</span>`

const optionsOf=(list:string[],value:string)=>[...new Set([...value.trim()&&!list.includes(value)?[value]:[],...list])]
export const speciesOptions=(homebrew:string[],value:string)=>[...optionsOf([...known,...homebrew],value),other]
const pick=(d:Draft,key:Key,list:string[])=>`<div class="trait short" data-trait="${key}"><label><span>${labels[key]}</span><select data-person="${key}">${list.map(x=>
  `<option value="${e(x)}"${x===d.values[key]?' selected':''}>${x===other?'Something else':e(x)}</option>`).join('')}</select></label>${tools(d,key,labels[key])}</div>`
const line=(d:Draft,key:Key)=>`<div class="trait" data-trait="${key}"><label><span>${labels[key]}</span><input data-person="${key}" maxlength="600" autocomplete="off" value="${e(d.values[key])}" placeholder="${e(hints[key]??'')}"></label>${tools(d,key,labels[key])}</div>`
const passage=(d:Draft,key:Key)=>`<div class="trait" data-trait="${key}"><label><span>${labels[key]}</span><textarea data-person="${key}" rows="2" placeholder="${e(hints[key]??'')}">${e(d.values[key])}</textarea></label>${tools(d,key,labels[key])}</div>`

export const bondsView=(d:Draft)=>d.bonds.map(b=>`<li class="trait" data-trait="${e(b.key)}"><label><span class="sr">Relationship</span><textarea data-person="${e(b.key)}" rows="2">${e(b.text)}</textarea></label>
  <span class="tools">${npc('reroll-bond',icon('dice'),b.key,'die','Roll another relationship')}${lockButton(d,b.key,'Relationship')}${npc('drop-bond',icon('close'),b.key,'','Remove this relationship')}</span></li>`).join('')
export const faceView=(d:Draft,own:(face:string)=>string|undefined)=>{
  const plate=faceOf(d.values.face)
  return portrait(d.values.name,d.values.species,plate?.file??own(d.values.face),plate)
}
export type Meeting={homebrew:string[],own:(face:string)=>string|undefined,/** The name of the entry that is being filled in. */ filling?:string,/** What it says about its ties already. */ ties?:string,back:boolean,forward:boolean}

export function meetView(d:Draft,m:Meeting){
  const v=d.values
  return `<div class="meet"${attrs({'data-filling':!!m.filling})}>
    ${m.filling?`<p class="filling">Filling in <b>${e(m.filling)}</b>. What was written already is locked. Only what you change is saved.</p>`:''}
    <div class="meet-bar">
      ${m.filling?'':`<label class="where"><span>Where are they met?</span><select name="where"><option value="">Anywhere</option>${trades.map(([id,label])=>`<option value="${id}"${id===d.where?' selected':''}>${e(label)}</option>`).join('')}</select></label>`}
      ${npc('roll-all',icon('dice')+(m.filling?'Roll the rest':'Somebody else'),'','primary roll-all','')}
      ${npc('undo',icon('back'),'','step','Back to the one before',{disabled:!m.back})}${npc('redo',icon('forward'),'','step','Forward again',{disabled:!m.forward})}
      <p class="hint"><small>What is locked stays. What you type or choose locks itself. <span class="keys"><kbd>R</kbd> rolls.</span></small></p></div>
    <div class="sitter"><figure class="plate-block" id="sitter">${faceView(d,m.own)}</figure>
      <div class="face-tools">${npc('reroll',icon('dice')+'<span>Another</span>','face','die','Roll another portrait')}${lockButton(d,'face','Portrait')}${npc('faces','Choose')}</div></div>
    <div class="who-line">
      <div class="trait big" data-trait="name"><label><span>Name</span><input data-person="name" maxlength="600" autocomplete="off" value="${e(v.name)}"></label>${tools(d,'name','Name')}</div>
      <div class="short-traits">${pick(d,'species',speciesOptions(m.homebrew,v.species))}${pick(d,'who',optionsOf(pronouns,v.who))}${pick(d,'age',optionsOf(ages,v.age))}</div>
      ${line(d,'calling')}</div>
    <div class="traits">${traits.map(k=>passage(d,k)).join('')}</div>
    <section class="bonds" aria-label="Relationships"><div class="section-head"><h2>Relationships</h2></div>
      ${m.ties?`<p class="known-ties">${e(m.ties)}</p>`:''}<ul id="bonds">${bondsView(d)}</ul>
      <div class="actions">${npc('add-bond',icon('plus')+'Another relationship')}</div></section>
    ${line(d,'stats')}
    <div class="keep-bar">${npc('save',m.filling?'Save what is new':'Save','','primary')}${m.filling?npc('leave','Leave it as it was'):npc('save-next','Save and meet another')}${npc('roll-all',icon('dice'),'','on-phone',m.filling?'Roll the rest':'Somebody else')}<p class="error" role="alert"></p></div></div>`
}
