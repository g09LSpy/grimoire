// The workbench's status is an ordinary tag. Everything that reads or sets it goes through here.
import {escape as e} from '../../core/journal.ts'
import type {VaultRecord as Row} from '../../sync/vault.ts'

export const statuses=['Proposal','Preference','Canon','DM secret','Player knowledge','Mystery','Future','Discarded']
const named=(tag:string)=>statuses.find(s=>s.toLowerCase()===tag.trim().toLowerCase())

export const statusOf=(tags:string[])=>tags.map(named).find(Boolean)??''

/** The tags with this status in place of the old one. An empty status removes it. */
export function withStatus(tags:string[],status:string){
  if(status===statusOf(tags))return tags
  const at=tags.findIndex(named),rest=tags.filter(t=>!named(t))
  if(!status)return rest
  const place=at<0?0:at
  return [...rest.slice(0,place),status,...rest.slice(place)]
}

export const statusesIn=(rows:Pick<Row,'tags'>[])=>statuses.filter(s=>rows.some(r=>statusOf(r.tags)===s))
export const statusBadge=(tags:string[])=>statusOf(tags)?`<span class="badge" data-status>${e(statusOf(tags))}</span>`:''
export const statusOptions=(list:string[],empty:string,chosen='')=>`<option value="">${e(empty)}</option>`+
  list.map(s=>`<option ${s===chosen?'selected':''}>${e(s)}</option>`).join('')
export const statusSelect=(id:string,tags:string[])=>
  `<label class="no-print">Status<select id="${id}">${statusOptions(statuses,'No status',statusOf(tags))}</select></label>`

// What the workbench let you filter each chapter by.
const facetKeys=['Faction','Owner','Priority','Progress','Location','Topic']
export const facetValue=(r:Row,key:string)=>{
  const v=r.fields[key]
  return typeof v==='string'||typeof v==='number'?plainName(String(v)):''
}
/** "[[Captain Reed]]" and "Captain Reed" name the same person. */
export const plainName=(s:string)=>s.replace(/\[\[([^\[\]]+)\]\]/g,'$1').trim()

export type Facet={key:string,values:string[]}
/** Only fields that these entries really use. */
export const facetsOf=(rows:Row[]):Facet[]=>facetKeys.map(key=>
  ({key,values:[...new Set(rows.map(r=>facetValue(r,key)).filter(Boolean))].sort((a,b)=>a.localeCompare(b))}))
  .filter(f=>f.values.length)
