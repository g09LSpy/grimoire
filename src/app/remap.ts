// Turning reviewed import drafts into vault records: new IDs, rewritten links, campaign ownership.
import type {VaultRecord as Row,Asset} from '../sync/vault.ts'

export type Choice={include:boolean, title:string, kind:string}
export type ImportPlan={
  draft:Row[]
  choices:Choice[]
  existing:Set<string>
  // What to do with drafts whose ID is already in the vault.
  conflicts:string
}
type Copies=Map<string,string>

const linkLists=['relations','foes','references','pack']
const linkFields=['item','finished','derivedFrom']

function relinkFields(r:Row,copies:Copies){
  const fields=structuredClone(r.fields)
  if(r.kind==='Campaign'&&typeof fields.partyMap==='string')fields.partyMap=copies.get(fields.partyMap)??fields.partyMap
  const target=(id:unknown)=>typeof id==='string'?copies.get(id)??id:id
  for(const key of linkLists){
    const refs=fields[key]
    if(Array.isArray(refs))for(const ref of refs)if(ref&&typeof ref==='object'&&'id' in ref)ref.id=target(ref.id)
  }
  for(const key of linkFields)if(key in fields)fields[key]=target(fields[key])
  if(Array.isArray(fields.favourites))fields.favourites=fields.favourites.map(target)
  if(r.kind==='Atlas')relinkChart(fields.chart,copies)
  return fields
}

function relinkChart(chart:unknown,copies:Copies){
  if(!chart||typeof chart!=='object'||!('shapes' in chart)||!Array.isArray(chart.shapes))return
  if('parent' in chart&&typeof chart.parent==='string')chart.parent=copies.get(chart.parent)??chart.parent
  for(const s of chart.shapes)if(s&&typeof s==='object'){
    for(const k of ['link','pinId'])if(copies.has(s[k]))s[k]=copies.get(s[k])
  }
}

// `image` maps an attachment ID and records that the attachment is wanted.
export function remapRecord(r:Row,id:string,copies:Copies,image:(key?:string)=>string|undefined):Row{
  return {
    ...r,
    campaignId:r.campaignId?copies.get(r.campaignId)||r.campaignId:undefined,
    fields:relinkFields(r,copies),
    id,
    imageId:image(r.imageId),
    notes:r.notes.map(n=>({...n,imageId:image(n.imageId)})),
    history:(r.history as Row[]|undefined)?.map(h=>remapRecord(h,id,copies,image))
  }
}

export function importRows({draft,choices,existing,conflicts}:ImportPlan,pending:Asset[],newId=()=>crypto.randomUUID() as string){
  const assetIds=new Map(pending.map(a=>[a.id,newId()]))
  const used=new Set<string>()
  const image=(key?:string)=>{
    if(!key)return
    used.add(key)
    return assetIds.get(key)
  }
  const copies:Copies=new Map(draft.map((r,i)=>[r.id,choices[i].include&&existing.has(r.id)&&conflicts!=='skip'?newId():r.id]))
  const rows:Row[]=[]
  draft.forEach((r,i)=>{
    const {include,title,kind}=choices[i]
    if(!include||(existing.has(r.id)&&conflicts==='skip'))return
    const copy=remapRecord(r,copies.get(r.id)!,copies,image)
    // A single-line input cannot hold line breaks, so an untouched title keeps its stored form.
    rows.push({...copy,kind,title:title===r.title.replace(/[\r\n]/g,'')?r.title:title})
  })
  const assets=pending.filter(a=>used.has(a.id)).map(a=>({...a,id:assetIds.get(a.id)!}))
  return {rows,assets}
}

// Rows whose campaign is not among the imported ones join the first imported campaign, else the active one.
// Known bug D2 (postponed): this also moves rows that belong to another campaign already in the vault.
export function assignCampaigns(rows:Row[],active:string){
  const imported=rows.filter(r=>r.kind==='Campaign')
  for(const row of rows)if(!imported.some(c=>c.id===row.campaignId))row.campaignId=imported[0]?.id||active
  return imported
}
