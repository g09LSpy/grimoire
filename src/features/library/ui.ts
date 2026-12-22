// Markup and field names shared by the library views.
import {escape as e} from '../../core/journal.ts'

export const btn=(op:string,label:string,id='')=>
  '<button type="button" data-lib="'+op+'" data-key="'+e(id)+'">'+e(label)+'</button>'

const numberAttrs=(name:string)=>'type="number" min="0" '+(['days','progress'].includes(name)?'step="0.5" ':'')
export const input=(name:string,label:string,v:unknown='',num=false,extra='')=>
  '<label>'+e(label)+'<input name="'+e(name)+'" value="'+e(v)+'" '+(num?numberAttrs(name):'')+extra+'></label>'

export const select=(key:string,label:string,opts:string[][],v='')=>'<label>'+e(label)+'<select name="'+key+'">'+
  opts.map(([id,text])=>'<option value="'+e(id)+'" '+(v===id?'selected':'')+'>'+e(text)+'</option>').join('')+
  '</select></label>'

export const choices=(rows:{id:string,title:string}[])=>rows.map(x=>[x.id,x.title])

export const numeric=['xp','ac','hp','initiative','price','charges','days','cost','progress']
export const recipeFields=['materials','tools','cost','days','progress']
export const monsterFields=['type','size','alignment','cr','xp','ac','hp','initiative','speed','scores','saves','skills',
  'senses','languages','resistances','immunities','vulnerabilities']
export const gearFields=['group','weight','price','rarity','damage','properties','requirements','attunement','charges']

export const fieldsFor=(tab:string,recipe:boolean)=>
  recipe?recipeFields:tab==='Monsters'?monsterFields:tab==='Gear'?gearFields:[]

const labels:Record<string,string>={
  price:'Unit price (cp)',cost:'Materials cost (cp)',progress:'Days worked',group:'Category',
  scores:'Scores (STR → CHA)',saves:'Saves (STR → CHA)',cr:'CR',hp:'HP',xp:'XP',ac:'AC'
}
export const label=(s:string)=>labels[s]||s[0].toUpperCase()+s.slice(1)
