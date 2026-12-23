// One amount of damage for many: a fireball with its saving throws, or one pool that runs through a horde.
import {escape as e} from '../../core/journal.ts'
import {average,parseDice,rollDice,signed} from '../../homebrew/calc.ts'
import {abilityKeys,abilityNames,type Ability} from '../../homebrew/schema.ts'
import {everyone,hurt,note,spill,standing,toggleCondition,type Cast,type Combatant,type State} from './model.ts'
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
  if(condition)for(const {key,share} of hits)if(share==='full'||share==='double'){
    const c=everyone(s,cast).find(x=>x.key===key)
    if(c&&c.state!=='dead'&&!c.conditions.some(x=>x.toLowerCase()===condition.toLowerCase()))s=toggleCondition(s,cast,key,condition)
  }
  return s
}
export const saveOf=(c:Combatant,ability:Ability)=>c.stats?.saves[ability]??c.hero?.saves?.[ability]

const shares:[string,string][]=[['full','Full'],['half','Half'],['none','None'],['double','Double']]
export function areaView(s:State,cast:Cast,conditions:string[],amount=''){
  const there=everyone(s,cast).filter(c=>standing(c)||c.state==='dying'||c.state==='stable').sort((a,b)=>Number(a.party)-Number(b.party))
  const kinds=new Map<string,Combatant[]>()
  for(const c of there)if(c.foe)kinds.set(c.foe.id,[...(kinds.get(c.foe.id)??[]),c])
  const row=(c:Combatant)=>{
    const soft=[c.stats?.vulnerabilities&&'vulnerable to '+c.stats.vulnerabilities,c.stats?.resistances&&'resists '+c.stats.resistances,c.stats?.immunities&&'immune to '+c.stats.immunities].filter(Boolean).join(', ')
    return `<li><label><input type="checkbox" name="hit" value="${e(c.key)}" data-kind="${e(c.foe?.id??'')}"><span><strong>${e(c.name)}</strong><small>${e([c.hp+' HP',...c.conditions,soft].filter(Boolean).join(' · '))}</small></span></label>
      <output></output><select aria-label="Damage for ${e(c.name)}">${options(shares)}</select></li>`
  }
  return `<form method="dialog" class="area" data-form="area"><div class="split"><h2 id="war-title">Damage many</h2><button type="button" class="quiet" data-war="shut" data-key="">Close</button></div>
    <div class="form-grid"><label>Damage<input name="amount" required autocomplete="off" value="${e(amount)}" placeholder="28 or 8d6"></label>
    <label>Saving throw<select name="ability"><option value="">No save</option>${options(abilityKeys.map(a=>[a,abilityNames[a]]))}</select></label>
    <label>DC<input name="dc" type="number" inputmode="numeric" min="1" max="40"></label>
    <label>On a success<select name="success">${options([['half','Half damage'],['none','No damage']])}</select></label>
    <label>Condition for those who fail<select name="condition"><option value="">None</option>${options(conditions.map(n=>[n,n]))}</select></label></div>
    <label><input type="checkbox" name="pool"> One pool: what is left over goes on to the next in the list</label>
    <div class="actions">${[...kinds].filter(([,l])=>l.length>1).map(([id,l])=>`<button type="button" data-war="area-kind" data-key="${e(id)}">All ${l.length} × ${e(l[0].foe!.name)}</button>`).join('')}
      <button type="button" data-war="area-foes" data-key="">All foes</button><button type="button" data-war="area-save" data-key="">Roll the saves of the foes</button></div>
    <ul class="targets">${there.map(row).join('')}</ul><p><small>Set characters to Half when their players make the save.</small></p>
    <p class="error" role="alert"></p><div class="actions"><button type="submit" class="primary">Deal the damage</button></div></form>`
}

const rowsOf=(form:HTMLElement)=>[...form.querySelectorAll('.targets>li')].map(li=>({
  box:li.querySelector('input')!,share:li.querySelector('select')!,said:li.querySelector('output')!}))
/** Ticks these, or lets go of them when all are ticked. */
export function tick(form:HTMLElement,which:(kind:string)=>boolean){
  const found=rowsOf(form).filter(r=>which(r.box.dataset.kind!)),on=!found.every(r=>r.box.checked)
  for(const r of found)r.box.checked=on
}
export function rollSaves(form:HTMLFormElement,s:State,cast:Cast,rng:()=>number=Math.random){
  const field=(name:string)=>(form.elements.namedItem(name) as HTMLInputElement).value
  const ability=field('ability') as Ability|'',dc=Number(field('dc'))
  if(!ability||!dc)throw Error('Choose a saving throw and a DC first.')
  const all=new Map(everyone(s,cast).map(c=>[c.key,c])),chosen=rowsOf(form).filter(r=>r.box.checked&&r.box.dataset.kind)
  if(!chosen.length)throw Error('Tick the foes that are hit first.')
  for(const r of chosen){
    const c=all.get(r.box.value)!,bonus=saveOf(c,ability)??0,die=1+Math.floor(rng()*20),total=die+bonus
    r.share.value=total>=dc?field('success'):'full'
    r.said.textContent=total+(total>=dc?' saves':' fails')
    r.said.title='d20 '+die+' '+signed(bonus)
  }
}
export function readBlast(form:HTMLFormElement):Blast{
  const field=(name:string)=>form.elements.namedItem(name) as HTMLInputElement
  const hits=rowsOf(form).filter(r=>r.box.checked).map(r=>({key:r.box.value,share:r.share.value as Share}))
  if(!hits.length)throw Error('Tick at least one target.')
  return {amount:points(field('amount').value),hits,pool:field('pool').checked,condition:field('condition').value}
}
