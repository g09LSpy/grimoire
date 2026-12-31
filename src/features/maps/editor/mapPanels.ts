import {escape as e} from '../../../core/journal.ts'
import type {VaultRecord as Row} from '../../../sync/vault.ts'
import {arrangements} from '../arrange.ts'
import {layers,levels} from '../model.ts'
import {generatorKinds,parameters} from '../workshop.ts'
import {lineage,type Atlas} from './atlas.ts'
import {button,choices,mapButton,options} from './markup.ts'

const generateHelp='Generate adds a batch. Reroll replaces the last batch of this type, including edits. Undo to restore.'
const travelHelp='Draw with the ruler. Adjust the pace and multipliers for your table.'
const exportHelp='Public layers at current detail, full map. Fog is a DM reminder and will not obscure the exported map.'
const formats=['png','jpeg','webp','svg','pdf','print','dvtt','uvtt']
const stacking=[
  ['group','Group'],['ungroup','Ungroup'],['back','Lower'],['front','Raise'],['flipX','Mirror H'],['flipY','Mirror V']
].map(([key,name])=>button(key,name)).join('')
const layerSwitches=Object.keys(layers).map(k=>
  `<label><input type="checkbox" checked data-layer="${k}">${k}</label><label><input type="checkbox" data-lock="${k}">Lock ${k}</label>`
).join('')

// Sorted by title at every level. Sets with the same names stay apart, the one that changed last on top.
const byTitle=(newest:Map<Row,string>)=>(a:Row[],b:Row[])=>{
  for(let i=0;i<Math.min(a.length,b.length);i++){
    if(a[i]===b[i])continue
    return a[i].title.localeCompare(b[i].title)||(newest.get(b[i])??'').localeCompare(newest.get(a[i])??'')||a[i].id.localeCompare(b[i].id)
  }
  return a.length-b.length
}
/** When any of these maps last changed. */
export const changedAt=(when:string)=>new Date(when).toLocaleString(undefined,{dateStyle:'medium',timeStyle:'short'})
const editRow=(atlas:Atlas,map:Row)=>`${mapButton(atlas,map)}
      <button type="button" data-remove-map="${e(map.id)}" aria-label="Delete ${e(map.title)}" title="Delete this map and all maps below it">×</button>`
/** All maps as a tree. `row` makes the buttons of one map. */
export function mapTree(atlas:Atlas,row=editRow){
  const paths=atlas.maps.map(m=>lineage(atlas,m)),sizes=new Map<Row,number>(),newest=new Map<Row,string>()
  for(const path of paths){
    sizes.set(path[0],(sizes.get(path[0])??0)+1)
    const {updatedAt}=path.at(-1)!
    for(const map of path)if(updatedAt>(newest.get(map)??''))newest.set(map,updatedAt)
  }
  paths.sort(byTitle(newest))
  const line=(path:Row[])=>{
    const map=path.at(-1)!
    return `<div class="map-row" style="padding-left:${Math.min(5,path.length-1)*.65}rem">${row(atlas,map)}</div>`
  }
  // Only the set with the open map is unfolded, so that the top maps are easy to find.
  const [here]=lineage(atlas,atlas.row)
  const tops=new Set(paths.filter(path=>path.length===1).map(([top])=>top))
  // Maps that are each other's parent have no top. They are listed as they are.
  return paths.filter(path=>path.length===1||!tops.has(path[0])).map(path=>{
    const [top]=path,count=sizes.get(top)!
    if(count===1||path.length>1)return line(path)
    return `${line(path)}<small>${count} maps · changed ${e(changedAt(newest.get(top)!))}</small>
      <details class="map-set" ${top===here?'open':''}><summary>Maps below</summary>${
        paths.filter(p=>p[0]===top&&p.length>1).map(line).join('')}</details>`
  }).join('')
}

function settingPanels(atlas:Atlas){
  const {chart,row,maps}=atlas,below=levels[Math.min(levels.length-1,levels.indexOf(chart.level)+1)]
  return `<details open><summary>Living atlas</summary>
    <label>Settlement style<select id="style">${options(['Citadel','Harbour','Village'])}</select></label>
    <label>Name & seed<input id="seed" value="${e(chart.seed??'Briar')}"></label>
    ${button('settle','Place settlement')}${button('inside','Add interior')}
    <small>Choose a tool, then tap the map. Zoom out to see the landmark again.</small>
    <div id="landmarks" class="atlas-tree"></div></details>
    <details open><summary>Map & scale</summary>
    <label>Name<input id="mapTitle" value="${e(row.title)}" maxlength="160"></label>
    <label>Level<select id="level">${options(levels,chart.level)}</select></label>
    <label>Child level<select id="childLevel">${options(levels,below)}</select></label>
    ${button('cropChild','Create child from selection')}
    <label>Parent<select id="parent">${choices(maps.filter(m=>!lineage(atlas,m).includes(row)),chart.parent)}</select></label>
    <label>One cell<input type="number" id="scale" min=".001" max="1000000" step="any"></label>
    <select aria-label="Units" id="unit">${options(['mi','ft','km','m'],chart.unit)}</select>
    <label>Columns<input type="number" id="cols" min="4" max="128"></label>
    <label>Rows<input type="number" id="rows" min="4" max="128"></label></details>
    <details open><summary>Cartographer</summary><select id="generator" aria-label="Generator">${options(generatorKinds)}</select>
    ${parameters}${button('generate','Generate')}${button('reroll','Reroll batch')}<small>${generateHelp}</small></details>`
}

const editPanels=()=>`<details open><summary>Pen & precision</summary>
      <label><input id="adaptive" type="checkbox" checked>Scale tools with zoom</label>
      <label><input id="curves" type="checkbox" checked>Smooth new paths</label>
      <label><input id="magnet" type="checkbox">Snap to nearby nodes</label>
      <label>Stroke width<input type="number" value="1" id="weight" min=".05" max="30" step=".05"></label>
      <label>Show new marks from zoom ×<input type="number" min="1" max="65536" id="minimum" placeholder="Auto"></label>
      <small>Use Nodes to drag a vertex. Select one to insert or delete a point.</small>
    </details>
    <details id="inspector"><summary>Selection</summary><div id="selection"></div>
    <div class="atlas-pair">${stacking}</div>
    <label>Arrange<select id="arrangement">${options(arrangements)}</select></label>
    <div class="atlas-pair"><label>Gap<input type="number" min=".05" max="100" step=".1" value="2" id="arrayGap"></label><label>Copies<input
      type="number" min="1" max="100" value="6" id="copies"></label></div>
    ${button('arrange','Arrange selection')}
    <label>Typeface<select id="face">${options(['serif','sans-serif','monospace'])}</select></label>
    ${button('joinPaths','Join lines')}${button('styleSelection','Apply ink, font, shadow & opacity')}
    ${button('copy','Copy')}${button('paste','Paste')}${button('delete','Delete')}
    ${button('rotate','Rotate 15°')}${button('grow','Larger')}${button('shrink','Smaller')}</details>`

function linkPanels(atlas:Atlas){
  const {chart,records}=atlas,campaigns=records.filter(r=>r.kind==='Campaign')
  return `<details><summary>Campaign links</summary><div id="entityPanel"></div></details>
    <details><summary>Map tree</summary>
    <label>Campaign<select id="binding">${choices(campaigns,chart.campaignId??campaigns[0]?.id)}</select></label>
    <label>Copy branch to<select id="copyTo">${choices(campaigns,chart.campaignId)}</select></label>
    ${button('duplicateBranch','Duplicate branch')}
    <small>× deletes a map with all maps below it. Drag a saved map onto its new parent. Use Parent under Map & scale on touch screens.</small>
    ${button('checkMaps','Check links and stamps')}
    <div id="locator"></div><div class="atlas-tree">${mapTree(atlas)}</div></details>
    <details><summary>Layers & symbols</summary>${layerSwitches}
    ${button('paint','Apply colour')}</details>`
}

const travelPanels=()=>`<details id="travel"><summary>Travel estimate</summary><small>${travelHelp}</small>
    <label>Pace (mph)<input type="number" id="pace" min=".1" step=".1" value="3"></label>
    ${['Terrain','Mount','Weather'].map(k=>`<label>${k} ×<input id="${k}" type="number" step=".1" min=".1" value="1"></label>`).join('')}
    <label>Travel pace<select id="speed">${options(['Normal','Fast','Slow'])}</select></label>
    <output id="estimate"></output>
    <label>Journey event<input id="eventLog" maxlength="320"></label>
    ${button('travelLeg','Record route & move party')}
    <label>DM recap<textarea id="recap" readonly rows="5"></textarea></label></details>
    <details><summary>Export</summary><small>${exportHelp}</small>
    <small>Private archives include all hidden marks, notes and images.</small>
    <label><input id="includeStamps" type="checkbox">Bundle personal stamps matching the current filter</label>
    ${button('bundle','Save .grimoiremap')}${button('bundleSet','Save with all maps below it')}
    <label>Open a map or a set of maps<input id="bundleFile" type="file" accept=".grimoiremap,.grimoiremaps,.zip"></label>
    <small>A set keeps every Zoom into link between its maps. Map notes and named scenes stay in the vault.</small>
    <div id="mapFolder" class="stack"></div>
    <label><input id="omitGrid" type="checkbox">Omit grid from export</label>
    <label><input id="alphaPaper" type="checkbox">Transparent paper · PNG, WebP or SVG</label>
    <label>Image width in pixels<input id="pixelWidth" type="number" min="1" max="8192" placeholder="Use scale"></label>
    <label>Image scale (up to 8K)<select id="density">${options(['1','2','4','8'])}</select></label><select id="format"
      aria-label="Export format">${options(formats)}</select>${button('export','Export')}</details>`

export const mapPanels=(atlas:Atlas)=>[settingPanels(atlas),editPanels(),linkPanels(atlas),travelPanels()].join('\n    ')
