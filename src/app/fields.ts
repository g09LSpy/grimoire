// Which record fields the edit form and the entry view offer, and how form text maps back to stored values.
import {display} from '../core/journal.ts'
import {onRebuiltSheet} from '../features/characters/rebuilt-fields.ts'

// The workbench's long texts. They get several lines and their formatting even while they are short.
const longFields=new Set(['Read-aloud text','Dutch narration','Boss phases','Loot','Player handout','Established facts','Open questions',
  'Objectives','Clues and alternatives','Consequences','DM secrets','Clue 1','Clue 2','Clue 3','If ignored','Opening hook',
  'Character ties','Possible scenes','Secrets and clues','Preparation','Actual decisions','Next session','Voice and dialogue',
  'Motives','Relationships','Secrets','Actions','Reactions','What they know','Abilities and saves','Attacks','Traits and tactics',
  'Resistances and immunities','Warning signs','Alternatives to combat','Properties','Upgrades','Features','Paint recipe',
  'Materials','Proficiencies and languages','Attacks and damage','Equipment and currency','Features and traits',
  'Personality and bonds','Backstory','Cantrips and spells'])
export const isLongField=(name:string)=>longFields.has(name)

const numeric=(hint:string)=>'inputmode="decimal" placeholder="'+hint+'"'
const hints:Record<string,Record<string,string>>={
  Prep:{'Print hours':numeric('Total for this batch'),'Filament g':numeric('Batch weight in grams'),'Cost per kg':numeric('€ per kg'),
    Quantity:'inputmode="decimal"',Priority:'placeholder="Essential, later, optional…"'},
  Gear:{Quantity:numeric('Blank counts as one'),Weight:numeric('lb each'),Value:numeric('gp each'),Owner:'placeholder="Name or [[Character]]"'}
}
/** Extra attributes for an input. All of them are fixed text from this file. */
export const inputHints=(kind:string,name:string)=>hints[kind]?.[name]??''

export const schema:Record<string,string[]>={
  Campaign:['Arc','Session','Location','Date'],
  Characters:['Player','Class and levels','Species','Background','Ability increases','Origin feat','Weapon mastery','AC','Current HP','Max HP'],
  NPCs:['Species','Occupation','Motive'],
  Monster:['Initiative','AC','HP'],
  Monsters:['Initiative','AC','HP','CR'],
  Gear:['Owner','Quantity','Weight','Value'],
  Prep:['Quantity','Priority','Paint status','Print hours','Filament g','Cost per kg'],
  Sessions:['Read-aloud text'],
  Scenes:['Read-aloud text'],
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
// These kinds have an editor of their own. In the entry form they show the workbench's fields, which start with a capital.
export const chapterEdited=['Gear','Monsters','Homebrew','Recipes']
const notOnForm=['partyMap','done','Race','originalBody']
const notOnView=['partyMap','originalBody','lines','starred','spotlight']

export function formFields(kind:string,fields:Record<string,unknown>){
  const names=[...new Set([...(schema[kind]||[]),...Object.keys(fields)])]
  return names.filter(k=>{
    if(fields.hero&&(onHeroSheet.includes(k)||(fields.originalCharacter&&onRebuiltSheet(k))))return false
    if(chapterEdited.includes(kind)&&!/^\p{Lu}/u.test(k))return false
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
