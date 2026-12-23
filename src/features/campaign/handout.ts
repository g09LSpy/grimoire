// A sheet of paper for the players: chosen words and one picture, and nothing else of the entry.
import {escape as e,markdown} from '../../core/journal.ts'
import type {VaultRecord as Row} from '../../sync/vault.ts'
import {dossier} from './engine.ts'

export type Source={name:string,text:string,chosen:boolean}
// Names of fields that hold what players must not read. They are not even offered.
const secret=/secret|private|\bdm\b|what they hide|hidden/i
// Meant to be read by or to the players, so these start ticked.
const meant=['Player handout','Read-aloud text']

/** The texts of an entry that may go on a handout. Notes, tags, links, history and secrets are never among them. */
export function handoutSources(r:Row):Source[]{
  const usable=(v:unknown)=>typeof v==='string'&&!!v.trim()
  // Names of stored settings start with a small letter. They are not prose.
  const own=Object.entries(r.fields).filter(([k,v])=>/^\p{Lu}/u.test(k)&&usable(v))
  const all=[...own,...Object.entries(dossier(r)).filter(([,v])=>usable(v))].filter(([k])=>!secret.test(k))
  const fields=all.map(([name,text])=>({name,text:String(text),chosen:meant.includes(name)}))
  fields.sort((a,b)=>+b.chosen-+a.chosen)
  return [...fields,...(r.body.trim()?[{name:r.kind==='Sessions'?'Recap':'Description',text:r.body,chosen:false}]:[])]
}

/** Links lead to other entries, so only their words stay. */
export const withoutLinks=(text:string)=>text.replace(/\[\[([^\[\]\n]+)\]\]/g,'$1')

export type Handout={title:string,text:string,picture?:string,/** Who painted it, when it came with the app. */ credit?:string}
/** Exactly what is printed. */
export const handoutHtml=({title,text,picture,credit}:Handout)=>
  (title.trim()?`<h2>${e(title.trim())}</h2>`:'')+
  (picture?`<img class="photo" src="${e(picture)}" alt="">${credit?`<p><small>${e(credit)}</small></p>`:''}`:'')+
  (text.trim()?`<div class="writing">${markdown(withoutLinks(text.trim()))}</div>`:'')

// Ctrl+P before the preview must not print the choices either.
const chooser=(r:Row,sources:Source[],picture:boolean)=>`<div class="split no-print"><h2>Player handout</h2>
  <button type="button" data-handout="close">Close</button></div>
  <form class="stack no-print"><p>Only what you put here is printed. Private notes, tags, secrets, links and history stay with you.</p>
  <label>Title on the page<input id="handout-title" value="${e(r.title)}" maxlength="600"></label>
  ${sources.map((s,i)=>`<label><input type="checkbox" data-source="${i}" ${s.chosen?'checked':''}>${e(s.name)}</label>`).join('')}
  <label>Text for the players<textarea id="handout-text" rows="8"></textarea></label>
  <div class="actions"><button type="button" data-handout="selection">Keep only the selected text</button></div>
  ${picture?'<label><input type="checkbox" id="handout-picture">Include the picture</label>':''}
  <p class="error" role="alert"></p>
  <button class="primary" type="submit">Preview</button></form>`

const paper=(h:Handout)=>`<div class="actions no-print"><button type="button" class="primary" data-handout="print">Print</button>
  <button type="button" data-handout="change">Change</button><button type="button" data-handout="close">Close</button></div>
  <article id="paper" aria-label="Preview of the printed page">${handoutHtml(h)}</article>`

/** Opens the handout dialog. The print rules show an open dialog alone, without its buttons. */
export function openHandout(r:Row,image?:Blob,credit?:string){
  document.getElementById('handout')?.remove()
  const box=document.createElement('dialog'),sources=handoutSources(r)
  const url=image?URL.createObjectURL(image):undefined
  let draft={title:r.title,text:sources.filter(s=>s.chosen).map(s=>s.text).join('\n\n'),picture:false,chosen:sources.map(s=>s.chosen)}
  box.id='handout'
  box.setAttribute('aria-label','Player handout')
  const q=<T extends HTMLElement=HTMLInputElement>(s:string)=>box.querySelector<T>(s)!
  function choose(){
    box.innerHTML=chooser(r,sources,!!url)
    q('#handout-title').value=draft.title
    q('#handout-text').value=draft.text
    if(url)q('#handout-picture').checked=draft.picture
    const ticks=[...box.querySelectorAll<HTMLInputElement>('[data-source]')]
    ticks.forEach((t,i)=>{
      t.checked=draft.chosen[i]
      t.onchange=()=>{q('#handout-text').value=sources.filter((_,n)=>ticks[n].checked).map(s=>s.text).join('\n\n')}
    })
    box.querySelector('form')!.onsubmit=ev=>{
      ev.preventDefault()
      draft={title:q('#handout-title').value,text:q('#handout-text').value,picture:!!url&&q('#handout-picture').checked,
        chosen:ticks.map(t=>t.checked)}
      if(!draft.text.trim()&&!draft.picture){q('.error').textContent='Choose a text or the picture first.';return}
      box.innerHTML=paper({...draft,picture:draft.picture?url:undefined,credit})
      box.scrollTop=0
      q('[data-handout=print]').focus()
    }
  }
  box.onclick=async ev=>{
    const button=(ev.target as Element).closest<HTMLElement>('[data-handout]')
    switch(button?.dataset.handout){
      case 'close':box.close();break
      case 'change':choose();break
      case 'selection':{
        const area=q<HTMLTextAreaElement>('#handout-text'),part=area.value.slice(area.selectionStart,area.selectionEnd)
        if(part.trim())area.value=part.trim()
        else q('.error').textContent='Select the words to keep in the text first.'
        break
      }
      case 'print':
        // A picture that is still loading would leave an empty space on paper.
        await box.querySelector('img')?.decode().catch(()=>{/* Print the text anyway. */})
        window.print()
    }
  }
  box.onclose=()=>{if(url)URL.revokeObjectURL(url);box.remove()}
  document.body.append(box)
  choose()
  box.showModal()
}
