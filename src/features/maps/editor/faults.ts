// The list of broken links and missing stamps, with a way to each place.
import {escape as e} from '../../../core/journal.ts'
import {dialogStyle} from '../commands.ts'
import {faultsOf,headFor} from './places.ts'
import {navigate} from './save.ts'
import type {Session} from './session.ts'

/** Show a place, on this map or on another. */
export function goTo(ed:Session,map:string,id:string){
  if(map===ed.atlas.row.id)return ed.visit?.(id)
  if(!ed.dirty)headFor(map,id)
  navigate(ed,map)
}
export function showFaults(ed:Session){
  const {row,charts}=ed.atlas,faults=faultsOf({...ed.atlas,charts:new Map([...charts,[row.id,ed.chart]])}),dialog=document.createElement('dialog')
  dialog.setAttribute('aria-label','Links and stamps');dialog.style.cssText=dialogStyle
  dialog.innerHTML=`<h2>Links and stamps</h2><p>${faults.length?faults.length+' to look at in '+new Set(faults.map(f=>f.map)).size+' maps.':'All links lead somewhere, and every stamp has its picture.'}</p>
    <div role="group" aria-label="Results" style="display:grid;gap:.25rem">${faults.slice(0,200).map((f,i)=>`<button type="button" data-fault="${i}">${e(f.map.title)} · ${e(f.text)}</button>`).join('')}</div>
    ${faults.length>200?'<p>The first 200 are shown.</p>':''}<button type="button" autofocus>Close</button>`
  dialog.onclick=ev=>{
    const b=(ev.target as Element).closest('button')
    if(!b)return
    ev.stopPropagation();dialog.close()
    const fault=faults[Number(b.dataset.fault)]
    if(fault)fault.id?goTo(ed,fault.map.id,fault.id):navigate(ed,fault.map.id)
  }
  // The keys of the editor stay out of it.
  dialog.onkeydown=ev=>ev.stopPropagation()
  dialog.onclose=()=>dialog.remove()
  ed.root.append(dialog);dialog.showModal()
}
