import type {VaultRecord as Row} from '../../sync/vault.ts'

// SRD 5.2.1, Gameplay Toolbox, Combat Encounter Difficulty, Step 2.
const costs=[
  [50,75,100],[100,150,200],[150,225,400],[250,375,500],[500,750,1100],
  [600,1000,1400],[750,1300,1700],[1000,1700,2100],[1300,2000,2600],[1600,2300,3100],
  [1900,2900,4100],[2200,3700,4700],[2600,4200,5400],[2900,4900,6200],[3300,5400,7800],
  [3800,6100,9800],[4500,7200,11700],[5000,8700,14200],[5500,10700,17200],[6400,13200,22000]
]
export function budget(party:string){
  return party.split(',').reduce((total,level)=>{
    if(!/^([1-9]|1\d|20)$/.test(level.trim()))throw Error('Use comma-separated character levels from 1 to 20.')
    return total.map((n,i)=>n+costs[Number(level)-1][i])
  },[0,0,0])
}

export function recap(events:string){
  return events.split('\n').map(s=>s.replace(/^\s*\[\d{1,2}:\d{2}\]/,'').trim()).filter(Boolean).map(s=>'• '+s).join('\n')
}
export type Link={role:string,id:string}
export function links(r:Row):Link[]{
  const a=r.fields.relations
  return Array.isArray(a)?a.filter(x=>typeof x?.id==='string'&&typeof x.role==='string'):[]
}
export function validateLinks(r:Row,list:Link[],rows:Row[]){
  const byID=new Map(rows.map(x=>[x.id,x]))
  if(list.filter(x=>x.role==='Parent').length>1)throw Error('Choose a single parent.')
  for(const role of ['Parent','Prerequisite']){
    const stack=list.filter(x=>x.role===role).map(x=>x.id),seen=new Set<string>()
    while(stack.length){
      const id=stack.pop()!
      if(id===r.id)throw Error('Circular '+role.toLowerCase()+' link.')
      if(seen.has(id))continue
      seen.add(id)
      const next=byID.get(id)
      if(next)stack.push(...links(next).filter(x=>x.role===role).map(x=>x.id))
    }
  }
}

export type Foe={id:string,name:string,hp:number,xp:number,count:number,actions:string}
export function foes(r:Row):Foe[]{
  const a=r.fields.foes
  return Array.isArray(a)?a.filter(x=>typeof x?.name==='string'&&Number.isSafeInteger(x.count)&&x.count>0&&x.count<=100):[]
}
export function levels(rows:Row[]){
  return rows.filter(r=>r.kind==='Characters').map(r=>{
    const v=(r.fields.hero as {levels?:string[]})?.levels
    return Array.isArray(v)&&v.length?v.length:'?'
  })
}
export const dossier=(r:Row):Record<string,string>=>r.fields.dossier&&typeof r.fields.dossier==='object'?r.fields.dossier as Record<string,string>:{}

