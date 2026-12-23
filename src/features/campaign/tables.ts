// Drawing from a Tables record into an NPC name or a prep note.
import {escape as e} from '../../core/journal.ts'
import type {VaultRecord as Row} from '../../sync/vault.ts'
import {dossier} from './engine.ts'
import {resolve} from '../tables/roll.ts'
import {tableLibrary} from '../tables/sources.ts'
import {button,q} from './ui.ts'

const tables=(rows:Row[],purpose:string)=>rows.filter(r=>r.kind==='Tables'&&dossier(r).Purpose===purpose)

export function drawPicker(rows:Row[],purpose:string){
  const a=tables(rows,purpose)
  if(!a.length)return ''
  const choices=a.map(r=>`<option value="${e(r.id)}">${e(r.title)}</option>`).join('')
  return `<div class="actions"><select data-choice aria-label="${purpose} table" id="table-choice">${choices}</select>`+
    `${button('draw','Draw from table')}</div>`
}

// The table's seed picks the first line; later draws walk on and wrap around.
export function drawChoice(t:Row,draws:number):string|undefined{
  const choices=t.body.split('\n').map(s=>s.trim()).filter(Boolean)
  const seed=Math.abs(Math.trunc(Number(dossier(t)['Next entry'])))||1
  return choices[(seed-1+draws)%choices.length]
}

export function bindDraw(r:Row,rows:Row[],append:(line:string)=>void){
  if(!q('draw'))return
  let i=0
  q('draw').onclick=()=>{
    const line=drawChoice(rows.find(x=>x.id===q('table-choice').value)!,i)
    if(line===undefined)return
    const v=resolve(line,tableLibrary(rows).library)
    i++
    if(r.kind==='NPCs')q('title').value=v
    else append(v)
  }
}
