// One amount of damage for many: a fireball with its saving throws, or one pool that runs through a horde.
import {escape as e} from '../../core/journal.ts'
import {average,parseDice,rollDice,signed} from '../../homebrew/calc.ts'
import {abilityKeys,abilityNames,type Ability} from '../../homebrew/schema.ts'
import {everyone,hurt,note,plainName,spill,standing,toggleCondition,type Cast,type Combatant,type State} from './model.ts'
import {options} from './words.ts'

export type Share='full'|'half'|'none'|'double'
export type Hit={key:string,share:Share}
export type Blast={amount:number,hits:Hit[],/** One total that runs from one to the next. */ pool?:boolean,/** For those who fail, so everyone but 'half' and 'none'. */ condition?:string}
const portion=(n:number,share:Share)=>share==='full'?n:share==='double'?n*2:share==='half'?Math.floor(n/2):0

/** Typed points: 12, 12+7 or 8d6. */
export function points(text:string,rng:()=>number=Math.random){
  const clean=text.trim(),dice=parseDice(clean)
  if(!dice)throw Error('Type a number, or dice such as 8d6.')
  return Math.max(0,dice.terms.length?rollDice(clean,rng):average(clean)!)
}
export function strike(s:State,cast:Cast,{amount,hits,pool,condition}:Blast):State{
  if(pool)return spill(note(s,amount+' damage for the whole group'),cast,hits.map(h=>h.key),amount)
  for(const {key,share} of hits)s=hurt(s,cast,key,portion(amount,share))
  condition=condition&&plainName(condition)
  if(condition)for(const {key,share} of hits)if(share==='full'||share==='double'){
    const c=everyone(s,cast).find(x=>x.key===key)
    if(c&&c.state!=='dead'&&!c.conditions.some(x=>x.toLowerCase()===condition!.toLowerCase()))s=toggleCondition(s,cast,key,condition)
  }
  return s
}
const has=(c:Combatant,...names:string[])=>c.conditions.some(x=>names.includes(x.toLowerCase()))
/** Exhaustion counts against every save. */
export const saveOf=(c:Combatant,ability:Ability)=>(c.stats?.saves[ability]??c.hero?.saves?.[ability]??0)-2*c.exhaustion
/** Rolls a save as the conditions have it: the helpless fail Strength and Dexterity, the restrained roll Dexterity twice. */
export function rollSave(c:Combatant,ability:Ability,dc:number,rng:()=>number=Math.random){
  const d20=()=>1+Math.floor(rng()*20),bonus=saveOf(c,ability)
  if((ability==='STR'||ability==='DEX')&&has(c,'paralyzed','petrified','stunned','unconscious'))return {saved:false,said:'fails',how:'Fails by its condition'}
  const slow=ability==='DEX'&&has(c,'restrained'),dice=slow?[d20(),d20()]:[d20()],total=Math.min(...dice)+bonus
  return {saved:total>=dc,said:total+(total>=dc?' saves':' fails'),how:'d20 '+dice.join(' and ')+(slow?', the lower one':'')+' '+signed(bonus)}
}

const shares:[string,string][]=[['full','Full'],['half','Half'],['none','None'],['double','Double']]
export function areaView(s:State,cast:Cast,conditions:string[],amount=''){
  const there=everyone(s,cast).filter(c=>standing(c)||c.state==='dying'||c.state==='stable').sort((a,b)=>Number(a.party)-Number(b.party))
  const kinds=new Map<string,Combatant[]>()
  for(const c of there)if(c.foe)kinds.set(c.foe.id,[...(kinds.get(c.foe.id)??[]),c])
  const row=(c:Combatant)=>{
    const soft=[c.stats?.vulnerabilities&&'vulnerable to '+c.stats.vulnerabilities,c.stats?.resistances&&'resists '+c.stats.resistances,c.stats?.immunities&&'immune to '+c.stats.immunities].filter(Boolean).join(', ')
    return `<li><label><input type="checkbox" name="hit" value="${e(c.key)}" data-kind="${e(c.foe?.id??'')}" data-side="${c.party?'party':'foe'}"><span><strong>${e(c.name)}</strong><small>${e([c.hp+' HP',...c.conditions,soft].filter(Boolean).join(' · '))}</small></span></label>
      <output></output><select data-one aria-label="Damage for ${e(c.name)}">${options(shares)}</select></li>`
  }
  return `<form method="dialog" class="area" data-form="area"><div class="split"><h2 id="war-title">Damage many</h2><button type="button" class="quiet" data-war="shut" data-key="">Close</button></div>
    <div class="form-grid"><label>Damage<input name="amount" autofocus required autocomplete="off" value="${e(amount)}" placeholder="28 or 8d6"></label>
    <label>Saving throw<select name="ability" data-one><option value="">No save</option>${options(abilityKeys.map(a=>[a,abilityNames[a]]))}</select></label>
    <label>DC<input name="dc" data-one type="number" inputmode="numeric" min="1" max="40"></label>
    <label>On a success<select name="success" data-one>${options([['half','Half damage'],['none','No damage']])}</select></label>
    <label>Condition for those who fail<select name="condition" data-one><option value="">None</option>${options(conditions.map(n=>[n,n]))}</select></label></div>
    <label><input type="checkbox" name="pool"> One pool: what is left over goes on to the next in the list</label>
    <div class="actions">${[...kinds].filter(([,l])=>l.length>1).map(([id,l])=>`<button type="button" data-war="area-kind" data-key="${e(id)}">All ${l.length} × ${e(l[0].foe!.name)}</button>`).join('')}
      <button type="button" data-war="area-foes" data-key="">All foes</button><button type="button" data-war="area-save" data-key="" data-one>Roll the saves of the foes</button></div>
    <ul class="targets">${there.map(row).join('')}</ul><p><small>Set characters to Half when their players make the save.</small></p>
    <p class="error" role="alert"></p><div class="actions"><button type="submit" class="primary">Deal the damage</button></div></form>`
}

const rowsOf=(form:HTMLElement)=>[...form.querySelectorAll('.targets>li')].map(li=>({
  box:li.querySelector('input')!,share:li.querySelector('select')!,said:li.querySelector('output')!}))
/** A pool runs on until it is spent, so shares, saves and conditions mean nothing for it. */
export function onePool(form:HTMLElement,pool:boolean){
  for(const x of form.querySelectorAll<HTMLInputElement>('[data-one]'))x.disabled=pool
}
/** Ticks these, or lets go of them when all are ticked. */
export function tick(form:HTMLElement,which:(row:DOMStringMap)=>boolean){
  const found=rowsOf(form).filter(r=>which(r.box.dataset)),on=!found.every(r=>r.box.checked)
  for(const r of found)r.box.checked=on
}
export function rollSaves(form:HTMLFormElement,s:State,cast:Cast,rng:()=>number=Math.random){
  const field=(name:string)=>(form.elements.namedItem(name) as HTMLInputElement).value
  const ability=field('ability') as Ability|'',dc=Number(field('dc'))
  if(!ability||!dc)throw Error('Choose a saving throw and a DC first.')
  const all=new Map(everyone(s,cast).map(c=>[c.key,c])),chosen=rowsOf(form).filter(r=>r.box.checked&&r.box.dataset.side==='foe')
  if(!chosen.length)throw Error('Tick the foes that are hit first.')
  for(const r of chosen){
    const {saved,said,how}=rollSave(all.get(r.box.value)!,ability,dc,rng)
    r.share.value=saved?field('success'):'full'
    r.said.textContent=said
    r.said.title=how
  }
}
export function readBlast(form:HTMLFormElement):Blast{
  const field=(name:string)=>form.elements.namedItem(name) as HTMLInputElement
  const hits=rowsOf(form).filter(r=>r.box.checked).map(r=>({key:r.box.value,share:r.share.value as Share}))
  if(!hits.length)throw Error('Tick at least one target.')
  return {amount:points(field('amount').value),hits,pool:field('pool').checked,condition:field('condition').value}
}
