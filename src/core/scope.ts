import type {Vault,VaultRecord as Row,Asset} from '../sync/vault.ts'

export function project(v:Vault,selected:string){
  const campaigns=v.records.filter(r=>r.kind==='Campaign')
  const ids=new Set(campaigns.map(c=>c.id))
  const first=campaigns[0]?.id||''
  const active=ids.has(selected)?selected:first
  const records=v.records.filter(r=>r.kind==='Campaign'?r.id===active:(r.campaignId||first)===active)
  const needed=new Set<string>()
  for(const r of records)for(const version of [r,...(r.history||[]) as Row[]])
    for(const ref of [version,...version.notes])if(ref.imageId)needed.add(ref.imageId)
  return {version:v.version,records,assets:v.assets.filter(a=>needed.has(a.id))}
}

// Keep the same object when nothing changes: writeVault and buildIndex skip rows they already know.
const inCampaign=(r:Row,campaignId:string|undefined):Row=>r.campaignId===campaignId?r:{...r,campaignId}

export function merge(full:Vault,selected:string,rows:Row[],assets:Asset[]):Vault{
  const visible=new Set(project(full,selected).records.map(r=>r.id))
  const first=full.records.find(r=>r.kind==='Campaign')?.id
  const other=full.records.filter(r=>!visible.has(r.id)).map(r=>inCampaign(r,r.campaignId||first))
  const blocked=new Set(other.map(r=>r.id))
  const campaigns=new Set(rows.filter(r=>r.kind==='Campaign').map(r=>r.id))
  const active=campaigns.has(selected)?selected:rows.find(r=>r.kind==='Campaign')?.id
  if(selected&&!campaigns.has(selected))throw Error('Keep the active campaign or switch campaigns first.')
  const records=rows.map(r=>{
    if(blocked.has(r.id))throw Error('Duplicate record ID across campaigns.')
    blocked.add(r.id)
    return inCampaign(r,r.kind==='Campaign'?r.id:r.campaignId&&campaigns.has(r.campaignId)?r.campaignId:active)
  })
  const known=new Map(full.assets.map(a=>[a.id,a]))
  for(const a of assets){
    if(known.has(a.id)&&known.get(a.id)!.blob!==a.blob)throw Error('Attachment ID conflict')
    known.set(a.id,a)
  }
  return {records:[...records,...other],assets:[...known.values()],version:full.version}
}

