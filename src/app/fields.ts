// Which record fields the edit form and the entry view offer, and how form text maps back to stored values.
import {display} from '../core/journal.ts'

export const schema:Record<string,string[]>={
  Campaign:['Arc','Session','Location','Date'],
  Characters:['Player','Class and levels','Species','Background','Ability increases','Origin feat','Weapon mastery','AC','Current HP','Max HP'],
  NPCs:['Species','Occupation','Motive'],
  Monster:['Initiative','AC','HP'],
  Monsters:['Initiative','AC','HP','CR'],
  Gear:['Owner','Quantity','Weight','Value'],
  Prep:['Quantity','Priority','Paint status'],
  Places:['Region'],
  Pins:['Map','Coordinates'],
  Atlas:['Scale','Parent'],
  Homebrew:['Type','Source']
}

// Limits for attached pictures.
export const imageTypes=['image/png','image/jpeg','image/webp']
export const maxImageBytes=12*1024*1024

// Characters with a full sheet edit these there.
const onHeroSheet=['Player','Class and levels','Species','Background','AC','Current HP','Max HP','Weapon mastery']
const notOnForm=['partyMap','done','Race']
const notOnView=['partyMap','lines','starred','spotlight']

export function formFields(kind:string,fields:Record<string,unknown>){
  const names=[...new Set([...(schema[kind]||[]),...Object.keys(fields)])]
  return names.filter(k=>{
    if(fields.hero&&onHeroSheet.includes(k))return false
    if(notOnForm.includes(k))return false
    const type=typeof fields[k]
    return type==='string'||type==='undefined'||type==='number'
  })
}

export const viewFields=(fields:Record<string,unknown>)=>
  Object.entries(fields).filter(([k,v])=>!notOnView.includes(k)&&typeof v!=='object'&&v!=='')

// Long or multi-line values get a text area.
export const isLong=(value:unknown)=>/[\n\r]|.{91}/.test(display(value??''))

// Form controls normalise line endings, so an untouched value keeps its stored form.
export const lineEndings=(text:string)=>text.replace(/\r\n?/g,'\n')

export function setFieldValues(values:Record<string,unknown>,stored:Record<string,unknown>,entered:[string,string][]){
  for(const [key,value] of entered){
    // defineProperty so that a field literally named __proto__ stays an ordinary field.
    if(value!==lineEndings(display(stored[key]??'')))Object.defineProperty(values,key,{value,enumerable:true,writable:true,configurable:true})
  }
  return values
}

export const titleValue=(entered:string,stored:string)=>entered===stored.replace(/[\r\n]/g,'')?stored:entered.trim()
export const bodyValue=(entered:string,stored:string)=>entered===lineEndings(stored)?stored:entered
export const tagsValue=(entered:string,stored:string[])=>
  entered===stored.join(', ')?stored:entered.split(',').map(t=>t.trim()).filter(Boolean)
