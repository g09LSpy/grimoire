import {escape as e} from '../../../core/journal.ts'
import {abilities as A} from '../engine.ts'
import {spellbook} from '../catalog.ts'
import {follow} from '../growth.ts'
import type {Builder} from '../state.ts'
import {spellData} from '../lists.ts'
import {alwaysReady,spellPlan} from '../spell-plan.ts'
import {plus,select} from '../ui.ts'

/** What each class can still learn. Redrawn with every spell that is chosen. */
export function spellCounts(b:Builder){
  const plans=spellPlan(b.hero,b.data),ready=alwaysReady(b.hero,b.data)
  const count=(what:string,x?:{have:number,max:number})=>x?`<span${x.have===x.max?'':' class="off"'}><b>${x.have}</b> of ${x.max} ${what}</span>`:''
  return plans.map(p=>`<p class="counts"><strong>${e(p.klass)}</strong> ${count('cantrips',p.cantrips)}${count(p.prepares?'spells in the book':'prepared spells',p.spells)}${
    p.prepares?`<span>Prepares ${p.prepares} a day</span>`:''}<span>Up to level ${p.top}</span><span>${p.ability} · DC ${p.dc} · attack ${plus(p.attack)}</span></p>`).join('')+
    (ready.length?`<p class="counts"><strong>Always ready</strong> <span>${ready.map(x=>e(x.spell)).join(', ')}</span></p>`:'')
}
export const spells=(b:Builder)=>'<div id="spell-counts">'+spellCounts(b)+'</div>'+select('casting','Casting ability',A,b.hero.casting)+'<div id="spellbook"></div>'

export function bindSpells(root:HTMLElement,b:Builder,changed:()=>void){
  const plans=spellPlan(b.hero,b.data)
  const fits=plans.length?(s:{level?:number,classes?:string[]})=>plans.some(p=>s.classes?.some(k=>p.lists.includes(k))&&(s.level===0?!!p.cantrips:(s.level??99)<=p.top)):undefined
  spellbook(root.querySelector('#spellbook')!,spellData(b.data,b.hero),b.hero.spells,()=>{
    // The list writes in its own copy of the array, so the sheet keeps the same one.
    const mine=b.hero.spells
    follow(b.hero,b.data)
    if(b.hero.spells!==mine){mine.splice(0,mine.length,...b.hero.spells);b.hero.spells=mine}
    root.querySelector('#spell-counts')!.innerHTML=spellCounts(b)
    changed()
  },fits)
}
