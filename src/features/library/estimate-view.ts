// The challenge rating estimate with the sums behind it.
import {escape as e} from '../../core/journal.ts'
import type {Monster} from '../../homebrew/schema.ts'
import {estimate,type Step} from '../../homebrew/estimate.ts'
import {btn} from './ui.ts'

const steps=(list:Step[])=>'<table class="sums"><tbody>'+list.map(s=>'<tr><th scope="row">'+e(s.label)+(s.note?'<small>'+e(s.note)+'</small>':'')+
  '</th><td>'+e(s.value)+'</td></tr>').join('')+'</tbody></table>'
const half=(name:string,cr:string,list:Step[])=>'<section><h4>'+name+' <span>CR '+e(cr)+'</span></h4>'+steps(list)+'</section>'

/** `editing` offers to take over the number. */
export function estimateView(monster:Monster,{editing=false,open=false}={}){
  const x=estimate(monster)
  if(!x)return '<section class="estimate"><h3>Balance check</h3><p>'+'Enter hit points or an attack to see an estimate.'+'</p></section>'
  const range=x.low===x.high?'':', somewhere from '+x.low+' to '+x.high
  const verdict=!x.stated?'No Challenge Rating chosen yet.':x.stated===x.cr?'That matches the rating you gave it.':'You rated it CR '+x.stated+'.'
  // The last sum is a remark about the source, not a number.
  const sums=x.adjustments.filter(s=>s.label!=='Where this comes from'),source=x.adjustments.find(s=>s.label==='Where this comes from')
  const lists=[...x.warnings.map(w=>'<li>'+e(w)+'</li>'),...x.unread.map(w=>'<li>Not counted: '+e(w)+'</li>')].join('')
  return '<section class="estimate" aria-label="Balance check"><h3>Balance check</h3>'+
    '<p class="verdict"><strong>About CR '+e(x.cr)+'</strong>'+e(range)+'. '+e(verdict)+'</p>'+
    (editing&&x.stated!==x.cr?'<div class="actions">'+btn('use-cr','Use CR '+x.cr,x.cr)+'</div>':'')+
    (lists?'<ul class="warn">'+lists+'</ul>':'')+
    '<details'+(open?' open':'')+'><summary>Show the sums</summary><div class="halves">'+half('Defence',x.defence.cr,x.defence.steps)+
    half('Offence',x.offence.cr,x.offence.steps)+'</div>'+(sums.length?'<h4>Together</h4>'+steps(sums):'')+
    '<p class="credit">'+e(source?.note??'A guide, not a rule: the SRD has no formula for this.')+'</p></details></section>'
}
