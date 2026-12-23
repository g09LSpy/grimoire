import {skills} from '../engine.ts'
import type {Hero} from '../draft.ts'
import type {Builder} from '../state.ts'
import {list,names,optionBrew} from '../lists.ts'
import {escape as e} from '../../../core/journal.ts'
import {area,check,lore} from '../ui.ts'

type Choice='proficient'|'expertise'|'feats'

// Keep earlier picks visible even when the list no longer offers them.
const checks=(c:Hero,key:Choice,values:string[])=>'<div class="hero-checks">'+
  [...new Set([...values,...c[key]])].map(k=>check(key+':'+k,k,c[key].includes(k))).join('')+'</div>'

// What the first class trains. The DM ticks the choices below.
function classTraining(b:Builder){
  const name=b.hero.levels[0],brew=optionBrew(b.data,b.hero,'classes',name,'class')
  if(!brew)return ''
  const skill=brew.skills
  const lines=[
    skill?.choose?'Choose '+skill.choose+' skills: '+(skill.from?.join(', ')||'any'):'',
    brew.saves?.length?'Saves: '+brew.saves.join(', '):'',brew.weapons?'Weapons: '+brew.weapons:'',
    brew.armor?.length?'Armor: '+brew.armor.join(', '):'',brew.tools?'Tools: '+brew.tools:''
  ].filter(Boolean)
  return lines.length?'<p>'+e(name+' · '+lines.join(' · '))+'</p>':''
}

export function training(b:Builder){
  const c=b.hero
  return '<h3>Proficiencies</h3>'+classTraining(b)+checks(c,'proficient',Object.keys(skills))+
    '<details><summary>Expertise</summary>'+checks(c,'expertise',Object.keys(skills))+'</details>'+
    '<h3>Feats</h3>'+checks(c,'feats',names(list(b.data,c,'feats')))+c.feats.map(k=>lore(b.data,c,'feats',k)).join('')+
    area('features','Features and class choices',c.features)
}

export function toggle(c:Hero,key:Choice,value:string,on:boolean){
  c[key]=on?[...c[key],value]:c[key].filter(x=>x!==value)
}
