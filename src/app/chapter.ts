// The plain paged list shown under a chapter's own editor.
import {add,btn,list,panel} from './markup.ts'
import {state,fresh} from './state.ts'
import {tabs} from './tabs.ts'

const size=40

export function chapter(){
  const {icon,kinds,workbench}=tabs[state.current]
  const rows=fresh(state.vault.records.filter(r=>kinds.includes(r.kind)))
  const start=state.page*size
  const adds=kinds.map(k=>add(k,k==='Atlas'?'Map':k)).join('')
  const classic=workbench?btn('classic','Original workbench'):''
  const paging=`${state.page?btn('back','Previous'):''}${rows.length>start+size?btn('next','Next 40'):''}`
  return panel(state.current+' · '+rows.length,`<div class="actions space">${adds}${classic}</div>
    ${list(rows.slice(start,start+size),'Add the first entry or import your notes from the vault.')}
    <div class="actions">${paging}</div>`,icon)
}
