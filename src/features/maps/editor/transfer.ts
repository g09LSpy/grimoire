import {framed} from '../packs.ts'
import {entry} from '../../../core/journal.ts'
import {pack,packSet,unpackMaps} from '../bundle.ts'
import {download} from '../export.ts'
import {floorScene} from '../floors.ts'
import {adopt,setOf} from '../hierarchy.ts'
import {publicShapes} from '../render.ts'
import {heightImage} from '../workshop.ts'
import {saveFile} from '../../../ui/save-file.ts'
import {build} from './edits.ts'
import {inZoom,type Session} from './session.ts'

const tell=(ed:Session,said?:string)=>{if(said)ed.message(said)}

export async function exportImage(ed:Session){
  const {chart,el}=ed
  const shapes=publicShapes(chart.shapes,chart.sheets).filter(s=>inZoom(ed,s))
  tell(ed,await download(floorScene({...chart,grid:chart.grid&&!el('omitGrid').checked,shapes},false),
    el('format').value,+el('density').value,el('alphaPaper').checked,+el('pixelWidth').value))
}

export async function exportBundle(ed:Session){
  const stamps=ed.el('includeStamps').checked?ed.library.selection():undefined
  tell(ed,await saveFile(await pack(ed.chart,stamps),'atlas.grimoiremap'))
}

/** This map and all maps below it, in one file. */
export async function exportSet(ed:Session){
  const {records,row,index}=ed.atlas
  if(ed.dirty||!index.has(row.id))return ed.message('Save this map before you save the set.')
  const maps=setOf(records,row.id),stamps=ed.el('includeStamps').checked?ed.library.selection():undefined
  tell(ed,await saveFile(await packSet(maps,stamps),'atlas.grimoiremaps'))
}

// One map or a whole set. The new maps get ids of their own, so the same file can be opened twice.
export function importBundle(ed:Session,file:File){
  const {host,root}=ed,{records}=ed.atlas
  if(ed.dirty)return ed.message('Save or discard this map before importing.')
  ed.saving=true;root.inert=true
  unpackMaps(file,async raw=>{
    if(confirm('Also import bundled stamps into your personal library? Matching artwork will use the bundled tags.'))
      await ed.library.importPack(raw)
  }).then(maps=>{
    const [{title,chart}]=maps
    const rows=title?adopt(maps,ed.campaignId):
      [entry('Atlas',file.name.replace(/\.[^.]+$/,'')||'Imported map','',{chart:{...chart,campaignId:ed.campaignId}})]
    return host.save(records.concat(rows),rows[0].id)
  }).catch(ed.fail).finally(()=>{ed.saving=false;root.inert=false})
}

export function importHeights(ed:Session,file:File){
  const source=ed.chart
  heightImage(file,source).then(heights=>{
    if(ed.chart===source&&ed.root.isConnected)build(ed,'World',ed.el('seed').value,true,heights)
  }).catch(ed.fail)
}

// A picture for one stamp goes straight into the hand, and stays in My pictures for next time.
export async function importSymbol(ed:Session,file:File){
  if(!['image/png','image/jpeg','image/webp'].includes(file.type)||file.size>24*1024*1024)
    throw Error('Choose a PNG, JPEG or WebP under 24 MB.')
  const picture=await framed(file,'A stamp for your maps','whole')
  if(!picture)return
  await ed.library.take(picture)
  ed.message('Tap to place your picture.')
}
