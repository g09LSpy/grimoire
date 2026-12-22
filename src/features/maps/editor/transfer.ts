import {entry} from '../../../core/journal.ts'
import {pack,unpack} from '../bundle.ts'
import {download} from '../export.ts'
import {floorScene} from '../floors.ts'
import {publicShapes} from '../render.ts'
import {heightImage} from '../workshop.ts'
import {highlight} from './camera.ts'
import {build} from './edits.ts'
import {inZoom,type Session} from './session.ts'

export function exportImage(ed:Session){
  const {chart,el}=ed
  const shapes=publicShapes(chart.shapes,chart.sheets).filter(s=>inZoom(ed,s))
  return download(floorScene({...chart,grid:chart.grid&&!el('omitGrid').checked,shapes},false),
    el('format').value,+el('density').value,el('alphaPaper').checked,+el('pixelWidth').value)
}

export async function exportBundle(ed:Session){
  const stamps=ed.el('includeStamps').checked?ed.library.selection():undefined
  const url=URL.createObjectURL(await pack(ed.chart,stamps))
  const link=document.createElement('a')
  link.download='atlas.grimoiremap';link.href=url
  link.click();setTimeout(()=>URL.revokeObjectURL(url),30000)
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

export async function importSymbol(ed:Session,file:File){
  if(!['image/png','image/jpeg','image/webp'].includes(file.type)||file.size>4000000)
    throw Error('Choose a PNG, JPEG or WebP under 4 MB.')
  const bitmap=await createImageBitmap(file)
  const canvas=document.createElement('canvas')
  canvas.width=canvas.height=128
  canvas.getContext('2d')!.drawImage(bitmap,0,0,128,128);bitmap.close()
  ed.image=canvas.toDataURL();ed.tool.value='custom';highlight(ed);ed.message('Tap to place your symbol.')
}
