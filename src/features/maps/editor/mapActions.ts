import {openTable} from '../viewer.ts'
import {keyOf} from '../table.ts'
import {entry,revise} from '../../../core/journal.ts'
import type {VaultRecord as Row} from '../../../sync/vault.ts'
import {below,duplicateTree,unlinked} from '../hierarchy.ts'
import {recordLeg} from '../journey.ts'
import {blank,migrateChart} from '../model.ts'
import {present} from '../presentation.ts'
import {wizard} from '../wizard.ts'
import {fantasyName} from '../workshop.ts'
import {moveCamera} from './camera.ts'
import {build,change,edit,mark,seek} from './edits.ts'
import {paint} from './inspector.ts'
import {layerActions,type Actions} from './layerActions.ts'
import {markActions} from './markActions.ts'
import {changedAt} from './mapPanels.ts'
import {save} from './save.ts'
import {showFaults} from './faults.ts'
import {travel} from './selecting.ts'
import {chosen,unavailable,type Session} from './session.ts'
import {exportBundle,exportImage,exportSet} from './transfer.ts'

function newMap(ed:Session){
  if(ed.dirty)return ed.message('Save or discard this map before creating another.')
  return wizard(ed.root,async (title,source)=>{
    const next=entry('Atlas',title,'',{chart:{...source,campaignId:ed.campaignId}})
    ed.saving=true
    try{await ed.host.save([...ed.atlas.records,next],next.id)}finally{ed.saving=false}
  })
}
async function duplicateBranch(ed:Session){
  const {records,row,index}=ed.atlas
  if(ed.dirty||!index.has(row.id))return ed.message('Save the current map before duplicating.')
  const copies=duplicateTree(records,row.id,ed.el('copyTo').value||ed.chart.campaignId)
  if(copies.length)await ed.host.save(records.concat(copies),copies[0].id)
}
/** Delete a map with everything below it, after asking. */
export async function removeMap(ed:Session,id:string){
  const {records,row,index,charts,maps}=ed.atlas,map=index.get(id)
  if(!map||ed.saving)return
  const gone=below(records,id),here=gone.has(row.id),others=gone.size-1
  if(ed.dirty&&!here)return ed.message('Save or discard the open map before you delete another.')
  const doomed=maps.filter(m=>gone.has(m.id)),names=doomed.filter(m=>m!==map).map(m=>m.title)
  const what=others?` and the ${others===1?'map':others+' maps'} below it (${names.slice(0,6).join(', ')}${others>6?', …':''})`:''
  const newest=doomed.reduce((last,m)=>m.updatedAt>last?m.updatedAt:last,'')
  const unsaved=here&&(ed.dirty||ed.pending)?'\n\nThe open map has changes that were never saved. Those are lost for good.':''
  if(!confirm(`Delete “${map.title}”${what}?\n\nLast changed ${changedAt(newest)}. To undo it, put the whole vault back to this moment under Recovery, which keeps the last 20 changes.${unsaved}`))return
  const parent=charts.get(id)?.parent??'',next=here?(charts.has(parent)?parent:maps.find(m=>!gone.has(m.id)&&charts.has(m.id))?.id??''):row.id
  ed.saving=true;ed.root.inert=true
  try{
    await ed.host.remove(gone,unlinked(records,gone),next)
    if(here)await ed.recovery.clear()
  }finally{ed.saving=false;ed.root.inert=false}
}
// Give every unlinked city its own empty map.
function realmChildren(ed:Session){
  const {chart,campaignId}=ed,{records,row,index}=ed.atlas
  if(ed.dirty||!index.has(row.id))return ed.message('Save this realm before creating linked maps.')
  const children:Row[]=[]
  const shapes=chart.shapes.map(s=>{
    if(s.kind!=='city'||s.link||unavailable(ed,s))return s
    const next=entry('Atlas',s.label||'New city','',{chart:{...blank('City',row.id),campaignId,styleId:chart.styleId}})
    children.push(next)
    return {...s,link:next.id}
  })
  if(!children.length)return ed.message('All city marks are linked, or no cities are present.')
  const parent=revise(row,{fields:{...row.fields,chart:{...chart,shapes}}})
  return ed.host.save(records.map(r=>r.id===row.id?parent:r).concat(children),row.id)
}

function checkpoint(ed:Session){
  const field=ed.el('checkpointName'),name=field.value.trim()
  if(!name)return ed.message('Name the scene first.')
  ed.checkpoints.push({name,chart:ed.chart,at:Date.now()});field.value=''
  mark(ed);paint(ed);ed.message('Checkpoint recorded. Save map to keep it.')
}
function restore(ed:Session,key:string){
  const {el,pending}=ed,source=key==='resume'?pending:ed.checkpoints[+el('versions').value]
  if(!source)return ed.message('No scene available.')
  const next=migrateChart(source.chart)
  if(key==='resume'&&pending){
    el('mapTitle').value=pending.title;ed.pending=undefined;el('recovery').hidden=true
  }
  ed.selected.clear()
  // Clear the fields that the restored chart does not have.
  const reset=Object.fromEntries(Object.keys(ed.chart).map(k=>[k,undefined]))
  change(ed,{...reset,...next},'Restore scene')
}
async function forget(ed:Session){
  ed.pending=undefined;ed.el('recovery').hidden=true
  await ed.recovery.clear()
  if(ed.dirty)mark(ed)
}
async function discard(ed:Session){
  await ed.recovery.clear();ed.host.dirty(false);ed.host.navigate(ed.atlas.row.id)
}

function generate(ed:Session,key:string){
  const {chart,el}=ed,seed=el('seed')
  if(key==='reroll'){
    const roll=/ · (\d+)$/
    seed.value=seed.value.replace(roll,'')+' · '+(Number(seed.value.match(roll)?.[1]??0)+1)
  }
  if(key==='rebuild'&&!chart.elevation)return ed.message('Generate a world first.')
  build(ed,el('generator').value,seed.value,key!=='generate',key==='rebuild'?chart.elevation:undefined)
}
const inventName=({el}:Session,salt:string|number,kind:string)=>fantasyName(el('seed').value+salt,el('culture').value,kind)
function nameCities(ed:Session){
  change(ed,{shapes:ed.chart.shapes.map(s=>s.kind==='city'&&!s.label&&!unavailable(ed,s)?
    {...s,label:inventName(ed,s.id,'City')}:s)},'Label cities')
}

function saveSwatches(ed:Session){
  const {styleId}=ed.chart
  change(ed,{
    styleId:styleId&&styleId!=='classic'?styleId:'parchment',
    swatches:Object.fromEntries(['paper','ink','sea','land','grass'].map(k=>[k,ed.el('sw-'+k).value]))
  })
}
function renameKey(ed:Session){
  const mark=chosen(ed)[0]
  if(!mark)return ed.message('Select a symbol first.')
  change(ed,{legend:true,legendNames:{...ed.chart.legendNames,[keyOf(mark)]:ed.el('legendName').value}})
}
function travelLeg(ed:Session){
  const {pace,factor}=travel(ed),note=ed.el('eventLog')
  const patch=recordLeg(ed.chart,ed.measured,pace,factor,note.value)
  ed.selected.clear();change(ed,patch,'Record journey')
  ed.measured=[];note.value=''
}
function placeSite(ed:Session,key:string){
  ed.tool.value=key==='inside'?'building':'settlement';ed.message('Tap the map to place '+ed.tool.value+'.')
}

const mapActions:Actions={
  wizard:newMap,duplicateBranch,realmChildren,save,notes:save,child:save,new:save,journal:save,cropChild:save,
  discard,checkpoint,restorePoint:restore,resume:restore,forget,
  undo:ed=>seek(ed,ed.history.cursor-1),redo:ed=>seek(ed,ed.history.cursor+1),
  checkMaps:showFaults,generate,reroll:generate,rebuild:generate,cities:nameCities,
  rollName(ed){ed.el('nameResult').value=inventName(ed,++ed.nameRoll,ed.el('nameType').value)},
  nameMark(ed){const label=ed.el('nameResult').value;if(label)edit(ed,s=>({...s,label}))},
  swatches:saveSwatches,resetSwatches:ed=>change(ed,{swatches:undefined}),autoPaper:ed=>change(ed,{background:undefined}),
  renameKey,travelLeg,settle:placeSite,inside:placeSite,bundle:exportBundle,bundleSet:exportSet,export:exportImage,
  // A drawn town is shown with its zoom. Other maps keep the still picture.
  present:ed=>ed.chart.city?openTable(ed,chosen(ed).find(s=>s.kind==='token'&&!s.dm)):present(ed.chart,ed.zoom,chosen(ed).find(s=>s.kind==='token'&&!s.dm)),
  fit:ed=>moveCamera(ed,ed.chart.cols/2,ed.chart.rows/2,1,true),
  in:ed=>moveCamera(ed,ed.cx,ed.cy,ed.zoom*1.5,true),out:ed=>moveCamera(ed,ed.cx,ed.cy,ed.zoom*(1/1.5),true),
  expand(ed){ed.root.classList.toggle('atlas-wide')},
  toggleTones(ed){const box=ed.el('toneOptions');box.hidden=!box.hidden}
}

// Every data-map button and most shortcuts end here. A failure rejects.
const actions:Actions={...layerActions,...markActions,...mapActions}
export async function run(ed:Session,key:string){
  if(Object.hasOwn(actions,key))return actions[key](ed,key)
}
