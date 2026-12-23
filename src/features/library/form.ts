// The plain form for rules and glossary entries, which are text only. Everything else has the structured editor.
import {entry,revise,escape as e} from '../../core/journal.ts'
import type {VaultRecord as Row} from '../../sync/vault.ts'
import {descriptors} from '../../homebrew/schema.ts'
import {typesOfTab} from './brew-draft.ts'
import type {Item} from './data.ts'
import {btn,input,label,select} from './ui.ts'

export type TextDraft={title:string,body:string,group:string,original?:Row,derivedFrom?:string}
export const textDraft=(group='rules'):TextDraft=>({title:'',body:'',group})
export const editText=(row:Row):TextDraft=>
  ({title:row.title,body:row.body,group:String(row.fields.group||'rules'),original:row})
export const copyText=(x:Item):TextDraft=>
  ({title:x.title+' (copy)',body:x.body,group:x.group||'rules',derivedFrom:x.id})

export function textForm({title,body,group,original}:TextDraft){
  const groups=[...new Set(['rules','glossary',group])]
  return '<form class="panel stack"><div class="split"><h3>'+(original?'Edit':'New')+' rule text</h3>'+btn('back','Back')+'</div>'+
    '<div class="form-grid">'+input('title','Name',title,false,'required maxlength="180"')+
    select('group','Category',groups.map(k=>[k,label(k)]),group)+
    '<label class="wide">Text · Markdown<textarea name="body" rows="9">'+e(body)+'</textarea></label></div>'+
    '<button class="primary">Save homebrew</button></form>'
}

export function textRecord({original,derivedFrom}:TextDraft,val:(name:string)=>string):Row{
  const title=val('title').trim(),body=val('body'),group=val('group')
  if(!title)throw Error('Enter a name.')
  if(original)return revise(original,{title,body,fields:{...original.fields,group}})
  return entry('Homebrew',title,body,{group,...(derivedFrom?{derivedFrom}:{})})
}

/** Rules can hold nine kinds of homebrew, so a new entry starts with the choice. */
export const typePicker=(tab:string)=>
  '<section class="panel stack"><div class="split"><h3>What do you want to make?</h3>'+btn('back','Back')+'</div><div class="actions">'+
  typesOfTab(tab).map(t=>btn('new-type',descriptors[t].label,t)).join('')+btn('new-type','Rule text','text')+'</div></section>'
