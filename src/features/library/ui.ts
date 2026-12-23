// Markup and field names shared by the library views.
import {escape as e} from '../../core/journal.ts'
import {coins} from '../campaign/totals.ts'

export const btn=(op:string,label:string,id='',cls='')=>
  '<button type="button"'+(cls?' class="'+cls+'"':'')+' data-lib="'+op+'" data-key="'+e(id)+'">'+e(label)+'</button>'

const units:Record<string,number>={pp:1000,gp:100,ep:50,sp:10,cp:1}
/** "2 gp 5 sp" and plain copper such as "250" as copper pieces. NaN when it is neither. */
export function copper(text:string){
  const amount=text.trim().toLowerCase().replaceAll(',','')
  if(/^\d+$/.test(amount))return Number(amount)
  const part=/(\d+(?:\.\d+)?)\s*([pgesc]p)\b/g
  if(!amount||amount.replace(part,'').trim())return NaN
  const sum=[...amount.matchAll(part)].reduce((n,[,count,unit])=>n+Number(count)*units[unit],0)
  return Math.round(sum*100)/100
}
/** A price as it reads in a shop: "12 gp 3 sp". Empty when there is none. */
export const price=(cp:unknown)=>cp===undefined||cp===''||!Number.isFinite(Number(cp))?'':Number(cp)===0?'0 cp':coins(Number(cp))

const numberAttrs=(name:string)=>'type="number" min="0" '+(['days','progress'].includes(name)?'step="0.5" ':'')
export const input=(name:string,label:string,v:unknown='',num=false,extra='')=>
  '<label>'+e(label)+'<input name="'+e(name)+'" value="'+e(v)+'" '+(num?numberAttrs(name):'')+extra+'></label>'

export const select=(key:string,label:string,opts:string[][],v='')=>'<label>'+e(label)+'<select name="'+key+'">'+
  opts.map(([id,text])=>'<option value="'+e(id)+'" '+(v===id?'selected':'')+'>'+e(text)+'</option>').join('')+
  '</select></label>'

export const choices=(rows:{id:string,title:string}[])=>rows.map(x=>[x.id,x.title])

const labels:Record<string,string>={
  cost:'Materials cost',progress:'Days worked',group:'Category',cr:'CR',hp:'HP',xp:'XP',ac:'AC'
}
export const label=(s:string)=>labels[s]||s[0].toUpperCase()+s.slice(1).replaceAll('-',' ')
