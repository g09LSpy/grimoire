import {escape as e} from '../../../core/journal.ts'
import type {Builder} from '../state.ts'
import {list,names} from '../lists.ts'
import {button,check,input,lore,portrait,select,stats,summary,totalScores} from '../ui.ts'

function keepChoices(b:Builder){
  const c=b.hero
  return '<h3>Keep these choices</h3><div class="hero-checks">'+
    ['Name','Class','Species','Background','Scores','Equipment'].map(k=>check('lock:'+k,k,b.locks.has(k))).join('')+'</div>'+
    button('reroll','Reroll unlocked')+'<p>'+e(summary(c)+' · '+c.background+' · '+c.weapon)+'</p>'+stats(totalScores(c))
}

// Only a new single-class character can jump straight to a higher level.
function startingLevel(b:Builder){
  const {levels}=b.hero
  if(b.existing||levels.slice(1).some(l=>l!==levels[0]))return ''
  return select('startLevel','Starting level',Array.from({length:20},(_,i)=>String(i+1)),String(levels.length))
}

function portraitFields(b:Builder){
  const c=b.hero
  return portrait(c)+
    '<label>Portrait · JPEG or PNG<input type="file" id="hero-portrait" accept="image/png,image/jpeg"></label>'+
    (c.portrait?button('clearportrait','Remove portrait'):'')
}

function classFields(b:Builder){
  const c=b.hero
  const subclasses=list(b.data,c,'subclasses').filter(r=>c.levels.includes(r.parent))
  return select('class','Starting class',names(list(b.data,c,'classes')),c.levels[0])+
    select('subclass','Subclass',['',...names(subclasses)],c.subclass)
}

export function identity(b:Builder){
  const c=b.hero
  return (b.mode==='quick'?keepChoices(b):'')+
    '<div class="hero-form">'+input('name','Character name',b.title)+select('type','Role',['PC','NPC','Pre-gen'],c.type)+
    input('player','Player',c.player)+portraitFields(b)+startingLevel(b)+classFields(b)+'</div>'+
    lore(b.data,c,'classes',c.levels[0])+lore(b.data,c,'subclasses',c.subclass)
}

export function setStartingLevel(b:Builder,n:number){
  const c=b.hero
  if(n<1||n>20)return
  c.levels=Array(n).fill(c.levels[0])
  c.rolls=c.levels.map((_,i)=>c.rolls[i]||0)
}
