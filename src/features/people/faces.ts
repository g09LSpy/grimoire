// Choosing a portrait: those that suit first, then everybody, or a picture of the DM's own.
import {escape as e} from '../../core/journal.ts'
import {shown,type Plate} from '../../ui/art.ts'
import {framePicture,takePictures} from '../pictures/frame.ts'
import {ownFace} from '../pictures/own.ts'
import type {Asset} from '../../sync/vault.ts'
import {faces,suits,type Draft} from './generate.ts'

const face=(p:Plate,now:string)=>`<li><button type="button" data-face="${e(p.id)}" aria-pressed="${p.id===now}" aria-label="${e(p.alt)}" title="${e(p.alt)}"><img src="${e(shown(p).file)}" alt="" loading="lazy" decoding="async"></button></li>`
const word=(s:string)=>s[0].toUpperCase()+s.slice(1)

export function chooseFace(d:Draft,name:string,chosen:(face:string,own?:Asset)=>void){
  document.getElementById('faces')?.remove()
  const box=document.createElement('dialog'),from=document.activeElement as HTMLElement|null,now=d.values.face
  const fit=[...faces].map(p=>({p,n:suits(p,d)})).filter(x=>x.n).sort((a,b)=>b.n-a.n).map(x=>x.p),rest=faces.filter(p=>!fit.includes(p))
  const kinds=[...new Set(faces.flatMap(p=>p.sitter!.species))].sort()
  box.id='faces'
  box.setAttribute('aria-labelledby','faces-title')
  box.innerHTML=`<div class="split"><h2 id="faces-title">A portrait for ${e(name||'somebody')}</h2><button type="button" value="close">Close</button></div>
    <div class="toolbar"><label>Show<select name="kind"><option value="">Everybody</option>${kinds.map(k=>`<option value="${e(k)}">${e(word(k))}</option>`).join('')}</select></label>
    <span class="file-button"><input type="file" name="own" accept="image/*" aria-label="Add your own picture"><span>Your own picture</span></span>${now?'<button type="button" class="quiet" value="none">No portrait</button>':''}</div>
    <p class="error" role="alert"></p><div class="face-lists"></div>`
  const lists=box.querySelector<HTMLElement>('.face-lists')!
  const group=(title:string,list:Plate[])=>list.length?`<h3>${title}</h3><ul class="faces">${list.map(p=>face(p,now)).join('')}</ul>`:''
  const draw=(kind='')=>{
    lists.innerHTML=kind?group(word(kind),faces.filter(p=>p.sitter!.species.includes(kind))):group('These suit',fit)+group(fit.length?'Everybody else':'Everybody',rest)
  }
  draw()
  const done=(id:string,own?:Asset)=>{box.close();chosen(id,own)}
  box.querySelector('select')!.onchange=ev=>draw((ev.target as HTMLSelectElement).value)
  let busy=false
  async function take(file:File){
    if(busy)return
    busy=true
    try{
      const asset=await framePicture(file,{title:'A portrait for '+(name||'somebody'),shape:'tall',most:1400,wanted:()=>box.open})
      if(asset)done(ownFace(asset.id),asset)
    }catch(err){box.querySelector('.error')!.textContent=err instanceof Error?err.message:String(err)}
    finally{busy=false}
  }
  takePictures(box,file=>void take(file))
  box.querySelector<HTMLInputElement>('[name=own]')!.onchange=ev=>{
    const input=ev.target as HTMLInputElement,file=input.files?.[0]
    input.value=''
    if(file)void take(file)
  }
  box.onclick=ev=>{
    const b=(ev.target as Element).closest('button')
    if(b?.dataset.face)done(b.dataset.face)
    else if(b?.value==='none')done('')
    else if(b?.value==='close')box.close()
  }
  box.onclose=()=>{box.remove();if(from?.isConnected)from.focus({preventScroll:true})}
  document.body.append(box)
  box.showModal()
}
