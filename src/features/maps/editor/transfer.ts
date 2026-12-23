import {framed} from '../packs.ts'
import {entry} from '../../../core/journal.ts'
import {pack,unpack} from '../bundle.ts'
import {download} from '../export.ts'
import {floorScene} from '../floors.ts'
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

export function importBundle(ed:Session,file:File){
  const {host,root}=ed,{records}=ed.atlas
  if(ed.dirty)return ed.message('Save or discard this map before importing.')
  ed.saving=true;root.inert=true
  unpack(file,async raw=>{
    if(confirm('Also import bundled stamps into your personal library? Matching artwork will use the bundled tags.'))
      await ed.library.importPack(raw)
  }).then(next=>{
    // Links point at records of the vault that made the archive.
    const shapes=next.shapes.map(s=>({...s,link:undefined,pinId:undefined,entityId:undefined}))
    const title=file.name.replace(/\.[^.]+$/,'')||'Imported map'
    const imported=entry('Atlas',title,'',{chart:{...next,campaignId:ed.campaignId,parent:undefined,shapes}})
    return host.save([...records,imported],imported.id)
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
