import {escape as e} from '../../../core/journal.ts'
import {classes,derive} from '../engine.ts'
import type {Hero} from '../draft.ts'
import type {Builder} from '../state.ts'
import {list,names} from '../lists.ts'
import {button,lore,select,summary} from '../ui.ts'

const history=(c:Hero)=>'<ol>'+c.levels.map((k,i)=>
  '<li>'+e(k)+' · '+(i===0?'Maximum':c.rolls[i]?'Rolled '+e(c.rolls[i]):'Average')+'</li>').join('')+'</ol>'

function advance(b:Builder,level:number){
  if(level>=20)return '<p>Level 20 reached.</p>'
  return '<div class="hero-form">'+select('next','Next class',names(list(b.data,b.hero,'classes')),b.nextClass)+
    select('hpMode','Hit points',['Average','Roll'],b.hpMode)+'</div>'+button('level','Advance to level '+(level+1),'primary')
}

export function levels(b:Builder){
  const c=b.hero,{level}=derive(c)
  return '<h3>Advancement · '+e(summary(c))+'</h3>'+history(c)+advance(b,level)+
    (level>1?button('undo','Remove last level'):'')+
    '<p>Review class choices, prerequisites, feats, ability increases and spells after each level. '+
    'Add later increases to base scores.</p>'+lore(b.data,c,'classes',b.nextClass)
}

// A stored roll of 0 means the average.
export function addLevel(c:Hero,name:string,hpMode:string){
  if(c.levels.length>=20)return false
  const die=Object.hasOwn(classes,name)?classes[name].die:8
  c.levels.push(name)
  c.rolls.push(hpMode==='Roll'?1+Math.floor(Math.random()*die):0)
  return true
}

export function removeLevel(c:Hero){
  if(c.levels.length>1){c.levels.pop();c.rolls.pop()}
}
