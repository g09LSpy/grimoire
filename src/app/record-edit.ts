// The add and edit form for one record.
import {display,entry,escape as e,revise} from '../core/journal.ts'
import * as tools from '../features/campaign/editor.ts'
import {isOlderName} from '../homebrew/convert.ts'
import {typeOf} from '../homebrew/schema.ts'
import type {VaultRecord as Row} from '../sync/vault.ts'
import {put,switchCampaign} from './changes.ts'
import {closeDialog,error,modal} from './dialog.ts'
import {bodyValue,chapterEdited,formFields,imageTypes,inputHints,isLong,isLongField,maxImageBytes,setFieldValues,tagsValue,titleValue} from './fields.ts'
import {hooks} from './hooks.ts'
import {$,area,btn,input,val} from './markup.ts'
import {state} from './state.ts'

// These kinds are edited in their chapter's own editor, not in the dialog.
function openChapterEditor(kind:string,existing?:Row,form=false){
  state.focus=existing?(form?'edit:':'')+existing.id:'new:'+kind
  state.current=kind==='Homebrew'?'Rules':kind==='Monsters'?'Monsters':'Gear'
  closeDialog()
  hooks.render().catch(error)
}

// Structured homebrew prints its name, text and numbers from one form. Changing them here would break that structure.
const typeOfRow=(r:Row)=>r.fields.brew===undefined?undefined:typeOf(r)
const guided=(r:Row)=>'<p>The name, text and numbers of this entry are kept in its guided form, which keeps them in step.</p>'+
  `<div class="actions">${btn('guided','Open the guided form',r.id)}</div>`

/** Goes straight to the guided form of a homebrew entry. */
export const editGuided=(r:Row)=>openChapterEditor(r.kind,r,true)

const title=(kind:string,existing?:Row)=>existing?'Edit '+kind:kind==='Campaign'?'Start a campaign':'Add to '+kind

function form(kind:string,r:Row,fields:string[]){
  const review=r.review.length
    ?`<p>Check against the 2024 rules · ${e(r.review.join(', '))}</p><label><input id="reviewed" type="checkbox">I reviewed these choices</label>`
    :''
  const controls=fields.map((k,i)=>isLongField(k)||isLong(r.fields[k])?area('field'+i,e(k)):
    input('field'+i,e(k),r.fields[k],inputHints(kind,k))).join('')
  const done=['Prep','Quests'].includes(kind)
    ?`<label><input type="checkbox" id="done" ${r.fields.done?'checked':''}>Resolved</label>`:''
  // The picture of a map is its old drawing.
  const portrait=kind!=='Atlas'
    ?'<label>Portrait or image<input type="file" id="portrait" accept="image/png,image/jpeg,image/webp"></label>':''
  const structured=!!typeOfRow(r)
  return (structured?guided(r):input('title','Name',r.title,'required autofocus maxlength="600"'))+
    review+
    tools.statusSelect('status',r.tags)+
    controls+
    done+
    (structured?'':area('body',kind==='Sessions'?'Recap':'Description · Markdown and [[links]]',r.body))+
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
  const structured=!!typeOfRow(r)
  if(!structured&&!val('title').trim())throw Error('Give the entry a name.')
  const values=setFieldValues({...r.fields},r.fields,fields.map((k,i)=>[k,val('field'+i)]))
  if($('#done'))values.done=$<HTMLInputElement>('#done').checked
  tools.readExtras(r,values,state.vault.records)
  const file=chosenPortrait()
  const imageId=file?crypto.randomUUID():r.imageId
  // What was chosen before would stay in front of the new picture.
  if(file){
    delete values.face
    if(values.hero&&typeof values.hero==='object')values.hero={...values.hero,portrait:''}
  }
  const changes={
    imageId,
    fields:values,
    ...(structured?{}:{title:titleValue(val('title'),r.title),body:bodyValue(val('body'),r.body)}),
    tags:chosenTags(r),
    review:$<HTMLInputElement>('#reviewed')?.checked?[]:r.review
  }
  await put(existing?revise(r,changes):{...r,...changes},file?[{id:imageId!,blob:file}]:[])
  if(!existing&&kind==='Campaign'&&state.active!==r.id)await switchCampaign(r.id)
}

/** `details` opens the entry form for kinds that have an editor of their own as well. */
export function edit(kind:string,existing?:Row,details=false){
  if(chapterEdited.includes(kind)&&!(details&&existing))return openChapterEditor(kind,existing)
  const r=existing||entry(kind,'','',kind==='Sessions'?{dossier:{Stage:'Planning'}}:{})
  const type=typeOfRow(r),fields=formFields(kind,r.fields).filter(k=>!type||!isOlderName(type,k))
  modal(title(kind,existing),form(kind,r,fields),()=>save(kind,r,fields,existing))
  // Set values as properties: attributes would drop line breaks.
  fields.forEach((k,i)=>{ $<HTMLInputElement>('#field'+i).value=display(r.fields[k]??'') })
  if($('#body'))$<HTMLTextAreaElement>('#body').value=r.body
  tools.bindExtras(r,state.vault.records)
}
