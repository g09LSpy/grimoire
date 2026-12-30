// Turning reviewed import drafts into vault records: new IDs, rewritten links, campaign ownership.
import type {VaultRecord as Row,Asset} from '../sync/vault.ts'
import {lift,relink,store} from '../homebrew/convert.ts'
import {usable} from '../homebrew/validate.ts'
import type {Brew} from '../homebrew/schema.ts'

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
  if(['Recipes','Homebrew'].includes(r.kind)&&usable(fields.brew))fields.brew=relink(fields.brew as Brew,id=>copies.get(id)??id)
  relinkFight(fields.fight,copies)
  // The stash of the party, what a shop sells and what a treasure holds. Loot without an entry keeps its id.
  relinkGoods(fields.stash,'pack',copies,'id')
  relinkGoods(fields.stash,'gifts',copies,'to')
  relinkGoods(fields.shop,'stock',copies,'id')
  relinkGoods(fields.hoard,'lines',copies,'id')
  // Who is not at the table tonight.
  const table=fields.table as {absent?:unknown}|undefined
  if(r.kind==='Sessions'&&Array.isArray(table?.absent))table.absent=table.absent.map(target)
  return fields
}

function relinkGoods(holder:unknown,list:string,copies:Copies,key:string){
  const all=holder&&typeof holder==='object'?(holder as Record<string,unknown>)[list]:undefined
  if(Array.isArray(all))for(const x of all)if(x&&typeof x==='object'&&typeof x[key]==='string')x[key]=copies.get(x[key])??x[key]
}

// Each fighter is known by the id of its creature or character and a number, so a copied encounter keeps its running fight.
// Guests and the lair belong to no record, and their keys stay.
function relinkFight(fight:unknown,copies:Copies){
  if(!fight||typeof fight!=='object')return
  const f=fight as Record<string,unknown>
  const target=(key:unknown)=>{
    const cut=typeof key==='string'?key.lastIndexOf('#'):-1,id=cut>0?copies.get((key as string).slice(0,cut)):undefined
    return id?id+(key as string).slice(cut):key
  }
  if('turn' in f)f.turn=target(f.turn)
  if(Array.isArray(f.absent))f.absent=f.absent.map(id=>copies.get(id)??id)
  if(Array.isArray(f.units))for(const u of f.units)if(u&&typeof u==='object'){
    if('key' in u)u.key=target(u.key)
    if(Array.isArray(u.timers))for(const t of u.timers)if(t&&typeof t==='object'&&'who' in t)t.who=target(t.who)
  }
}

function relinkChart(chart:unknown,copies:Copies){
  if(!chart||typeof chart!=='object'||!('shapes' in chart)||!Array.isArray(chart.shapes))return
  if('parent' in chart&&typeof chart.parent==='string')chart.parent=copies.get(chart.parent)??chart.parent
  const town=(chart as {city?:{houses?:unknown,stamps?:unknown}}).city,places=[town?.houses,town?.stamps].flatMap(l=>Array.isArray(l)?l:[])
  for(const s of [...chart.shapes,...places])if(s&&typeof s==='object'){
    for(const k of ['link','pinId','entityId'])if(copies.has(s[k]))s[k]=copies.get(s[k])
  }
}

// `image` maps an attachment ID and records that the attachment is wanted.
export function remapRecord(r:Row,id:string,copies:Copies,image:(key?:string)=>string|undefined):Row{
  const {history,...rest}=r
  return {
    ...rest,
    campaignId:r.campaignId?copies.get(r.campaignId)||r.campaignId:undefined,
    fields:relinkFields(r,copies),
    id,
    imageId:image(r.imageId),
    notes:r.notes.map(n=>({...n,imageId:image(n.imageId)})),
    // No empty key: a version that seems to have versions of its own cannot be exported.
    ...(history?{history:(history as Row[]).map(h=>remapRecord(h,id,copies,image))}:{})
  }
}

// Some homebrew prints its own name in its text, so both are written again together.
function renamed(row:Row,title:string):Row{
  const found=row.fields.brew===undefined?undefined:lift(row)
  if(found?.status!=='stored'||found.drift.length)return row
  const {fields,body}=store(row,title,found.brew)
  return {...row,fields,body}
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
    const kept=title===r.title.replace(/[\r\n]/g,'')
    rows.push({...(kept?copy:renamed(copy,title)),kind,title:kept?r.title:title})
  })
  const assets=pending.filter(a=>used.has(a.id)).map(a=>({...a,id:assetIds.get(a.id)!}))
  return {rows,assets}
}

/** What came from a linked folder has one entry. A second one stands on its own. */
export function releaseMaps(rows:Row[],vault:Row[]){
  const key=(r:Row)=>r.mapSource&&JSON.stringify([r.mapSource.file,r.mapSource.id]),linked=new Set(vault.map(key))
  const lore=new Set(vault.map(r=>r.loreSource?.key))
  for(const r of rows){
    if(linked.has(key(r)))delete r.mapSource
    if(lore.has(r.loreSource?.key))delete r.loreSource
  }
}

// Rows whose campaign is not among the imported ones join the first imported campaign, else the active one.
// Known bug D2 (postponed): this also moves rows that belong to another campaign already in the vault.
export function assignCampaigns(rows:Row[],active:string){
  const imported=rows.filter(r=>r.kind==='Campaign')
  for(const row of rows)if(!imported.some(c=>c.id===row.campaignId))row.campaignId=imported[0]?.id||active
  return imported
}
