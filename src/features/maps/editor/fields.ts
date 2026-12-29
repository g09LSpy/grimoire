import {blank,layers,type Chart} from '../model.ts'
import {change,edit,seek,updateSheet,visitFloor} from './edits.ts'
import {paint,sheetUI} from './inspector.ts'
import {rememberLayer} from './lastLayer.ts'
import {usePen} from './pens.ts'
import {estimate} from './selecting.ts'
import type {Session} from './session.ts'
import {importBundle,importHeights,importSymbol} from './transfer.ts'

type Change=(ed:Session,value:string,field:HTMLInputElement)=>unknown
const chartValue=(key:keyof Chart):Change=>(ed,value)=>change(ed,{[key]:value})
const chartNumber=(key:keyof Chart):Change=>(ed,value)=>change(ed,{[key]:+value})
const chartSwitch=(key:keyof Chart):Change=>(ed,_value,field)=>change(ed,{[key]:field.checked})
// Take the file and clear the field, so that the same file can be chosen again.
const chosenFile=(field:HTMLInputElement)=>{const file=field.files?.[0];field.value='';return file}

// An invalid size keeps the old one and restores the field.
const dimension=(key:'cols'|'rows'|'scale'):Change=>(ed,value,field)=>{
  if(value&&field.validity.valid)change(ed,{[key]:+value,...(key==='scale'?{}:{elevation:undefined})})
  else paint(ed)
}
const chooseTool:Change=(ed,value)=>{
  usePen(ed,value)
  if(value==='ruler')ed.el<HTMLDetailsElement>('travel').open=true
  ed.message(['select','pan'].includes(value)?'Drag to '+value:'Tap for symbols, drag for shapes and paths.')
}

// Keyed by field ID.
const fields:Record<string,Change>={
  historyStep:(ed,value)=>seek(ed,+value),
  heightFile(ed,_value,field){const file=chosenFile(field);if(file)importHeights(ed,file)},
  bundleFile(ed,_value,field){const file=chosenFile(field);if(file)importBundle(ed,file)},
  symbol(ed,_value,field){if(field.files?.[0])importSymbol(ed,field.files[0]).catch(ed.fail)},

  sheet(ed,value){ed.active=value;rememberLayer(ed);if(ed.solo.checked){ed.selected.clear();paint(ed)}else sheetUI(ed)},
  soloLayer(ed){ed.selected.clear();paint(ed)},
  layerBlend:(ed,blend)=>updateSheet(ed,{blend}),
  sheetOpacity:(ed,value)=>updateSheet(ed,{opacity:+value}),
  sheetHidden:(ed,_value,field)=>updateSheet(ed,{hidden:field.checked}),
  sheetFree:(ed,_value,field)=>updateSheet(ed,{free:field.checked}),
  sheetPrivate:(ed,_value,field)=>updateSheet(ed,{dm:field.checked}),
  sheetLocked:(ed,_value,field)=>updateSheet(ed,{locked:field.checked}),
  floor:(ed,value)=>visitFloor(ed,+value),
  ghost:chartNumber('ghost'),
  hideRoofs(ed,_value,field){ed.selected.clear();change(ed,{hideRoofs:field.checked})},

  frame:chartValue('frame'),mapHeading:chartValue('mapHeading'),
  compass:chartSwitch('compass'),scaleBar:chartSwitch('scaleBar'),
  rose:(ed,value)=>change(ed,{rose:+value-1,compass:true}),legend:chartSwitch('legend'),
  ambient:chartValue('ambient'),
  ambientAmount:(ed,value)=>change(ed,{ambient:ed.el('ambient').value,ambientAmount:+value}),
  weatherOpacity:chartNumber('weatherOpacity'),grain:chartNumber('grain'),vignette:chartNumber('vignette'),
  weatherArt:chartValue('weather'),styleId:chartValue('styleId'),ocean:chartSwitch('ocean'),coastline:chartSwitch('coastline'),
  background:chartValue('background'),effect:chartValue('effect'),grid:chartSwitch('grid'),
  gridType:(ed,value)=>change(ed,{gridType:value as Chart['gridType'],grid:true}),
  gridOpacity:(ed,value)=>change(ed,{gridOpacity:+value,grid:true}),
  gridColor:(ed,gridColor)=>change(ed,{gridColor,grid:true}),

  level(ed,level){const {scale,unit}=blank(level);change(ed,{level,scale,unit})},
  unit:chartValue('unit'),cols:dimension('cols'),rows:dimension('rows'),scale:dimension('scale'),
  binding:(ed,value)=>change(ed,{campaignId:value||ed.campaignId}),
  parent:(ed,value)=>change(ed,{parent:value||undefined}),

  tool:chooseTool,
  caption:(ed,label)=>edit(ed,s=>({...s,label})),
  annotation:(ed,note)=>edit(ed,s=>({...s,note})),
  private:(ed,_value,field)=>{const dm=field.checked;edit(ed,s=>({...s,dm}))},
  threshold(ed,value,field){if(value&&field.validity.valid)edit(ed,s=>({...s,reveal:+value}))},
  target:(ed,value)=>edit(ed,s=>({...s,link:value||undefined})),

  speed(ed,value){ed.el('pace').value=value==='Fast'?'4':value==='Slow'?'2':'3';estimate(ed)},
  Terrain:estimate,Mount:estimate,Weather:estimate,pace:estimate
}

// Layers & symbols: one switch covers a whole family of kinds.
function switchKinds(ed:Session,off:Set<string>,family:string,on:boolean){
  for(const name of layers[family as keyof typeof layers].split(' '))on?off.add(name):off.delete(name)
  ed.selected.clear();paint(ed)
}
export function fieldChanged(ed:Session,field:HTMLInputElement){
  const {id,checked}=field,{lock,layer}=field.dataset
  if(lock)switchKinds(ed,ed.locked,lock,checked)
  else if(layer)switchKinds(ed,ed.hidden,layer,!checked)
  else if(Object.hasOwn(fields,id))fields[id](ed,field.value,field)
}
