import type {VaultRecord as Row} from '../../../sync/vault.ts'
import type {surface} from '../canvas.ts'
import type {makeIndex} from '../geometry.ts'
import type {packs} from '../packs.ts'
import {layers,type Chart,type Point,type Shape,type Sheet} from '../model.ts'
import {brushes,descendants,repeatable} from '../studio.ts'
import {stampKinds} from '../palette.ts'
import {timeline,type Checkpoint,type Draft,type drafts} from '../timeline.ts'
import {toolRegistry} from '../tools.ts'
import {childMaps,type Atlas} from './atlas.ts'
import {openingLayer} from './lastLayer.ts'

export type Host={
  dirty:(v:boolean)=>void,notify:(s:string)=>void,show:(r:Row)=>void,navigate:(id:string)=>void,
  save:(rows:Row[],id:string)=>Promise<void>,
  /** Gets what remembers the view of the open map, for a redraw that the DM did not ask for. */
  onRefresh?:(keep:()=>void)=>void,
  /** Deletes these maps, saves what changes with them, and opens the map with this id. */
  remove:(gone:Set<string>,changed:Row[],id:string)=>Promise<void>
}
export type Box=[number,number,number,number]

// The pointer gesture in progress. pointer is -1 while nothing is drawn.
export type Stroke={
  pointer:number,trace:Point[],hit:string,dragNode:number,pressure:number,samples:number,
  // What a ragged coast follows from. The preview and the mark share it.
  seed:number,
  // Where on the screen it began, and whether it has gone further than a click does.
  from:Point,far:boolean,
  pan?:{id:number,x:number,y:number}
}
// What the last frame drew, so that the next one only redoes what changed.
export type Culling={
  raf:number,previous:string,background:string,brushed:boolean,thresholds:number[],
  indexed?:Shape[],box?:Box,query:ReturnType<typeof makeIndex>
}

// Everything one open editor knows. Modules receive it as `ed` and change it
// directly. The chart itself is immutable: replace it through edits.ts.
export type Session={
  atlas:Atlas,host:Host,root:HTMLElement,stage:HTMLElement,
  tool:HTMLInputElement,solo:HTMLInputElement,
  el:<T extends HTMLElement=HTMLInputElement>(id:string)=>T,
  // A number field, held within its limits. Empty or invalid gives the minimum.
  num:(id:string,min:number,max:number)=>number,
  message:(text:string)=>void,fail:(reason:unknown)=>void,

  chart:Chart,floorView:Chart,scene:Chart,revision:number,
  history:ReturnType<typeof timeline>,checkpoints:Checkpoint[],
  campaignId?:string,children:Row[],
  dirty:boolean,saving:boolean,pending?:Draft,

  selected:Set<string>,hidden:Set<string>,locked:Set<string>,
  // The active layer. Empty means the base map.
  active:string,activeNode:number,

  cx:number,cy:number,zoom:number,culling:Culling,stroke:Stroke,
  // The mouse is over something that opens another map.
  overLink?:boolean,
  // The mouse is over a house or landmark of a drawn town, which opens its card.
  overHouse?:boolean,
  // Where a flowing zoom is going, and around which place on the screen.
  glide?:{goal:number,x:number,y:number},

  registry:ReturnType<typeof toolRegistry>,
  kit:{now:'land'|'paint',land:string[],paint:string[]},
  asset:string,image:string,mix:Set<string>,paintingRelief:boolean,inkChanged:boolean,
  measured:Point[],roomRoll:number,nameRoll:number,

  // Parts with their own state. mount() connects them, in this order.
  recovery:ReturnType<typeof drafts>,canvas:ReturnType<typeof surface>,
  overview:(chart:Chart,view:Box)=>void,library:ReturnType<typeof packs>,
  chooseStamp:(id:string)=>void,refreshEntities:()=>void,refreshStack:()=>void,
  gestures?:{refresh:()=>void}
  /** Shows a place on this map by the id of its mark, house or name. */
  visit?:(id:string)=>void
}

type Parts='recovery'|'canvas'|'overview'|'library'|'chooseStamp'|'refreshEntities'
export function createSession(root:HTMLElement,atlas:Atlas,host:Host):Session{
  const {chart,row,records}=atlas
  const el=<T extends HTMLElement=HTMLInputElement>(id:string)=>root.querySelector<T>('#'+id)!
  const status=root.querySelector<HTMLElement>('.atlas-status')!
  const own:Omit<Session,Parts>={
    atlas,host,root,el,stage:root.querySelector<HTMLElement>('.atlas-stage')!,tool:el('tool'),solo:el('soloLayer'),
    num(id,min,max){
      const raw=el(id).value,n=Number(raw)
      return raw!==''&&Number.isFinite(n)?Math.max(min,Math.min(max,n)):min
    },
    message:text=>{status.textContent=(own.dirty?'Unsaved · ':'')+text},
    fail:reason=>host.notify(String(reason)),
    chart,floorView:chart,scene:chart,revision:0,
    history:timeline(chart),checkpoints:Array.isArray(row.fields.checkpoints)?row.fields.checkpoints.slice():[],
    campaignId:chart.campaignId??records.find(r=>r.kind==='Campaign')?.id,children:childMaps(atlas),
    dirty:false,saving:false,
    selected:new Set(),hidden:new Set(),locked:new Set(),
    active:openingLayer(chart,row.id),activeNode:-1,
    cx:chart.cols/2,cy:chart.rows/2,zoom:1,
    culling:{raf:0,previous:'',background:'',brushed:false,thresholds:[],query:()=>[]},
    stroke:{pointer:-1,trace:[],hit:'',dragNode:-1,pressure:1,samples:0,seed:0,from:[0,0],far:false},
    registry:toolRegistry(),kit:{now:'paint',land:['shore','art-heath','3'],paint:[]},asset:'fir-01',image:'',mix:new Set(),paintingRelief:false,inkChanged:false,
    measured:[],roomRoll:0,nameRoll:0,refreshStack(){}
  }
  return own as Session
}

export const uuid=()=>crypto.randomUUID()
export const chosen=(ed:Session)=>ed.chart.shapes.filter(s=>ed.selected.has(s.id))
// The selection with everything built inside it.
export const family=(ed:Session)=>descendants(ed.chart.shapes,ed.selected)

export const activeSheet=(ed:Session):Sheet|undefined=>sheetOf(ed,ed.active)
const sheetOf=(ed:Session,id:string)=>ed.chart.sheets?.find(s=>s.id===id)
export const layerClosed=(ed:Session)=>{const l=activeSheet(ed);return !!(l?.locked||l?.hidden)}
export const isolated=(ed:Session,s:Shape)=>ed.solo.checked&&(s.layer??'')!==ed.active
export function unavailable(ed:Session,s:Shape){
  const l=sheetOf(ed,s.layer||'')
  return isolated(ed,s)||(s.floor??0)!==(ed.chart.floor??0)||!!l?.hidden||!!l?.locked
}
// Private marks also follow the switches of the pin symbol.
export const isLocked=(ed:Session,s:Shape)=>ed.locked.has(s.kind)||!!s.dm&&ed.locked.has('pin')
export const isHidden=(ed:Session,s:Shape)=>ed.hidden.has(s.kind)||!!s.dm&&ed.hidden.has('pin')
export const switchedOff=(ed:Session,kind:string)=>ed.locked.has(kind)||ed.hidden.has(kind)
export const inZoom=(ed:Session,s:Shape)=>ed.zoom>=(s.reveal||0)&&ed.zoom<(s.until||Infinity)
export const onFloor=(ed:Session,s:Shape)=>(s.floor??0)===(ed.chart.floor??0)

export const isStamp=(kind:string)=>kind==='motif'||stampKinds.includes(kind)||repeatable.includes(kind)
export const isPrivateKind=(kind:string)=>layers.Private.split(' ').includes(kind)
export const brushing=(ed:Session)=>brushes.includes(ed.tool.value)
export const nodeMode=(ed:Session)=>ed.tool.value==='nodes'
export const step=(ed:Session)=>2**-Math.max(0,Math.floor(Math.log2(ed.zoom)))
export const pen=(ed:Session)=>ed.el('adaptive').checked?step(ed):1
