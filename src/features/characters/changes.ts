// How form input and builder buttons change the open character. No DOM.
import type {Builder} from './state.ts'
import {chooseClass,randomize,rollScores,setBackground,setShield,setSubclass,setWeapon} from './build.ts'
import {setStartingLevel} from './steps/identity.ts'
import {setMethod,swapScore} from './steps/abilities.ts'
import {appendKit,shieldBonus} from './steps/equipment.ts'
import {toggle} from './steps/training.ts'
import {addLevel,removeLevel} from './steps/levels.ts'
import {addRule,setOverride} from './steps/homebrew.ts'

export type Effect={changed:boolean,redraw:'none'|'draw'|'refresh'}
const whole=(v:string)=>Math.max(-1000,Math.min(1000,Math.trunc(+v||0)))
const redraws=['class','background','species','method','subclass','weapon','armor','feats']

// Builder settings steer the next step. They are not part of the character.
function setting(b:Builder,k:string,arg:string,v:string,checked:boolean):Effect|undefined{
  const quiet=(redraw:Effect['redraw']='none'):Effect=>({changed:false,redraw})
  switch(k){
    case 'lock':if(checked)b.locks.add(arg);else b.locks.delete(arg);return quiet()
    case 'formula':b.formula=v;return quiet()
    case 'low':b.low=whole(v);return quiet()
    case 'high':b.high=whole(v);return quiet()
    case 'next':b.nextClass=v;return quiet('draw')
    case 'hpMode':b.hpMode=v;return quiet()
    case 'group':b.brewGroup=v;return quiet('draw')
    case 'brewName':case 'brewBody':case 'parent':return quiet()
  }
}

export function applyInput(b:Builder,key:string,v:string,checked:boolean):Effect{
  const [k,...rest]=key.split(':'),arg=rest.join(':'),n=whole(v),c=b.hero
  const set=setting(b,k,arg,v,checked)
  if(set)return set
  switch(k){
    case 'name':b.title=v;break
    case 'body':b.body=v;break
    case 'score':c.scores[+arg]=n;break
    case 'bonus':c.bonus[+arg]=n;break
    case 'rule':c.brew[+arg].body=v;break
    case 'override':setOverride(c,arg,v,n);break
    case 'startLevel':setStartingLevel(b,n);break
    case 'class':chooseClass(c,v);b.nextClass=v;break
    case 'background':setBackground(c,v);break
    case 'method':setMethod(c,v);break
    case 'shield':setShield(c,checked);break
    case 'subclass':setSubclass(c,v,b.data);break
    case 'weapon':setWeapon(c,v,b.data);break
    case 'feats':case 'proficient':case 'expertise':toggle(c,k,arg,checked);break
    default:if(Object.hasOwn(c,k))(c as any)[k]=v
  }
  return {changed:true,redraw:redraws.includes(k)?'draw':'refresh'}
}

// True when the button changed the character and the step must be redrawn.
export function applyAction(b:Builder,op:string,arg:string,field:(key:string)=>string):boolean{
  const c=b.hero
  switch(op){
    case 'clearportrait':c.portrait='';return true
    case 'reroll':randomize(b);return true
    case 'roll':rollScores(c,b);return true
    case 'swap':swapScore(c,+arg);return true
    case 'shield':setShield(c,true,shieldBonus(b,arg));return true
    case 'kit':appendKit(c);return true
    case 'level':return addLevel(c,b.nextClass,b.hpMode)
    case 'undo':removeLevel(c);return true
    case 'addbrew':addRule(c,b.data,b.brewGroup,field('brewName'),field('brewBody'),field('parent'));return true
    case 'remove':c.brew.splice(+arg,1);return true
    default:return false
  }
}
