// What the homebrew editor opens with, and the record it saves. A later "paste a stat block" only has to make a Draft.
import {entry,revise} from '../../core/journal.ts'
import type {VaultRecord as Row} from '../../sync/vault.ts'
import {fromOfficial,lift,store} from '../../homebrew/convert.ts'
import {blank,brewTypes,descriptors,type Brew,type BrewType} from '../../homebrew/schema.ts'
import {structured} from './catalog.ts'
import type {Item} from './data.ts'

export type Draft={title:string,brew:Brew,original?:Row,derivedFrom?:string,
  /** Said above the form, for example that the text came from an older version. */ notes:string[],
  /** The text as an older version stored it, shown beside the structured form. */ source?:string}

export const typesOfTab=(tab:string):BrewType[]=>
  tab==='Monsters'?['monster']:tab==='Gear'?['item']:brewTypes.filter(t=>descriptors[t].kind==='Homebrew')
export const typeOfGroup=(group:string)=>brewTypes.find(t=>descriptors[t].group===group)

export function newDraft(type:BrewType):Draft{
  const brew=blank(type) as Brew
  if(brew.type==='item')brew.category='Adventuring Gear'
  return {title:'',brew,notes:[]}
}

export function recipeDraft(x?:Item,{days=1,cost=0}:{days?:number,cost?:number}={}):Draft{
  return {title:x?.title??'',brew:{schema:1,type:'recipe',...(x?{output:x.id}:{}),days,cost,progress:0},notes:[]}
}

/** Throws the reason when the entry cannot be edited here. */
export function editDraft(row:Row):Draft{
  const found=structured(row)
  if(!('brew' in found))throw Error(found.reason)
  const draft:Draft={title:row.title,brew:structuredClone(found.brew),original:row,notes:[]}
  if(found.rebuilt)draft.notes.push('An older version of Grimoire changed this entry ('+found.rebuilt.join(', ')+'). '+
    'The form was filled from those changes.')
  if(found.status==='lifted'&&!found.rebuilt){
    draft.source=row.body
    draft.notes.push('This entry was written as free text. Check the form: what could not be placed is under Description or Other details.')
  }
  return draft
}

/** Reads a damaged entry again from its plain text and fields. */
export function rescueDraft(row:Row):Draft{
  const again=lift(row,true)
  if(!('brew' in again))throw Error(again.reason)
  return {title:row.title,brew:again.brew,original:row,source:row.body,
    notes:['The structured data of this entry was damaged. The form was filled from its text. The old version stays in the history.']}
}

/** A copy to change. Undefined for entries without a structured form, such as rules. */
export function copyDraft(x:Item,row?:Row):Draft|undefined{
  if(row){
    const found=structured(row)
    return 'brew' in found?
      {title:x.title+' (copy)',brew:structuredClone(found.brew),derivedFrom:x.id,notes:[]}:undefined
  }
  const category=x.id.split('/')[0]
  if(['rules','glossary'].includes(category))return
  const {title,brew}=fromOfficial(category,x)
  return {title:title+' (copy)',brew,derivedFrom:x.id,notes:['Based on '+title+' from the SRD. The original stays as it is.']}
}

export function draftRecord({title,brew,original,derivedFrom}:Draft):Row{
  const saved=store(original,title.trim(),brew)
  if(original)return revise(original,{title:saved.title,body:saved.body,fields:saved.fields})
  return entry(saved.kind,saved.title,saved.body,{...saved.fields,...(derivedFrom?{derivedFrom}:{})})
}
