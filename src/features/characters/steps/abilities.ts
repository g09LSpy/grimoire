import {escape as e} from '../../../core/journal.ts'
import {abilities as A,cost,derive} from '../engine.ts'
import {origin} from '../catalog.ts'
import {standard,type Hero} from '../draft.ts'
import {raises,setStart,startScores} from '../growth.ts'
import type {Builder} from '../state.ts'
import {button,input,plus,select,stats} from '../ui.ts'

function dice(b:Builder){
  return '<div class="actions">'+['4d6dl1','3d6','2d6+6'].map(f=>button('dice:'+f,f)).join('')+'</div>'+
    '<div class="hero-form">'+input('formula','Dice formula',b.formula)+input('low','Minimum total',b.low,'number')+
    input('high','Maximum · 0 for no limit',b.high,'number')+'</div>'+button('roll','Roll six scores','primary')
}

const scoreBox=(c:Hero)=>(a:string,i:number)=>'<div>'+input('score:'+i,a,startScores(c)[i],'number')+
  input('bonus:'+i,'Bonus',c.bonus[i],'number')+button('swap:'+i,'Move '+a+' →')+'</div>'

export function abilities(b:Builder){
  const c=b.hero,o=origin(c.background)
  return '<div class="hero-form">'+
    select('method','Score method',['Standard array','Point buy','Rolled','Manual'],c.method)+'</div>'+
    (c.method==='Rolled'?dice(b):'')+
    '<p>Background · '+e(o.abilities.join(', '))+' · Move a score right to swap it with its neighbour.</p>'+
    (raises(c).some(Boolean)?'<p>These are the starting scores. Later levels added '+e(A.map((a,i)=>raises(c)[i]?a+' '+plus(raises(c)[i]):'').filter(Boolean).join(', '))+'.</p>':'')+
    '<div class="hero-abilities">'+A.map(scoreBox(c)).join('')+'</div><div id="totals"></div>'+
    '<details><summary>Roll history</summary>'+c.history.map(t=>'<p>'+e(t)+'</p>').join('')+'</details>'
}

// Redrawn on every keystroke without replacing the inputs above it.
export function totals(c:Hero){
  const {mods}=derive(c)
  return stats(Object.fromEntries(A.map((a,i)=>[a,c.scores[i]+c.bonus[i]+' ('+plus(mods[a])+')'])))+
    '<p>Total '+startScores(c).reduce((a,b)=>a+b,0)+(c.method==='Point buy'?' · '+cost(startScores(c))+' / 27 points':'')+'</p>'
}

export function setMethod(c:Hero,method:string){
  c.method=method
  if(method==='Standard array')setStart(c,standard)
  if(method==='Point buy')setStart(c,A.map(()=>8))
}

export function swapScore(c:Hero,i:number){
  const j=(i+1)%6,start=startScores(c)
  ;[start[i],start[j]]=[start[j],start[i]]
  setStart(c,start)
}
