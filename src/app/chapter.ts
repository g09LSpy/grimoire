// The plain paged list shown under a chapter's own editor.
import * as tools from '../features/campaign/editor.ts'
import {add,btn,list,panel} from './markup.ts'
import {viewsMaps} from '../ui/save-file.ts'
import {state,fresh} from './state.ts'
import {tabs} from './tabs.ts'

const size=40
// Which status the list is narrowed to, for the chapter it was chosen in.
let shown={chapter:'',status:''}
export const showStatus=(status:string)=>{shown={chapter:state.current,status}}

export function chapter(){
  const {icon,kinds,workbench}=tabs[state.current]
  const all=fresh(state.vault.records.filter(r=>kinds.includes(r.kind)))
  const used=tools.statusesIn(all),status=shown.chapter===state.current&&used.includes(shown.status)?shown.status:''
  const rows=status?all.filter(r=>tools.statusOf(r.tags)===status):all
  const choice=(name:string,value:string)=>btn('status',name,value,value===status?'active':'')
  const filter=used.length?`<div class="actions" role="group" aria-label="Status">${choice('All statuses','')}`+
    `${used.map(s=>choice(s,s)).join('')}</div>`:''
  const start=state.page*size
  // Maps are made and drawn on the laptop.
  const viewer=state.current==='Maps'&&viewsMaps()
  const adds=kinds.filter(k=>!viewer||k!=='Atlas').map(k=>add(k,k==='Atlas'?'Map':k)).join('')
  const classic=workbench&&!viewer?btn('classic','Original workbench'):''
  const paging=`${state.page?btn('back','Previous'):''}${rows.length>start+size?btn('next','Next 40'):''}`
  return panel(state.current+' · '+rows.length,`<div class="actions space">${adds}${classic}</div>${filter}
    ${list(rows.slice(start,start+size),'Add the first entry or import your notes from the vault.')}
    <div class="actions">${paging}</div>`,icon)
}
