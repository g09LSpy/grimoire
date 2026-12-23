// The add and edit form for one record.
import {display,entry,escape as e,revise} from '../core/journal.ts'
import * as tools from '../features/campaign/editor.ts'
import type {VaultRecord as Row} from '../sync/vault.ts'
import {put,switchCampaign} from './changes.ts'
import {closeDialog,error,modal} from './dialog.ts'
import {bodyValue,chapterEdited,formFields,imageTypes,inputHints,isLong,isLongField,maxImageBytes,setFieldValues,tagsValue,titleValue} from './fields.ts'
import {hooks} from './hooks.ts'
import {$,area,input,val} from './markup.ts'
import {state} from './state.ts'

// These kinds are edited in their chapter's own editor, not in the dialog.
function openChapterEditor(kind:string,existing?:Row){
  state.focus=existing?.id||'new:'+kind
  state.current=kind==='Homebrew'?'Rules':kind==='Monsters'?'Monsters':'Gear'
  closeDialog()
  hooks.render().catch(error)
}

const title=(kind:string,existing?:Row)=>existing?'Edit '+kind:kind==='Campaign'?'Start a campaign':'Add to '+kind

function form(kind:string,r:Row,fields:string[]){
  const review=r.review.length
    ?`<p>Check against the 2024 rules · ${e(r.review.join(', '))}</p><label><input id="reviewed" type="checkbox">I reviewed these choices</label>`
    :''
  const controls=fields.map((k,i)=>isLongField(k)||isLong(r.fields[k])?area('field'+i,e(k)):
    input('field'+i,e(k),r.fields[k],inputHints(kind,k))).join('')
  const done=['Prep','Quests'].includes(kind)
    ?`<label><input type="checkbox" id="done" ${r.fields.done?'checked':''}>Resolved</label>`:''
  const portrait=['NPCs','Characters','Places','Notes'].includes(kind)
    ?'<label>Portrait or image<input type="file" id="portrait" accept="image/png,image/jpeg,image/webp"></label>':''
  return input('title','Name',r.title,'required autofocus maxlength="600"')+
    review+
    tools.statusSelect('status',r.tags)+
    controls+
    done+
    area('body',kind==='Sessions'?'Recap':'Description · Markdown and [[links]]',r.body)+
    input('tags','Tags, separated by commas',r.tags.join(', '))+
    portrait+
    tools.editExtras(r,state.vault.records)
}

function chosenPortrait(){
  const file=$<HTMLInputElement>('#portrait')?.files?.[0]
  const invalid=file&&(!imageTypes.includes(file.type)||!file.size||file.size>maxImageBytes)
  if(invalid)throw Error('Choose a PNG, JPEG or WebP up to 12 MiB.')
  return file
}

// The status is a tag. The list only counts when it was changed, so a status typed among the tags works too.
function chosenTags(r:Row){
  const tags=tagsValue(val('tags'),r.tags),status=val('status')
  return status===tools.statusOf(r.tags)?tags:tools.withStatus(tags,status)
}

async function save(kind:string,r:Row,fields:string[],existing?:Row){
  if(!val('title').trim())throw Error('Give the entry a name.')
  const values=setFieldValues({...r.fields},r.fields,fields.map((k,i)=>[k,val('field'+i)]))
  if($('#done'))values.done=$<HTMLInputElement>('#done').checked
  tools.readExtras(r,values,state.vault.records)
  const file=chosenPortrait()
  const imageId=file?crypto.randomUUID():r.imageId
  const changes={
    imageId,
    title:titleValue(val('title'),r.title),
    fields:values,
    body:bodyValue(val('body'),r.body),
    tags:chosenTags(r),
    review:$<HTMLInputElement>('#reviewed')?.checked?[]:r.review
  }
  const assets=file?[...state.vault.assets,{id:imageId!,blob:file}]:state.vault.assets
  await put(existing?revise(r,changes):{...r,...changes},assets)
  if(!existing&&kind==='Campaign'&&state.active!==r.id)await switchCampaign(r.id)
}

/** `details` opens the entry form for kinds that have an editor of their own as well. */
export function edit(kind:string,existing?:Row,details=false){
  if(chapterEdited.includes(kind)&&!(details&&existing))return openChapterEditor(kind,existing)
  const r=existing||entry(kind,'')
  const fields=formFields(kind,r.fields)
  modal(title(kind,existing),form(kind,r,fields),()=>save(kind,r,fields,existing))
  // Set values as properties: attributes would drop line breaks.
  fields.forEach((k,i)=>{ $<HTMLInputElement>('#field'+i).value=display(r.fields[k]??'') })
  $<HTMLTextAreaElement>('#body').value=r.body
  tools.bindExtras(r,state.vault.records)
}
