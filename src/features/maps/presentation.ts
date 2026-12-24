import {shoreGrounds} from './shore.ts'
import type {Chart,Shape} from './model.ts'
import {floorScene} from './floors.ts'
import {ready} from './pictures.ts'
import {tableView} from './table.ts'
import {render,publicShapes} from './render.ts'

export async function present(chart:Chart,zoom:number,token?:Shape){
  const scene=floorScene(chart,false)
  const visible=new Set(publicShapes(chart.shapes,chart.sheets).map(s=>s.id))
  const shapes=scene.shapes.filter(s=>zoom>=(s.reveal??0)&&zoom<(s.until??Infinity)&&
    (visible.has(s.id)||s.kind==='fog'||s.kind==='reveal'||s.dm||s.site))
  const safe=tableView({...scene,shapes:shapes.map(s=>!visible.has(s.id)&&s.kind!=='fog'&&s.kind!=='reveal'?{...s,dm:true}:s)},token)
  await ready(safe.shapes,shoreGrounds(safe))
  const image=document.createElement('img'),dialog=document.createElement('dialog'),close=document.createElement('button')
  dialog.className='atlas-presentation'
  image.alt='Table map'
  const url=URL.createObjectURL(new Blob([render(safe,true)],{type:'image/svg+xml'}))
  image.src=url
  close.type='button';close.textContent='Return to editor'
  close.onclick=()=>dialog.close()
  dialog.onclose=()=>{URL.revokeObjectURL(url);dialog.remove()}
  image.onerror=()=>{close.textContent='Render failed · Return to editor'}
  dialog.append(image,close);document.body.append(dialog);dialog.showModal()
  image.onclick=ev=>{
    const box=image.getBoundingClientRect()
    const pulse=document.createElement('span')
    pulse.style.left=ev.clientX-box.left+image.offsetLeft+'px'
    pulse.style.top=ev.clientY-box.top+image.offsetTop+'px'
    dialog.append(pulse);setTimeout(()=>pulse.remove(),1600)
  }
}
