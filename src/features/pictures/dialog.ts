// The window that changes one picture: the DM's own file, one that is in the vault already, or a painting of the app.
import {escape as e} from '../../core/journal.ts'
import type {Asset} from '../../sync/vault.ts'
import type {Plate} from '../../ui/art.ts'
import {credit,icon} from '../../ui/components.ts'
import {framePicture,openWindow,takePictures} from './frame.ts'
import {findPlates,groups,ownFace,plateName,type Group,type Shape} from './own.ts'

export type Target={
  title:string,/** Where it will be seen. */ note:string,shape:Shape,most:number,strip?:boolean,
  now?:{src:string,plate?:Plate},/** The DM's own picture that is there now, to frame it again. */ own?:Blob,
  /** The word on the button that takes the choice back. Left out when nothing was chosen. */ undo?:string,
  /** The group of paintings to begin with. */ group:Group|'',
  yours:{id:string,src:string,title:string}[]
}
export type Picked={face:string,asset?:Asset}
const step=48

/** Closes when `save` is done. A picture that could not be saved stays here, to be tried again. */
export function choosePicture(t:Target,save:(p:Picked)=>Promise<void>):Promise<Picked|undefined>{
  const box=openWindow(`<div class="split"><h2 id="picture-title">${e(t.title)}</h2><button type="button" data-pic="close">Close</button></div>
    <p class="muted">${e(t.note)}</p>
    <div class="picture-now" data-shape="${t.shape}"><figure>${t.now?`<img src="${e(t.now.src)}" alt="The picture that is there now">`:`<span class="none">${icon('picture')}No picture yet</span>`}
      ${t.now?.plate&&!t.now.plate.own?`<figcaption class="credit">${credit(t.now.plate)}</figcaption>`:''}</figure>
      <div class="stack"><label class="file-button primary"><span>${icon('picture')}Choose a picture</span><input type="file" name="own" accept="image/*"></label>
        <p class="muted">Or drop a file here, or paste one that you copied.</p>
        ${t.own?'<button type="button" data-pic="again">Frame it again</button>':''}
        ${t.undo?`<button type="button" data-pic="undo">${e(t.undo)}</button>`:''}
        <p class="error" role="alert"></p><button type="button" data-pic="retry" hidden>Save again</button></div></div>
    <section class="picture-shelf"><h3>Or take one that is here already</h3>
      <div class="toolbar"><label>Show<select name="group">${t.yours.length?'<option value="yours">Your own pictures</option>':''}<option value="">All paintings of the app</option>${groups.filter(([id])=>id!=='ornament').map(([id,name])=>`<option value="${id}">${name}</option>`).join('')}</select></label>
      <label class="grow">Search<input type="search" name="q" autocomplete="off" placeholder="dragon, forest, wizard"></label></div>
      <div class="picture-found"></div></section>`,'picture-title')
  const error=box.querySelector('.error')!,found=box.querySelector('.picture-found')!
  const group=box.querySelector<HTMLSelectElement>('[name=group]')!,query=box.querySelector<HTMLInputElement>('[name=q]')!
  let shown=step,busy=false
  group.value=t.group
  const tile=(face:string,src:string,name:string)=>`<li><button type="button" data-pic="take" data-face="${e(face)}" aria-label="${e(name)}" title="${e(name)}"><img src="${e(src)}" alt="" loading="lazy" decoding="async"></button></li>`
  function draw(){
    const words=query.value.trim().toLowerCase()
    const all=group.value==='yours'?t.yours.filter(y=>y.title.toLowerCase().includes(words)).map(y=>tile(ownFace(y.id),y.src,y.title)):
      findPlates(group.value as Group|'',words).filter(p=>!p.roles.includes('ornament')).map(p=>tile(p.id,p.file,plateName(p)))
    found.innerHTML=all.length?`<ul class="faces">${all.slice(0,shown).join('')}</ul>${all.length>shown?`<div class="actions"><button type="button" data-pic="more">Show more (${all.length-shown} left)</button></div>`:''}`:'<p class="empty">Nothing by that name.</p>'
  }
  draw()
  const again=()=>{shown=step;draw()}
  group.onchange=again
  query.oninput=again
  return new Promise(done=>{
    let picked:Picked|undefined,unsaved:Picked|undefined,saving=false
    const retry=box.querySelector<HTMLElement>('[data-pic=retry]')!
    async function finish(p:Picked){
      if(saving)return
      saving=box.inert=true
      try{
        await save(p)
        picked=p
        box.close()
      }catch(err){
        unsaved=p
        retry.hidden=false
        box.inert=false
        error.textContent=(err instanceof Error?err.message:String(err))+' The picture is not saved yet.'
      }finally{saving=false}
    }
    box.addEventListener('cancel',ev=>{if(saving)ev.preventDefault()})
    async function take(file:Blob){
      if(busy)return
      busy=true
      error.textContent='Reading the picture…'
      try{
        const asset=await framePicture(file,{title:t.title,shape:t.shape,most:t.most,strip:t.strip,wanted:()=>box.open})
        error.textContent=''
        if(asset)await finish({face:ownFace(asset.id),asset})
      }catch(err){error.textContent=err instanceof Error?err.message:String(err)}
      finally{busy=false}
    }
    takePictures(box,file=>void take(file))
    box.querySelector<HTMLInputElement>('[name=own]')!.onchange=ev=>{
      const input=ev.target as HTMLInputElement,file=input.files?.[0]
      input.value=''
      if(file)void take(file)
    }
    box.onclick=ev=>{
      const button=(ev.target as Element).closest<HTMLElement>('[data-pic]')
      if(busy&&button?.dataset.pic!=='close')return
      switch(button?.dataset.pic){
        case 'close':return box.close()
        case 'again':return void take(t.own!)
        case 'undo':return void finish({face:''})
        case 'retry':return void finish(unsaved!)
        case 'take':return void finish({face:button!.dataset.face!})
        case 'more':{
          const from=shown
          shown+=step
          draw()
          found.querySelectorAll<HTMLElement>('[data-pic=take]')[from]?.focus()
        }
      }
    }
    box.addEventListener('close',()=>done(picked))
  })
}
