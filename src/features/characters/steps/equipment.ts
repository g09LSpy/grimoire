import {escape as e} from '../../../core/journal.ts'
import {abilities as A,derive} from '../engine.ts'
import {origin} from '../catalog.ts'
import type {Hero} from '../draft.ts'
import type {Builder} from '../state.ts'
import {armorClass} from '../../../homebrew/calc.ts'
import {list,names,optionBrew} from '../lists.ts'
import {area,button,check,input,lore,plus,select} from '../ui.ts'
import {setShield} from '../build.ts'
import {gearLedger} from '../inventory.ts'

function choices(b:Builder){
  const c=b.hero,all=list(b.data,c,'equipment')
  const weapons=all.filter(r=>r.group?.includes('Weapons'))
  const armor=all.filter(r=>/Armor/i.test(r.group||''))
  return '<div class="hero-form">'+select('armor','Armor',['Unarmored',...names(armor)],c.armor)+
    check('shield','Shield',c.shield)+select('weapon','Weapon',names(weapons),c.weapon)+
    select('weaponAbility','Attack ability',A,c.weaponAbility)+input('mastery','Weapon mastery',c.mastery)+
    input('attuned','Attuned items',c.attuned)+area('equipment','Inventory & currency notes',c.equipment)+'</div>'
}

const ownShields=(b:Builder)=>list(b.data,b.hero,'equipment').filter(r=>r.group==='Shield'&&r.brew)
function shieldBonus(b:Builder,id:string){
  const brew=ownShields(b).find(r=>r.id===id)?.brew
  return brew?.type==='item'?armorClass(brew):undefined
}
// The sheet only stores that a shield is carried, so its name goes into the equipment notes.
export function carryShield(b:Builder,id:string){
  const c=b.hero,title=ownShields(b).find(r=>r.id===id)?.title
  if(!title)return
  setShield(c,true,shieldBonus(b,id))
  if(!c.equipment.split('\n').includes(title))c.equipment=[c.equipment,title].filter(Boolean).join('\n')
}
const shields=(b:Builder)=>{
  const own=ownShields(b)
  return own.length?'<div class="actions">'+own.map(r=>
    button('shield:'+r.id,'Carry '+r.title+' ('+plus(shieldBonus(b,r.id)??0)+' AC)')).join('')+'</div>':''
}

/** Attack and damage with the chosen ability, magic bonus included. */
export function weaponLine(b:Builder){
  const c=b.hero,item=optionBrew(b.data,c,'equipment',c.weapon,'item'),w=item?.weapon
  if(!item||!w)return ''
  const d=derive(c),add=(d.mods[c.weaponAbility]??0)+(item.bonus??0)
  const dice=(formula:string)=>formula+(add?(add<0?' - ':' + ')+Math.abs(add):'')
  const damage=(w.damage??[]).map((x,i)=>(i?x.dice:dice(x.dice))+(x.type?' '+x.type:'')).join(' plus ')
  return [plus(d.attack)+' to hit',damage,w.versatile?dice(w.versatile)+' in two hands':'',w.range?'Range '+w.range+' ft.':'',
    ...(w.properties??[]),w.mastery?'Mastery '+w.mastery:''].filter(Boolean).join(' · ')
}
const weapon=(b:Builder)=>{
  const line=weaponLine(b)
  return line?'<p><strong>'+e(b.hero.weapon)+'</strong> · '+e(line)+'</p>':''
}

export function equipment(b:Builder){
  const c=b.hero,o=origin(c.background)
  return choices(b)+shields(b)+weapon(b)+gearLedger(b.existing,b.rows)+lore(b.data,c,'equipment',c.weapon)+lore(b.data,c,'equipment',c.armor)+
    '<p>'+e(o.equipment)+'</p>'+button('kit','Append background options')+lore(b.data,c,'classes',c.levels[0])
}

export function appendKit(c:Hero){
  c.equipment=[c.equipment,origin(c.background).equipment].filter(Boolean).join('\n')
}
