// Putting a picture in its frame: drag, zoom, turn, mirror and choose a shape. The preview is what is kept.
import type {Asset} from '../../sync/vault.ts'
import {escape as e} from '../../core/journal.ts'
import {icon} from '../../ui/components.ts'
import {cut,fitted,shapes,type Look,type Shape} from './own.ts'

export type Framing={title:string,shape:Shape,/** The longest side that is kept, in pixels. */ most:number,/** The chapter shows a banner as a narrow strip on a wide screen. */ strip?:boolean,
  /** False once the window that asked is closed. */ wanted?:()=>boolean}
const largest=60*1024*1024
/** Working on more than this costs memory and shows nothing extra. */
const workSide=4000

async function decode(file:Blob){
  if(!file.size||file.size>largest)throw Error('Choose a picture of up to 60 MB.')
  try{return await createImageBitmap(file)}catch{throw Error('This picture cannot be read. A JPEG, PNG or WebP always works.')}
}
/** A window above whatever is open. Closing it by any way gives the focus back. */
export function openWindow(html:string,label:string,cls=''){
  const box=document.createElement('dialog'),from=document.activeElement as HTMLElement|null
  box.className='picture-window '+cls
  box.setAttribute('aria-labelledby',label)
  box.innerHTML=html
  // Keys and changes belong to this window, not to the chapter behind it.
  for(const type of ['keydown','change','input'])box.addEventListener(type,ev=>ev.stopPropagation())
  // A browser would open a file that is dropped here, and leave the app.
  for(const type of ['dragover','drop'])box.addEventListener(type,ev=>ev.preventDefault())
  box.addEventListener('close',()=>{box.remove();if(from?.isConnected)from.focus({preventScroll:true})})
  document.body.append(box)
  box.showModal()
  return box
}

const tool=(op:string,glyph:string,label:string)=>`<button type="button" data-frame="${op}" aria-label="${label}" title="${label}">${icon(glyph)}</button>`
/** Gives the finished picture, or nothing when the DM thinks better of it. */
export async function framePicture(file:Blob,{title,shape,most,strip,wanted}:Framing):Promise<Asset|undefined>{
  const bitmap=await decode(file)
  if(wanted&&!wanted()){bitmap.close();return}
  const box=openWindow(`<h2 id="frame-title">Frame the picture</h2><p class="muted">${e(title)}</p>
    <div class="stage" tabindex="0" role="img" aria-label="Preview. Drag to move the picture, or use the arrow keys. Plus and minus zoom."><canvas></canvas>
      <div class="seen" hidden>${strip?'<span class="strip-part"><small>On a wide screen</small></span>':'<span class="phone-part"><small>On a phone</small></span>'}</div></div>
    <div class="toolbar"><fieldset class="pills"><legend class="sr">Shape</legend>${Object.entries(shapes).map(([id,s])=>
      `<label><input type="radio" name="shape" value="${id}"${id===shape?' checked':''}><span>${s.label}</span></label>`).join('')}</fieldset></div>
    <div class="toolbar"><label class="zoom">Zoom<input type="range" name="zoom" min="1" max="5" step="0.01" value="1"></label>
      ${tool('turn','turn','Turn a quarter')}${tool('mirror','mirror','Mirror')}</div>
    <p class="error" role="alert"></p>
    <div class="actions"><button type="button" class="primary" data-frame="keep">Use this picture</button><button type="button" data-frame="cancel">Cancel</button></div>`,'frame-title','frame-window')
  const stage=box.querySelector<HTMLElement>('.stage')!,canvas=box.querySelector('canvas')!,seen=box.querySelector<HTMLElement>('.seen')!
  const zoom=box.querySelector<HTMLInputElement>('[name=zoom]')!
  const look:Look={zoom:1,x:.5,y:.5}
  let turns=0,mirrored=false,source=document.createElement('canvas')
  /** The whole picture, upright as the DM wants it. */
  function prepare(){
    const [w,h]=fitted(bitmap.width,bitmap.height,workSide),side=turns%2===1
    source=document.createElement('canvas')
    source.width=side?h:w
    source.height=side?w:h
    const c=source.getContext('2d')!
    c.translate(source.width/2,source.height/2)
    if(mirrored)c.scale(-1,1)
    c.rotate(turns*Math.PI/2)
    c.drawImage(bitmap,-w/2,-h/2,w,h)
  }
  const part=()=>cut(source.width,source.height,{...look,ratio:shapes[shape].ratio})
  function paint(to:HTMLCanvasElement,most:number){
    const {x,y,w,h}=part()
    ;[to.width,to.height]=fitted(w,h,most)
    const c=to.getContext('2d')!
    c.imageSmoothingQuality='high'
    c.drawImage(source,x,y,w,h,0,0,to.width,to.height)
  }
  let waiting=0
  function draw(){
    waiting||=requestAnimationFrame(()=>{
      waiting=0
      paint(canvas,900)
      const {w,h}=part()
      canvas.style.aspectRatio=w+'/'+h
      canvas.style.setProperty('--shape',String(w/h))
      seen.hidden=shape!=='banner'
    })
  }
  /** Moves by a part of what is seen. The middle stays where the picture still fills the frame. */
  function move(dx:number,dy:number){
    const {w,h}=part(),{width,height}=source,within=(v:number,share:number)=>Math.min(1-share/2,Math.max(share/2,v))
    look.x=within(within(look.x,w/width)+dx*w/width,w/width)
    look.y=within(within(look.y,h/height)+dy*h/height,h/height)
    draw()
  }
  function scale(to:number){
    look.zoom=Math.min(5,Math.max(1,to))
    zoom.value=String(look.zoom)
    move(0,0)
  }
  const fingers=new Map<number,{x:number,y:number}>()
  const spread=()=>{const [a,b]=[...fingers.values()];return Math.hypot(a.x-b.x,a.y-b.y)}
  stage.onpointerdown=ev=>{
    if(ev.button)return
    stage.setPointerCapture(ev.pointerId)
    fingers.set(ev.pointerId,{x:ev.clientX,y:ev.clientY})
  }
  stage.onpointermove=ev=>{
    const was=fingers.get(ev.pointerId)
    if(!was)return
    const before=fingers.size===2?spread():0,size=canvas.getBoundingClientRect()
    fingers.set(ev.pointerId,{x:ev.clientX,y:ev.clientY})
    if(before)scale(look.zoom*spread()/before)
    else move((was.x-ev.clientX)/size.width,(was.y-ev.clientY)/size.height)
  }
  stage.onpointerup=stage.onpointercancel=ev=>{fingers.delete(ev.pointerId)}
  stage.addEventListener('wheel',ev=>{ev.preventDefault();scale(look.zoom*Math.exp(-ev.deltaY/600))},{passive:false})
  stage.onkeydown=ev=>{
    const step:Record<string,[number,number]>={ArrowLeft:[-.05,0],ArrowRight:[.05,0],ArrowUp:[0,-.05],ArrowDown:[0,.05]}
    if(step[ev.key])move(...step[ev.key])
    else if(ev.key==='+'||ev.key==='=')scale(look.zoom*1.1)
    else if(ev.key==='-')scale(look.zoom/1.1)
    else return
    ev.preventDefault()
  }
  zoom.oninput=()=>scale(Number(zoom.value))
  box.addEventListener('change',ev=>{
    const el=ev.target as HTMLInputElement
    if(el.name!=='shape')return
    shape=el.value as Shape
    scale(1)
  })
  prepare()
  draw()
  return new Promise(done=>{
    let kept:Asset|undefined
    box.addEventListener('close',()=>{bitmap.close();done(kept)})
    box.onclick=async ev=>{
      const button=(ev.target as Element).closest<HTMLButtonElement>('[data-frame]')
      switch(button?.dataset.frame){
        case 'cancel':return box.close()
        case 'turn':turns=(turns+1)%4;prepare();[look.x,look.y]=[1-look.y,look.x];return move(0,0)
        case 'mirror':mirrored=!mirrored;prepare();look.x=1-look.x;return move(0,0)
        case 'keep':{
          button!.disabled=true
          const out=document.createElement('canvas')
          paint(out,most)
          // A browser that cannot write WebP hands back a PNG, which every version of the vault takes as well.
          const blob=await new Promise<Blob|null>(give=>out.toBlob(give,'image/webp',.9))
          if(!blob){button!.disabled=false;box.querySelector('.error')!.textContent='The picture could not be made ready. Try a smaller one.';return}
          kept={id:crypto.randomUUID(),blob}
          box.close()
        }
      }
    }
  })
}

/** Files that are dropped on a window or pasted into it. */
export function takePictures(box:HTMLElement,take:(file:File)=>void){
  const first=(list?:FileList|null)=>[...list??[]].find(f=>f.type.startsWith('image/'))
  box.addEventListener('dragover',ev=>{ev.preventDefault();box.toggleAttribute('data-over',true)})
  box.addEventListener('dragleave',ev=>{if(!box.contains(ev.relatedTarget as Node|null))box.removeAttribute('data-over')})
  box.addEventListener('drop',ev=>{
    ev.preventDefault()
    box.removeAttribute('data-over')
    const file=first(ev.dataTransfer?.files)
    if(file)take(file)
  })
  const paste=(ev:ClipboardEvent)=>{
    const file=first(ev.clipboardData?.files)
    // Another window may lie above this one, and gets what is pasted there.
    if(!file||[...document.querySelectorAll('dialog[open]')].at(-1)!==box)return
    ev.preventDefault()
    take(file)
  }
  document.addEventListener('paste',paste)
  box.addEventListener('close',()=>document.removeEventListener('paste',paste))
}
