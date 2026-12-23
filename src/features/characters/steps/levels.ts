import {escape as e} from '../../../core/journal.ts'
import {derive} from '../engine.ts'
import type {Hero} from '../draft.ts'
import type {Builder} from '../state.ts'
import {choicePanel} from '../choice-view.ts'
import {featuresOf} from '../features.ts'
import {multiclassProblem} from '../growth.ts'
import {list,names} from '../lists.ts'
import {featureList} from '../page-view.ts'
import {button,input,lore,select,summary} from '../ui.ts'

const history=(c:Hero)=>'<ol class="level-list">'+c.levels.map((k,i)=>
  '<li>'+e(k)+' · '+(i===0?'Maximum':c.rolls[i]?'Rolled '+e(c.rolls[i]):'Average')+'</li>').join('')+'</ol>'

function advance(b:Builder,level:number){
  if(level>=20)return '<p>Level 20 reached.</p>'
  const problem=multiclassProblem(b.hero,b.data,b.nextClass)
  return '<div class="hero-form">'+select('next','Next class',names(list(b.data,b.hero,'classes')),b.nextClass)+
    select('hpMode','Hit points',['Average','Roll','Typed'],b.hpMode)+(b.hpMode==='Typed'?input('hpTyped','The die showed',b.hpTyped||'','number'):'')+'</div>'+
    (problem?'<p class="hero-note">'+e(problem)+'. The rules ask for this, and you may allow it all the same.</p>':'')+
    '<div class="actions">'+button('level','Advance to level '+(level+1),'primary')+(level>1?button('undo','Remove last level'):'')+'</div>'
}

export function levels(b:Builder){
  const c=b.hero,{level}=derive(c)
  const gained=[...new Set(c.levels)].map(k=>featuresOf(c,b.data,k)).filter(l=>l.length)
  return '<h3>Levels · '+e(summary(c))+'</h3>'+history(c)+advance(b,level)+(level>=20?button('undo','Remove last level'):'')+
    '<h3>Choices</h3>'+choicePanel(c,b.data)+
    (gained.length?'<details data-open="gained"><summary>Features so far</summary>'+gained.map(l=>featureList(l)).join('')+'</details>':'')+
    lore(b.data,c,'classes',b.nextClass)
}
