// How form input and builder buttons change the open character. No DOM.
import type {Builder} from './state.ts'
import {chooseClass,randomize,rollScores,setBackground,setShield,setSubclass,setWeapon} from './build.ts'
import {setStartingLevel} from './steps/identity.ts'
import {setMethod,swapScore} from './steps/abilities.ts'
import {appendKit,carryShield} from './steps/equipment.ts'
import {toggle} from './steps/training.ts'
import {choices} from './choices.ts'
import {adopt,follow,gainLevel,hitPointRoll,loseLevel,pick,raises,reconcile,suggest,type HitPoints} from './growth.ts'
import {addRule,setOverride} from './steps/homebrew.ts'

export type Effect={changed:boolean,redraw:'none'|'draw'|'refresh'}
const whole=(v:string)=>Math.max(-1000,Math.min(1000,Math.trunc(+v||0)))
const redraws=['class','proficient','expertise','background','species','method','subclass','weapon','armor','feats']

// Builder settings steer the next step. They are not part of the character.
function setting(b:Builder,k:string,arg:string,v:string,checked:boolean):Effect|undefined{
  const quiet=(redraw:Effect['redraw']='none'):Effect=>({changed:false,redraw})
  switch(k){
    case 'lock':if(checked)b.locks.add(arg);else b.locks.delete(arg);return quiet()
    case 'formula':b.formula=v;return quiet()
    case 'low':b.low=whole(v);return quiet()
    case 'high':b.high=whole(v);return quiet()
    case 'next':b.nextClass=v;return quiet('draw')
    case 'hpMode':b.hpMode=v;return quiet('draw')
    case 'hpTyped':b.hpTyped=whole(v);return quiet()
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
    case 'score':c.scores[+arg]=n+raises(c)[+arg];break
    case 'bonus':c.bonus[+arg]=n;break
    case 'rule':c.brew[+arg].body=v;break
    case 'override':setOverride(c,arg,v,n);break
    case 'startLevel':setStartingLevel(b,n);reconcile(c,b.data);break
    case 'class':chooseClass(c,v);b.nextClass=v;reconcile(c,b.data);break
    case 'background':setBackground(c,v);reconcile(c,b.data);break
    case 'species':c.species=v;reconcile(c,b.data);break
    case 'method':setMethod(c,v);break
    case 'shield':setShield(c,checked);break
    case 'subclass':setSubclass(c,v,b.data);break
    case 'weapon':setWeapon(c,v,b.data);break
    case 'feats':case 'proficient':case 'expertise':{
      toggle(c,k,arg,checked)
      if(checked)adopt(c,b.data,k==='feats'?'feat':k==='proficient'?'skill':'expertise',arg)
      follow(c,b.data)
      break
    }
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
    case 'shield':carryShield(b,arg);return true
    case 'kit':appendKit(c);return true
    case 'level':return gainLevel(c,b.data,b.nextClass,hitPointRoll(b.nextClass,{mode:b.hpMode as HitPoints['mode'],typed:b.hpTyped}))
    case 'undo':loseLevel(c,b.data);return true
    case 'fill':suggest(c,b.data);return true
    case 'pick':{
      const [id,value]=arg.split(':').map(decodeURIComponent),x=choices(c,b.data).find(x=>x.id===id)
      if(x)pick(c,b.data,x,value)
      return !!x
    }
    case 'addbrew':addRule(c,b.data,b.brewGroup,field('brewName'),field('brewBody'),field('parent'));return true
    case 'remove':c.brew.splice(+arg,1);return true
    default:return false
  }
}
