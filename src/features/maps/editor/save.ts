import {entry,revise} from '../../../core/journal.ts'
import type {VaultRecord as Row} from '../../../sync/vault.ts'
import {childFromSelection} from '../detail.ts'
import {reparent} from '../hierarchy.ts'
import {blank,chartOf,levels,type Chart,type Point,type Shape} from '../model.ts'
import {interior} from '../../../data/settlement.ts'
import {withPlace} from '../city/card.ts'
import {cameras} from './camera.ts'
import {chosen,uuid,type Session} from './session.ts'

// The records and chart about to be saved. Steps below add to it in turn.
type Batch={rows:Row[],chart:Chart,title:string,destination:string,mark?:Shape}

function insert({rows}:Batch,r:Row){
  const i=rows.findIndex(x=>x.id===r.id)
  if(i<0)rows.push(r);else rows[i]=r
}
function attach(batch:Batch,patch:Partial<Shape>){
  const {chart,mark}=batch
  if(mark)batch.chart={...chart,shapes:chart.shapes.map(s=>s===mark?{...s,...patch}:s)}
}

// Start a linked child or an unrelated map, and open it after saving.
function addMap(ed:Session,batch:Batch,action:string){
  const {chart,el}=ed,{row}=ed.atlas,{mark}=batch,child=action!=='new'
  const level=child?el('childLevel').value:levels[0]
  if(action==='cropChild'&&!ed.selected.size)throw Error('Select a location or area to crop first.')
  const source=action==='cropChild'?childFromSelection(chart,chosen(ed),level,row.id):blank(level,child?row.id:undefined)
  source.campaignId=chart.campaignId??ed.campaignId
  if(child&&chart.styleId)source.styleId=chart.styleId
  const next=entry('Atlas',child&&mark?.label||'New '+level,'',{chart:source})
  insert(batch,next);batch.destination=next.id
  if(child&&mark)attach(batch,{link:next.id})
  else if(action==='cropChild'){
    const points=chosen(ed).map(s=>s.points[0]),center:Point=[0,0]
    for(const [x,y] of points){center[0]+=x/points.length;center[1]+=y/points.length}
    const pin:Shape={id:uuid(),kind:'pin',dm:true,floor:chart.floor,points:[center],link:next.id,label:next.title}
    batch.chart={...chart,shapes:chart.shapes.concat(pin)}
  }
}

// The journal entry of the selected mark, created on first use.
function pinJournal(batch:Batch,mark:Shape){
  const found=batch.rows.find(r=>r.kind==='Pins'&&r.id===mark.pinId)
  if(found)return found
  const journal=entry('Pins',mark.label||batch.title+' · '+mark.kind,mark.note||'')
  insert(batch,journal);attach(batch,{pinId:journal.id})
  return journal
}

// Keep the campaign's location in step with the party marker, and leave only
// one party marker in the campaign.
function followParty(ed:Session,batch:Batch,campaignId?:string){
  const {maps,charts,row}=ed.atlas,{title}=batch
  const party=(c?:Chart)=>c?.shapes.find(s=>s.kind==='party')
  const marker=party(batch.chart),prior=party(charts.get(row.id))
  const campaign=batch.rows.find(r=>r.kind==='Campaign'&&(!campaignId||r.id===campaignId))
  const moved=prior?.label!==marker?.label||JSON.stringify(prior?.points)!==JSON.stringify(marker?.points)
  if(marker&&(moved||title!==row.title&&campaign?.fields.partyMap===row.id)){
    const location=title+(marker.label?' · '+marker.label:'')
    const patch={...campaign?.fields,Location:location,partyMap:row.id}
    insert(batch,campaign?revise(campaign,{fields:patch}):entry('Campaign','Campaign','',patch))
    for(const m of maps){
      const c=charts.get(m.id)
      if(!c||m===row||(c.campaignId??ed.campaignId)!==campaignId||!party(c))continue
      insert(batch,revise(m,{fields:{...m.fields,chart:{...c,shapes:c.shapes.filter(s=>s.kind!=='party')}}}))
    }
  }else if(prior&&!marker&&campaign?.fields.partyMap===row.id){
    insert(batch,revise(campaign,{fields:{...campaign.fields,Location:'',partyMap:''}}))
  }
}

// A plan to start from for the inside of one house, linked to it.
function insideHouse(ed:Session,batch:Batch,house:string){
  const {row}=ed.atlas,{chart}=batch,item=[...chart.city?.houses??[],...chart.city?.stamps??[]].find(o=>o.id===house)
  if(!chart.city||!item)throw Error('That house is gone.')
  const source:Chart={...blank('Building interior',row.id),cols:28,rows:20,unit:'ft',scale:3,campaignId:chart.campaignId??ed.campaignId,
    shapes:interior(row.id+house).map(s=>({...s,points:s.points.map(([x,y])=>[x+14,y+10] as Point)}))}
  const next=entry('Atlas',item.name||'House in '+batch.title,'',{chart:source})
  insert(batch,next);batch.destination=next.id
  batch.chart={...chart,city:withPlace(chart.city,house,{link:next.id,...'b' in item?{keep:true}:{}})}
}

export async function save(ed:Session,action:string,house=''){
  const {chart,host,root}=ed,{records,row,index,charts,maps}=ed.atlas
  const title=ed.el('mapTitle').value.trim()
  if(!title)throw Error('Name this map first.')
  const known=index.has(row.id),marks=chosen(ed)
  const batch:Batch={
    rows:known&&chart.parent!==charts.get(row.id)?.parent?reparent(records,row.id,chart.parent??''):records.slice(),
    chart,title,destination:row.id,mark:marks.length===1?marks[0]:undefined
  }
  if(action==='new'&&!maps.length)action='save'
  if(action==='child'||action==='new'||action==='cropChild')addMap(ed,batch,action)
  if(action==='inside')insideHouse(ed,batch,house)
  const journal=action==='journal'&&batch.mark?pinJournal(batch,batch.mark):undefined
  const fields={...row.fields,chart:{...batch.chart,campaignId:batch.chart.campaignId??ed.campaignId},checkpoints:ed.checkpoints}
  const result=known?revise(row,{title,fields}):{...row,title,fields}
  chartOf(result,maps)
  if(ed.dirty||batch.chart!==chart||!known)insert(batch,result)
  else if(batch.rows.length===records.length){
    if(action==='notes')host.show(row)
    else if(journal)host.show(journal)
    else host.notify('Atlas saved')
    return
  }
  followParty(ed,batch,fields.chart.campaignId)
  ed.saving=true;root.inert=true
  try{
    cameras.set(row.id,[ed.cx,ed.cy,ed.zoom]);await host.save(batch.rows,batch.destination)
    await ed.recovery.clear()
    if(action==='notes')host.show(result)
    if(journal)host.show(journal)
  }finally{root.inert=false;ed.saving=false}
}

export function navigate(ed:Session,id:string){
  if(ed.dirty)return ed.host.notify('Save or discard map edits first.')
  ed.host.navigate(id)
}
