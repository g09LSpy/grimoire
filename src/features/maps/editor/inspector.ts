import {escape as e} from '../../../core/journal.ts'
import {floorScene} from '../floors.ts'
import {recap} from '../journey.ts'
import type {Shape} from '../model.ts'
import {isPrivateLayer} from '../render.ts'
import {highlight,moveCamera} from './camera.ts'
import {button,choices,options} from './markup.ts'
import {activeSheet,chosen,type Session} from './session.ts'

const pathButtons=(s:Shape)=>button('nodes','Edit nodes')+button('insert','Insert node')+button('splitPath','Split line')+
  button('removeNode','Delete node')+button('curve',s.smooth?'Straighten':'Smooth')+button('applyWidth','Apply stroke width')

const details=(ed:Session,s:Shape)=>`<strong>${e(s.kind)}</strong>
      <label>Label<input id="caption" value="${e(s.label??'')}"></label>
      <label>Private note<textarea id="annotation">${e(s.note??'')}</textarea></label>
      <label><input id="private" type="checkbox" ${s.dm?'checked':''}>DM only</label>
      <label>Zoom into<select id="target">${choices(ed.children,s.link)}</select></label>
      <label>Visible from ×<input type="number" min="1" max="65536" step="any" id="threshold" value="${s.reveal||1}"></label>
      ${s.until?button('focus','Enter detail'):button('develop','Build settlement here')+button('floor','Build interior here')}
      ${s.points.length>1?pathButtons(s):''}
      ${button('journal','Pin journal')}${button('child','Link new child')}`

export function inspect(ed:Session){
  ed.refreshEntities()
  const items=chosen(ed)
  ed.el('selection').innerHTML=items.length===1?details(ed,items[0]):items.length+' selected'
  if(items.length)ed.el<HTMLDetailsElement>('inspector').open=true
}

export function sheetUI(ed:Session){
  const {el}=ed,current=activeSheet(ed)
  if(!current)ed.active=''
  ed.refreshStack()
  el('sheet').innerHTML=[...ed.chart.sheets??[]].reverse()
    .map(l=>'<option value="'+e(l.id)+'">'+e(l.name)+'</option>').join('')+'<option value="">Base map</option>'
  el('sheet').value=ed.active
  el('sheetControls').hidden=!current
  el('sheetName').value=''
  el('layerBlend').value=current?.blend??'normal'
  el('sheetOpacity').value=String(current?.opacity??1)
  el('sheetHidden').checked=!!current?.hidden
  el('sheetFree').checked=!!current?.free
  el('sheetPrivate').checked=!!current&&isPrivateLayer(current)
  el('sheetLocked').checked=!!current?.locked
}

function showFloors({chart,el}:Session){
  const floors=(chart.floors??[0]).slice().sort((a,b)=>a-b)
  el('floor').innerHTML=options(floors.map(String),String(chart.floor??0))
  el('destination').innerHTML=options(floors.filter(n=>n!==(chart.floor??0)).map(String))
  el('ghost').value=String(chart.ghost??0)
  el('hideRoofs').checked=!!chart.hideRoofs
}
function showHistory({checkpoints,el,history}:Session){
  el('historyStep').innerHTML=history.labels().map((name,i)=>'<option value="'+i+'">'+i+' · '+e(name)+'</option>').join('')
  el('historyStep').value=String(history.cursor)
  el('versions').innerHTML=checkpoints.map((c,i)=>'<option value="'+i+'">'+e(c.name)+'</option>').reverse().join('')
}
function showSettings({chart,el}:Session){
  el('grid').checked=chart.grid
  el('frame').value=chart.frame??'None'
  el('compass').checked=!!chart.compass
  el('rose').value=String((chart.rose??0)+1)
  el('scaleBar').checked=!!chart.scaleBar
  el('mapHeading').value=chart.mapHeading??''
  el('ambient').value=chart.ambient??'#543a76'
  el('ambientAmount').value=String(chart.ambientAmount??0)
  for(const k of ['weatherOpacity','vignette','grain'] as const)el(k).value=String(chart[k]??1)
  el('weatherArt').value=chart.weather??'None'
  el('legend').checked=!!chart.legend
  el('recap').value=recap(chart,el('mapTitle').value)
  for(const k of ['paper','ink','sea','land','grass'])el('sw-'+k).value=chart.swatches?.[k]??el('sw-'+k).defaultValue
  el('styleId').value=chart.styleId??'classic'
  el('ocean').checked=!!chart.ocean
  el('coastline').checked=!!chart.coastline
  el('gridType').value=chart.gridType??'square'
  el('effect').value=chart.effect??'none'
  el('gridColor').value=chart.gridColor??'#392d29'
  el('gridOpacity').value=String(chart.gridOpacity??.44)
}
function showLandmarks({chart,el}:Session){
  const site=(s:Shape)=>'<button data-site="'+e(s.id)+'">'+e(s.label||s.kind)+' · '+Math.round(s.until!*3.3)+'×</button>'
  el('landmarks').innerHTML=chart.shapes.filter(s=>s.until).map(site).join('')||
    '<small>Place a settlement or add detail to a selected mark.</small>'
}

// Bring every control and the canvas in line with the chart.
export function paint(ed:Session){
  const {chart,el}=ed
  for(const k of ['cols','rows','scale','level','unit','parent'] as const)el(k).value=String(chart[k]??'')
  sheetUI(ed)
  el('binding').value=chart.campaignId??ed.campaignId??''
  ed.floorView=floorScene(chart,true)
  showFloors(ed)
  ed.revision++
  showHistory(ed)
  ed.culling.box=undefined
  showSettings(ed)
  moveCamera(ed,ed.cx,ed.cy,ed.zoom,true)
  // The automatic paper colour is only known once the frame is drawn.
  el('background').value=chart.background||ed.culling.background
  highlight(ed);inspect(ed)
  showLandmarks(ed)
  ed.message(chart.level+' · '+chart.shapes.length+' marks · Wheel or pinch to zoom · Middle drag to pan · Fit to return')
}
