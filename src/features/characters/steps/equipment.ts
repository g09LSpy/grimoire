import {escape as e} from '../../../core/journal.ts'
import {abilities as A} from '../engine.ts'
import {origin} from '../catalog.ts'
import type {Hero} from '../draft.ts'
import type {Builder} from '../state.ts'
import {list,names} from '../lists.ts'
import {area,button,check,input,lore,select} from '../ui.ts'
import {gearLedger} from '../inventory.ts'

function choices(b:Builder){
  const c=b.hero,all=list(b.data,c,'equipment')
  const weapons=all.filter(r=>r.group?.includes('Weapons'))
  const armor=all.filter(r=>/Armor/i.test(r.group||'')&&r.title!=='Shield')
  return '<div class="hero-form">'+select('armor','Armor',['Unarmored',...names(armor)],c.armor)+
    check('shield','Shield',c.shield)+select('weapon','Weapon',names(weapons),c.weapon)+
    select('weaponAbility','Attack ability',A,c.weaponAbility)+input('mastery','Weapon mastery',c.mastery)+
    input('attuned','Attuned items',c.attuned)+area('equipment','Inventory & currency notes',c.equipment)+'</div>'
}

export function equipment(b:Builder){
  const c=b.hero,o=origin(c.background)
  return choices(b)+gearLedger(b.existing,b.rows)+lore(b.data,c,'equipment',c.weapon)+lore(b.data,c,'equipment',c.armor)+
    '<p>'+e(o.equipment)+'</p>'+button('kit','Append background options')+lore(b.data,c,'classes',c.levels[0])
}

export function appendKit(c:Hero){
  c.equipment=[c.equipment,origin(c.background).equipment].filter(Boolean).join('\n')
}
