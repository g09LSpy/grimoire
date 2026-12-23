// Crafting recipes: starting estimates, the guidance shown with them and delivery.
import {escape as e,markdown,revise} from '../../core/journal.ts'
import type {VaultRecord as Row} from '../../sync/vault.ts'
import {craft,type Item} from './data.ts'
import {putIn} from '../gear/trades.ts'

// SRD base time and cost, read from the crafting table by rarity. Scrolls have their own rules.
export function magicEstimate(x:Item,craftRules:Item[]){
  if(!(x.id.startsWith('magic-items/')&&x.rarity&&x.group!=='Scroll'))return null
  const cells=craftRules.find(r=>r.id.endsWith('crafting-magic-items'))?.body
    .split('\n').map(line=>line.split('|').map(cell=>cell.trim())).find(row=>row[1]===x.rarity)
  return cells?{days:parseInt(cells[2]),cost:100*parseInt(cells[3].replaceAll(',',''))}:null
}

const srdNote='SRD nonmagical estimate · half the price in raw materials and one 8-hour day per 10 GP, rounded up. '+
  'Confirm tool proficiency.'
const magicNote='SRD base time and cost before adjustments. Halve both for consumables other than Spell Scrolls. '+
  'Check proficiency, base items and prepared spells below.'
const ownNote='DM-defined costs and time. See the references below for special recipes.'

// A new recipe for an item, with the estimate the SRD supports.
export function newRecipe(x:Item,craftRules:Item[]){
  const priced=(x.id.startsWith('equipment/')||x.custom&&!x.rarity)&&x.price>0
  const magic=magicEstimate(x,craftRules)
  const estimate=priced?craft(x.price):magic??{days:1,cost:0}
  const fields:Item={id:'',title:x.title,body:'',group:'',item:x.id,...estimate,progress:0}
  return {fields,note:priced?srdNote:magic?magicNote:ownNote}
}

export const recipeNote=(note:string)=>'<p>'+(note||ownNote)+' Track materials manually. Delivery creates one item.</p>'

export const craftDetails=(craftRules:Item[])=>craftRules
  .map(r=>'<details><summary>'+e(r.title)+'</summary><div class="writing">'+markdown(r.body)+'</div></details>').join('')

export const unfinished=(recipe:Item)=>+recipe.progress<+recipe.days

// The finished item goes to a character or the stash, and the recipe remembers who received it.
export function deliver(hero:Row,item:Item,recipeRow:Row,days:unknown):Row[]{
  const fields:Row['fields']={...recipeRow.fields,finished:hero.id,progress:days}
  const brew=fields.brew
  if(brew&&typeof brew==='object')fields.brew={...brew,progress:days}
  return [putIn(hero.id,{id:item.id,title:item.title,qty:1}).change(hero),revise(recipeRow,{fields})]
}
