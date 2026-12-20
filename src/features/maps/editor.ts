import {wizard} from './wizard.ts'
import {organize,connectPaths} from './organization.ts'
import {catalogue} from './catalogue.ts'
import {enhanceWorkspace} from './workspace.ts'
import {installInteractions,previewStamps} from './interactions.ts'
import {installLayout} from './layout.ts'
import {installCommands} from './commands.ts'
import {packs} from './packs.ts'
import {styleNames,weatherNames} from './styles.ts'
import {present} from './presentation.ts'
import {distanceLog,recordLeg,recap} from './journey.ts'
import {legendArt} from './table.ts'
import {generatorKinds,parameters,setupParameters,relief,heightImage,generatePatch,fantasyName} from './workshop.ts'
import {entities} from './entities.ts'
import {duplicateTree,reparent} from './hierarchy.ts'
import {childFromSelection,simplifyView,parentLocator} from './detail.ts'
import {floorScene,stairsPair,smartJoin} from './floors.ts'
import {wallStyles,doorStyles} from './dungeon.ts'
import {themes,furnish} from './furnish.ts'
import {crossings,frames,routes} from './linework.ts'
import {arrange,arrangements,grove} from './arrange.ts'
import {navigatorMap} from './navigator.ts'
import {surface} from './canvas.ts'
import {timeline,drafts,type Draft,type Checkpoint} from './timeline.ts'
import {toolRegistry} from './tools.ts'
import {pack,unpack} from './bundle.ts'
import {migrateChart} from './model.ts'
import {palette,stampKinds} from './palette.ts'
import {textures} from './terrain.ts'
import {brushes,distribute,scatter,repeatable,descendants,depthOf,swath,stackRelief} from './studio.ts'
import {entry,escape as e,revise} from '../../core/journal.ts'
import type {VaultRecord as Row} from '../../sync/vault.ts'
import {houses} from '../../data/maps.ts'
import {blank,chartOf,layers,levels,type Chart,type Shape,type Point} from './model.ts'
import {publicShapes} from './render.ts'
import {settlement,interior} from '../../data/settlement.ts'
import {makeIndex,simplify,bounds,worldPoints} from './geometry.ts'
import {download} from './export.ts'

type Host={dirty:(v:boolean)=>void,notify:(s:string)=>void,show:(r:Row)=>void,navigate:(id:string)=>void,save:(rows:Row[],id:string)=>Promise<void>}
const uuid=()=>crypto.randomUUID()
const button=(key:string,name:string)=>`<button type="button" data-map="${key}">${name}</button>`
const options=(items:string[],value='')=>items.map(s=>`<option ${value===s?'selected':''}>${e(s)}</option>`).join('')
let clipboard:Shape[]=[]
const cameras=new Map<string,[number,number,number]>()
export function mount(root:HTMLElement,records:Row[],id:string,host:Host){
  const maps=records.filter(r=>r.kind==='Atlas')
  const index=new Map(maps.map(r=>[r.id,r]))
  const row=index.get(id)??maps[0]??entry('Atlas','New world')
  const go=(r:Row)=>`<button draggable="true" data-chart="${e(r.id)}" ${r===row?'aria-current="page"':''}>${e(r.title)}</button>`
  const charts=new Map<string,Chart>()
  for(const m of maps){
    try{charts.set(m.id,chartOf(m,maps))}catch{/* Keep unreadable originals accessible in the journal. */}
  }
  if(index.has(row.id)&&!charts.has(row.id)){
    root.innerHTML='<p>Cannot edit this map safely. Original retained in journal.</p>'+maps.filter(m=>charts.has(m.id)).map(go).join('')
    root.querySelectorAll<HTMLButtonElement>('button').forEach(b=>b.onclick=()=>host.navigate(b.dataset.chart!))
    return
  }
  let chart=charts.get(row.id)??blank()
  const path=(r:Row)=>{
    const seen=new Set<Row>()
    let next:Row|undefined=r
    while(next&&!seen.has(next)){seen.add(next);next=index.get(charts.get(next.id)?.parent??'')}
    return [...seen].reverse()
  }
  const children=maps.filter(m=>charts.get(m.id)?.parent===row.id)
  const choices=(rows:Row[],selected?:string)=>'<option value="">None</option>'+rows.map(r=>`<option value="${e(r.id)}" ${selected===r.id?'selected':''}>${e(r.title)}</option>`).join('')
  const tree=maps.map(m=>path(m)).sort((a,b)=>a.map(r=>r.title).join('/').localeCompare(b.map(r=>r.title).join('/')))
  root.className='atlas'
  root.innerHTML=`<div class="atlas-bar">${path(row).map(go).join(' › ')}
    ${/Android/i.test(navigator.userAgent)?button('new','New world'):button('wizard','New map')}${button('child','New child')}${button('notes','Map notes')}
    ${button('present','Table preview')}<button class="primary" data-map="save">Save map</button>${button('discard','Discard')}</div>
    <div class="atlas-bar"><select id="tool" aria-label="Drawing tool">${options(['select','pan','nodes','ruler','settlement','building','fill','lake','smooth','Forests','Mountains','cavern','stairLink','raiseLand','lowerLand','placeKey',...(/Android/i.test(navigator.userAgent)?[]:['rectangle','ellipse','circle'])])}
    ${Object.entries(layers).map(([k,v])=>`<optgroup label="${k}">${options(v.split(' '))}</optgroup>`).join('')}</select>
    ${button('undo','Undo')}${button('redo','Redo')}${button('out','−')}<output id="zoom">100%</output>${button('in','+')}${button('fit','Fit')}${button('focus','Zoom to selection')}${button('expand','Full canvas')}<small id="resolution"></small>
    <label><input id="grid" type="checkbox">Grid</label><label><input id="snap" type="checkbox" checked>Snap</label>
    <label><input id="multi" type="checkbox">Multi-select</label></div>
    <div id="recovery" hidden><span></span>${button('resume','Recover draft')}${button('forget','Forget draft')}</div>
    <div class="atlas-layout"><div class="atlas-tools">
    <details open><summary>Overview</summary><div id="lookout"></div>
    <label>Map style<select id="styleId">${Object.entries(styleNames).map(([id,name])=>'<option value="'+id+'">'+e(name)+'</option>').join('')}</select></label>
    <label>Weather<select id="weatherArt">${options(weatherNames)}</select></label>
    <details><summary>Lighting & finish</summary>
    <label>Ambient tint<input id="ambient" type="color"></label>
    ${[['ambientAmount','Tint strength'],['weatherOpacity','Weather opacity'],['vignette','Style lighting'],['grain','Paper grain']].map(([key,title])=>'<label>'+title+'<input id="'+key+'" type="range" min="0" max="1" step=".05"></label>').join('')}
    <small>Style lighting and paper grain apply to styled maps. Choose an edition above.</small></details>
    <details><summary>My palette</summary>
    ${['paper','ink','sea','land','grass'].map((key,i)=>'<label>'+key+'<input type="color" id="sw-'+key+'" value="'+['#ecd4a2','#493022','#97aba0','#e2c38b','#acaa62'][i]+'"></label>').join('')}
    ${button('swatches','Save on map')}${button('resetSwatches','Reset colours')}</details>
    <label><input id="ocean" type="checkbox">Shaded sea</label></details>
    <details id="workshop" open><summary>Drawing desk</summary>
    <div class="atlas-kit">${[['select','Select'],['coast','Land +'],['cutout','Land −'],['paint','Brush'],['erase','Erase'],['label','Text'],['road','Road'],['river','River'],['room','Room'],['fill','Fill'],['lake','Lake'],['smooth','Soften'],['Forests','Grove'],['Mountains','Range']].map(([k,v])=>'<button type="button" data-pen="'+k+'">'+v+'</button>').join('')}</div>
    <div class="atlas-pair">
    <label>Size<input type="number" id="diameter" min=".1" max="30" step=".1" value="1"></label>
    <label>Opacity %<input type="number" id="alpha" min="1" max="100" value="100"></label>
    <label>Ink<input id="ink" type="color" value="#809961"></label>
    <label>Texture<select id="texture">${options(textures)}</select></label></div>
    <details><summary>Brush finish</summary>
    <label><input id="squareBrush" type="checkbox">Square tip</label>
    <label>Hardness<input type="range" min="0" max="1" step=".05" value="1" id="hardness"></label>
    <label><input id="pressure" type="checkbox" checked>Pen pressure · size and flow</label>
    <label>Flow<input type="range" min=".05" max="1" step=".05" value="1" id="flow"></label>
    <label>Scatter<input type="range" min="0" max="1" step=".05" value="0" id="scatter"></label>
    <label>Pattern scale<input type="number" min=".1" max="10" step=".1" value="1" id="textureScale"></label>
    <label>Pattern angle<input type="number" min="-360" max="360" value="0" id="textureAngle"></label>
    <label><input id="useGradient" type="checkbox">Gradient</label>
    <label>Second ink<input type="color" id="gradient" value="#ead29d"></label>
    <small>Fill recolours a land polygon, biome, room or stroke. Soften rounds a path or feathers a stroke.</small></details>
    <small id="penTip">Drag empty space to select marks. Shift-click to add a mark.</small></details>
    <details><summary>Roads & lettering</summary>
    <label>Path finish<select id="routeStyle">${options(['Default',...routes])}</select></label>
    <label><input id="bridges" type="checkbox" checked>Bridge crossings</label>
    <label>Inscription<input id="inscription" value="Place" maxlength="160"></label>
    <label>Hierarchy<select id="typeScale">${options(['Site','Town','Realm','Continent','Ocean'])}</select></label>
    <div class="atlas-pair"><label><input id="typeBold" type="checkbox">Bold</label>
    <label><input id="typeItalic" type="checkbox">Italic</label><label><input id="typeHalo" type="checkbox">Glow</label>
    <label>Anchor<select id="typeAlign"><option value="middle">Centre</option><option value="start">Left</option><option value="end">Right</option></select></label></div>
    <label>Letter spacing<input type="number" id="tracking" value="0" min="-.1" max="1" step=".025"></label>
    <label>Outline<input type="color" id="outline" value="#f6e8be"></label>
    ${button('finishPath','Restyle selection')}</details>
    <details><summary>Border & compass</summary>
    <label>Frame<select id="frame">${options(frames)}</select></label>
    <label>Cartouche<input id="mapHeading" maxlength="80"></label>
    <label><input type="checkbox" id="compass">Compass rose</label>
    <label>Rose design<select id="rose">${options(Array.from({length:20},(_,i)=>String(i+1)))}</select></label>
    <label><input type="checkbox" id="scaleBar">Scale bar</label></details>
    <details id="keep"><summary>Dungeon & floors</summary>
    <div class="atlas-kit">${[['room','Room'],['wall','Wall'],['cavern','Cave'],['door','Door'],['window','Window'],['light','Light']].map(([k,v])=>'<button type="button" data-pen="'+k+'">'+v+'</button>').join('')}</div>
    <label>Walls<select id="masonry">${options(wallStyles)}</select></label>
    <label>Doors<select id="gateStyle">${options(doorStyles)}</select></label>
    ${button('swing','Open / close door')}
    <label>Room theme<select id="themeRoom">${options(themes)}</select></label>
    ${button('furnish','Furnish room')}${button('rerollRoom','Reroll')}
    <small>Select a room, then furnish it. Reroll replaces generated furniture.</small>
    <label>Light shape<select id="lightType">${options(['Point','Cone','Area'])}</select></label>
    <label>Glow<input type="color" id="lightColor" value="#ffd779"></label>
    <label>Radius<input type="number" id="radius" value="4" min=".1" max="40" step=".1"></label>
    <label>Intensity<input type="range" id="intensity" value=".8" min=".01" max="1" step=".01"></label>
    <label>Current floor<select id="floor"></select></label>
    ${button('below','Add below')}${button('above','Add above')}
    <label>Ghost neighbours<input id="ghost" type="range" min="0" max="1" step=".05"></label>
    <label><input id="hideRoofs" type="checkbox">Hide roofs</label>
    <label>Stairs to<select id="destination"></select></label>
    <button type="button" data-pen="stairLink">Place linked stairs</button></details>
    <div id="packs"></div>
    <details><summary>Table & legend</summary>
    <small>Table preview keeps fog. Select a public token first to use its sight. Tap the preview to ping.</small>
    <label>Initiative<input type="number" id="initiative" min="-100" max="1000" value="10"></label>
    <label>Sight in cells<input type="number" min="1" max="100" id="vision" value="6"></label>
    ${button('tokenStats','Set on selected tokens')}
    ${button('fogRoom','Fog room')}${button('clearRoom','Reveal room')}
    <label><input type="checkbox" id="legend">Show symbol key</label>
    <button data-pen="placeKey">Place key</button>
    <label>Selected symbol name<input id="legendName" maxlength="40"></label>
    ${button('renameKey','Rename in key')}</details>
    <details id="chronicle"><summary>History & recovery</summary>
    <label>Revisit edit<select id="historyStep"></select></label>
    <label>Checkpoint name<input id="checkpointName" maxlength="80" placeholder="Before the flood"></label>
    ${button('checkpoint','Keep checkpoint')}
    <label>Saved scenes<select id="versions"></select></label>${button('restorePoint','Restore scene')}
    <small>Save map to keep named scenes in the journal. Undo history lasts until this editor closes.</small></details>
    <details id="sheets"><summary>Map layers</summary>
    <label><input id="soloLayer" type="checkbox">Solo active layer in editor</label>
    <select id="sheet" aria-label="Active map layer"></select>
    <label>New name<input id="sheetName" maxlength="60" placeholder="Optional"></label>
    ${button('newLayer','Add layer')}${button('renameLayer','Rename')}${button('assign','Move selection here')}
    <div id="sheetControls">
    <label>Blend<select id="layerBlend">${options(['normal','multiply','screen','overlay','darken','lighten'])}</select></label>
    ${button('cloneLayer','Duplicate layer')}
    ${button('lower','Lower layer')}${button('raise','Raise layer')}
    <label>Opacity<input type="range" min=".05" max="1" step=".05" id="sheetOpacity"></label>
    <label><input id="sheetHidden" type="checkbox">Hide from map and export</label>
    <label><input id="sheetLocked" type="checkbox">Lock layer</label>
    ${button('mergeBase','Merge into base')}</div>
    <small>Top layer first. Brush erasers affect this layer at the same detail level. Turn off adaptive scaling to keep a single detail level.</small></details>
    <details id="stamps"><summary>Stamp library</summary>
    <div id="stampShelf"></div>
    <div id="stampPresets" hidden></div>
    <label>Place<select id="placement">${options(['Single','Trail','Line','Brush','Area'],/Android/i.test(navigator.userAgent)?'Single':'Trail')}</select></label>
    <div class="atlas-pair">
    <label title="Distance between centres in stamp widths">Spacing<input id="spacing" type="number" value=".8" min=".1" max="20" step=".05"></label>
    <label title="Distance to either side of the stroke in stamp widths"><span id="spreadTitle">Spread</span><input id="spread" type="number" value="0" min="0" max="5" step=".05"></label>
    <label>Jitter %<input id="jitter" type="number" value="0" min="0" max="100"></label>
    <label>Size ± %<input id="sizeJitter" type="number" value="0" min="0" max="75"></label>
    <label>Angle °<input type="number" id="rotation" min="-360" max="360" value="0"></label>
    <label title="Keep the chosen angle even when jitter is enabled"><input id="upright" type="checkbox" checked>Keep upright</label>
    <label><input id="mix" type="checkbox">Mix family variants</label>
    <label><input id="stampShade" type="checkbox">Shadow</label></div>
    ${button('toggleTones','Colour & variation')}<div id="toneOptions" hidden>
    <div class="atlas-pair">
    <label>Hue °<input id="toneHue" min="-180" max="180" type="number" value="0"></label>
    <label>Saturation %<input id="toneSat" min="0" max="200" type="number" value="100"></label>
    <label>Brightness %<input id="toneBright" min="0" max="200" type="number" value="100"></label>
    <label>Contrast %<input id="toneContrast" min="0" max="200" type="number" value="100"></label></div>
    ${button('grade','Apply to selection')}${button('replaceArt','Replace selected artwork')}
    <label><input id="noOverlap" type="checkbox">Avoid nearby stamps</label>
    <label title="Interleave consecutive relief strokes on this layer"><input id="depth" type="checkbox" checked>Sort stamps by depth</label>
    <small>Choose an engraving, then add it to a mixed brush. Clear to return to a single stamp.</small>
    ${button('addMix','Add engraving')}${button('clearMix','Clear mix')}<output id="mixNames"></output>
    </div>
    <label>Import stamp<input type="file" id="symbol" accept="image/png,image/jpeg,image/webp"></label>
    <small>Trail follows your hand. Brush paints a band with smaller stamps at the edges. Line joins two points. Area fills a rectangle. Spacing below 1 overlaps marks.</small></details>
    <details><summary>Paper & grid</summary>
    <label>Grid style<select id="gridType">${options(['square','hex','isometric'])}</select></label>
    <label>Grid ink<input id="gridColor" type="color"></label>
    <label>Grid opacity<input id="gridOpacity" type="range" min="0" max="1" step=".01"></label>
    <label>Paper<input id="background" type="color"></label>${button('autoPaper','Automatic paper')}
    <label>Atmosphere<select id="effect">${options(['none','sepia','night','mono'])}</select></label></details>
    <details><summary>Mouse & keys</summary><small>Focus the canvas to use shortcuts. B brush · M land · F stamps · T text · V select · Esc cancel. W / S or Shift-wheel size · E / D opacity · comma / period or Ctrl-wheel rotate · H / J mirror selection. Ctrl + G groups, Ctrl + Shift + G ungroups. Right-click a stamp for actions. Ctrl + Z undo · Ctrl + Y redo · Delete removes the selection.</small></details>
    <details open><summary>Living atlas</summary>
    <label>Settlement style<select id="style">${options(['Citadel','Harbour','Village'])}</select></label>
    <label>Name & seed<input id="seed" value="${e(chart.seed??'Briar')}"></label>
    ${button('settle','Place settlement')}${button('inside','Add interior')}
    <small>Choose a tool, then tap the map. Zoom out to see the landmark again.</small>
    <div id="landmarks" class="atlas-tree"></div></details>
    <details open><summary>Map & scale</summary>
    <label>Name<input id="mapTitle" value="${e(row.title)}" maxlength="160"></label>
    <label>Level<select id="level">${options(levels,chart.level)}</select></label>
    <label>Child level<select id="childLevel">${options(levels,levels[Math.min(levels.length-1,levels.indexOf(chart.level)+1)])}</select></label>
    ${button('cropChild','Create child from selection')}
    <label>Parent<select id="parent">${choices(maps.filter(m=>!path(m).includes(row)),chart.parent)}</select></label>
    <label>One cell<input type="number" id="scale" min=".001" max="1000000" step="any"></label>
    <select aria-label="Units" id="unit">${options(['mi','ft','km','m'],chart.unit)}</select>
    <label>Columns<input type="number" id="cols" min="4" max="128"></label>
    <label>Rows<input type="number" id="rows" min="4" max="128"></label></details>
    <details open><summary>Cartographer</summary><select id="generator" aria-label="Generator">${options(generatorKinds)}</select>
    ${parameters}${button('generate','Generate')}${button('reroll','Reroll batch')}<small>Generate adds a batch. Reroll replaces the last batch of this type, including edits. Undo to restore.</small></details>
    <details open><summary>Pen & precision</summary>
      <label><input id="adaptive" type="checkbox" checked>Scale tools with zoom</label>
      <label><input id="curves" type="checkbox" checked>Smooth new paths</label>
      <label><input id="magnet" type="checkbox">Snap to nearby nodes</label>
      <label>Stroke width<input type="number" value="1" id="weight" min=".05" max="30" step=".05"></label>
      <label>Show new marks from zoom ×<input type="number" min="1" max="65536" id="minimum" placeholder="Auto"></label>
      <small>Use Nodes to drag a vertex. Select one to insert or delete a point.</small>
    </details>
    <details id="inspector"><summary>Selection</summary><div id="selection"></div>
    <div class="atlas-pair">${button('group','Group')}${button('ungroup','Ungroup')}${button('back','Lower')}${button('front','Raise')}${button('flipX','Mirror H')}${button('flipY','Mirror V')}</div>
    <label>Arrange<select id="arrangement">${options(arrangements)}</select></label>
    <div class="atlas-pair"><label>Gap<input type="number" min=".05" max="100" step=".1" value="2" id="arrayGap"></label><label>Copies<input type="number" min="1" max="100" value="6" id="copies"></label></div>
    ${button('arrange','Arrange selection')}
    <label>Typeface<select id="face">${options(['serif','sans-serif','monospace'])}</select></label>
    ${button('joinPaths','Join lines')}${button('styleSelection','Apply ink, font, shadow & opacity')}
    ${button('copy','Copy')}${button('paste','Paste')}${button('delete','Delete')}
    ${button('rotate','Rotate 15°')}${button('grow','Larger')}${button('shrink','Smaller')}</details>
    <details><summary>Campaign links</summary><div id="entityPanel"></div></details>
    <details><summary>Map tree</summary>
    <label>Campaign<select id="binding">${choices(records.filter(r=>r.kind==='Campaign'),chart.campaignId??records.find(r=>r.kind==='Campaign')?.id)}</select></label>
    <label>Copy branch to<select id="copyTo">${choices(records.filter(r=>r.kind==='Campaign'),chart.campaignId)}</select></label>
    ${button('duplicateBranch','Duplicate branch')}
    <small>Drag a saved map onto its new parent. Use Parent under Map & scale on touch screens.</small>
    <div id="locator"></div><div class="atlas-tree">${tree.map(a=>`<div style="padding-left:${Math.min(5,a.length-1)*.65}rem">${go(a.at(-1)!)}</div>`).join('')}</div></details>
    <details><summary>Layers & symbols</summary>${Object.keys(layers).map(k=>`<label><input type="checkbox" checked data-layer="${k}">${k}</label><label><input type="checkbox" data-lock="${k}">Lock ${k}</label>`).join('')}
    ${button('paint','Apply colour')}</details>
    <details id="travel"><summary>Travel estimate</summary><small>Draw with the ruler. Adjust the pace and multipliers for your table.</small>
    <label>Pace (mph)<input type="number" id="pace" min=".1" step=".1" value="3"></label>
    ${['Terrain','Mount','Weather'].map(k=>`<label>${k} ×<input id="${k}" type="number" step=".1" min=".1" value="1"></label>`).join('')}
    <label>Travel pace<select id="speed">${options(['Normal','Fast','Slow'])}</select></label>
    <output id="estimate"></output>
    <label>Journey event<input id="eventLog" maxlength="320"></label>
    ${button('travelLeg','Record route & move party')}
    <label>DM recap<textarea id="recap" readonly rows="5"></textarea></label></details>
    <details><summary>Export</summary><small>Public layers at current detail, full map. Fog is a DM reminder and will not obscure the exported map.</small>
    <small>Private archives include all hidden marks, notes and images.</small>
    <label><input id="includeStamps" type="checkbox">Bundle personal stamps matching the current filter</label>
    ${button('bundle','Save .grimoiremap')}<label>Open as a new map<input id="bundleFile" type="file" accept=".grimoiremap,.zip"></label>
    <label><input id="omitGrid" type="checkbox">Omit grid from export</label>
    <label><input id="alphaPaper" type="checkbox">Transparent paper · PNG, WebP or SVG</label>
    <label>Image width in pixels<input id="pixelWidth" type="number" min="1" max="8192" placeholder="Use scale"></label>
    <label>Image scale (up to 8K)<select id="density">${options(['1','2','4','8'])}</select></label><select id="format" aria-label="Export format">${options(['png','jpeg','webp','svg','pdf','print','dvtt','uvtt'])}</select>${button('export','Export')}</details>
    </div><div class="atlas-stage atlas-enter"></div></div><div class="atlas-status" role="status"></div>`
  const el=<T extends HTMLElement=HTMLInputElement>(key:string)=>root.querySelector<T>('#'+key)!
  const stage=root.querySelector<HTMLElement>('.atlas-stage')!
  const status=root.querySelector<HTMLElement>('.atlas-status')!
  const tool=el('tool')
  setupParameters(root)
  let dirty=false,image='',saving=false
  const selected=new Set<string>(),hidden=new Set<string>()
  const history=timeline(chart),registry=toolRegistry()
  const checkpoints:Checkpoint[]=Array.isArray(row.fields.checkpoints)?row.fields.checkpoints.slice():[]
  const campaignId=chart.campaignId??records.find(r=>r.kind==='Campaign')?.id
  const recovery=drafts((campaignId??'local')+'/'+(maps.length?row.id:'first'),()=>message('Draft storage unavailable. Use Save map.'))
  let pending:Draft|undefined
  stage.innerHTML='<svg xmlns="http://www.w3.org/2000/svg" class="atlas-overlay"></svg>'
  const canvas=surface(stage)
  const overview=navigatorMap(el('lookout'),(x,y)=>camera(x,y,zoom))
  let floorView=chart,scene:Chart=chart,revision=0
  const pickAt=(ev:MouseEvent)=>canvas.pick(rawPoint(ev.clientX,ev.clientY),s=>!unavailable(s)&&!locked.has(s.kind)&&!(s.dm&&locked.has('pin')))
  function seek(index:number){
    const previous=history.cursor
    chart=history.go(index)
    if(previous!==history.cursor){selected.clear();mark();paint()}
  }
  const chosen=()=>chart.shapes.filter(s=>selected.has(s.id))
  const message=(s:string)=>{status.textContent=(dirty?'Unsaved · ':'')+s}
  function mark(){
    dirty=true;host.dirty(true)
    if(!pending)recovery.put({title:el('mapTitle').value,chart,at:Date.now(),revision:row.revision})
  }
  let active=chart.sheets?.find(l=>l.name==='Drawing'&&!l.locked&&!l.hidden)?.id??''
  const sheet=(id=active)=>chart.sheets?.find(s=>s.id===id)
  const solo=el('soloLayer')
  const isolated=(s:Shape)=>solo.checked&&(s.layer??'')!==active
  const unavailable=(s:Shape)=>{const l=sheet(s.layer||'');return isolated(s)||(s.floor??0)!==(chart.floor??0)||l?.hidden||l?.locked}
  let refreshStack=()=>{}
  function sheetUI(){
    const current=sheet()
    if(!current)active=''
    refreshStack()
    el('sheet').innerHTML=[...chart.sheets??[]].reverse().map(l=>'<option value="'+e(l.id)+'">'+e(l.name)+'</option>').join('')+'<option value="">Base map</option>'
    el('sheet').value=active
    el('sheetControls').hidden=!current
    el('sheetName').value=''
    el('layerBlend').value=current?.blend??'normal'
    el('sheetOpacity').value=String(current?.opacity??1)
    el('sheetHidden').checked=!!current?.hidden
    el('sheetLocked').checked=!!current?.locked
  }
  function updateSheet(patch:Partial<import('./model.ts').Sheet>){
    selected.clear()
    change({sheets:chart.sheets?.map(l=>l.id===active?{...l,...patch}:l)})
  }
  const num=(id:string,min:number,max:number)=>{
    const raw=el(id).value,n=Number(raw)
    return raw!==''&&Number.isFinite(n)?Math.max(min,Math.min(max,n)):min
  }
  let asset='fir-01'
  const stamp=(k:string)=>k==='motif'||stampKinds.includes(k)||repeatable.includes(k)
  const brush=()=>brushes.includes(tool.value)
  const mix=new Set<string>()
  let paintingRelief=false
  const grading=()=>({hue:num('toneHue',-180,180),saturation:num('toneSat',0,200)/100,brightness:num('toneBright',0,200)/100,contrast:num('toneContrast',0,200)/100})
  function usePen(name:string){
    tool.value=name
    if(stamp(name)){
      const illustrated=name==='motif'&&asset.startsWith('relief-')
      if(illustrated!==paintingRelief){
        paintingRelief=illustrated
        el('spacing').value=illustrated?'.45':'.8'
        el('jitter').value=illustrated?'35':'0'
        el('sizeJitter').value=illustrated?'18':'0'
        el('mix').checked=illustrated
      }
    }
    if(brush())el<HTMLDetailsElement>('workshop').open=true
    el('penTip').textContent=brush()?'Drag or tap. Shift-wheel changes diameter. Erase removes paint. Land − cuts land.':stamp(name)?'Tap for one stamp or drag to paint a trail. Reduce spacing to overlap marks.':'Drag to draw or select. Shift-click extends a selection.'
    root.querySelectorAll<HTMLButtonElement>('[data-pen]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.pen===name)))
    stage.focus({preventScroll:true})
    highlight()
    message('Active tool · '+name)
  }
  const library=packs(el('packs'),png=>{image=png;usePen('custom')},message)
  const chooseStamp=palette(el('stampShelf'),(k,id)=>{if(id)asset=id;usePen(k)})
  let brushRadius='1.3',trailSpread='0',wide=false
  el('placement').addEventListener('change',()=>{
    const field=el('spread')
    if(wide)brushRadius=field.value
    else trailSpread=field.value
    wide=el('placement').value==='Brush'
    field.value=wide?brushRadius:trailSpread
    field.min=wide?'.1':'0'
    el('spreadTitle').textContent=wide?'Radius':'Spread'
  })
  stage.tabIndex=0
  stage.setAttribute('aria-label','Atlas canvas')
  function adjust(key:string,d:number){
    const select=tool.value==='select'&&selected.size
    if(key==='rotation'&&select)return edit(s=>({...s,angle:((s.angle||0)+d)%360}))
    if(key==='diameter'&&select)return edit(s=>({...s,size:Math.min(30,Math.max(.1,(s.size||1)+d))}))
    if(key==='alpha'&&select)return edit(s=>({...s,opacity:Math.min(1,Math.max(.01,(s.opacity??1)+d/100))}))
    const field=el(key)
    field.value=String(key==='rotation'?(+field.value+d)%360:Math.min(+field.max,Math.max(+field.min,Math.round((+field.value+d)*10)/10)))
    message(tool.value+' · '+key+' '+field.value)
  }
  function pick(id:string,remove=false){
    const item=chart.shapes.find(s=>s.id===id)
    const members=item?.group?chart.shapes.filter(s=>s.group===item.group&&!unavailable(s)&&!hidden.has(s.kind)&&!locked.has(s.kind)&&!(s.dm&&(hidden.has('pin')||locked.has('pin')))):[item]
    for(const s of members)if(s)remove?selected.delete(s.id):selected.add(s.id)
  }
  stage.oncontextmenu=ev=>{
    ev.preventDefault()
    const id=pickAt(ev)
    if(!id)return
    if(!selected.has(id)){selected.clear();pick(id)}
    usePen('select');inspect()
    el('inspector').scrollIntoView({block:'nearest'})
  }
  root.onkeydown=ev=>{
    if(ev.defaultPrevented)return
    if((ev.target as Element).closest('dialog,input,textarea,select,[contenteditable]')||saving)return
    const key=ev.key.toLowerCase(),ctrl=ev.ctrlKey||ev.metaKey
    if(key==='escape'){
      pointer=-1;pan=undefined;el('trace')?.remove();selected.clear();inspect();usePen('select');return
    }
    if(pointer!==-1||pan)return
    const action=(ctrl?{z:ev.shiftKey?'redo':'undo',y:'redo',c:'copy',v:'paste',g:ev.shiftKey?'ungroup':'group',s:'save'}:{delete:'delete',h:'flipX',j:'flipY'})[key]
    const penKey=({b:'paint',m:'coast',t:'label',v:'select'} as Record<string,string>)[key]
    if(action)run(action).catch(fail)
    else if(ctrl)return
    else if(penKey)usePen(penKey)
    else if(key==='f'){el<HTMLDetailsElement>('stamps').open=true;el('stampShelf').querySelector('input')!.focus()}
    else if(['w','s'].includes(key))adjust('diameter',(key==='w'?1:-1)*(ev.shiftKey?1:.1))
    else if(['e','d'].includes(key))adjust('alpha',(key==='e'?1:-1)*(ev.shiftKey?10:1))
    else if([',','.','<','>'].includes(key))adjust('rotation',('>.'.includes(key)?1:-1)*(ev.altKey?1:15))
    else return
    ev.preventDefault()
  }
  const refreshEntities=entities(el('entityPanel'),records,{chart:()=>chart,chosen,edit,add,center:()=>[cx,cy],show:r=>dirty?message("Save the map before opening a record."):host.show(r),message})
  if(chart.parent&&charts.has(chart.parent))parentLocator(el('locator'),charts.get(chart.parent)!,row.id)
  function inspect(){
    refreshEntities()
    const items=chosen(),s=items[0]
    el('selection').innerHTML=items.length===1?`<strong>${e(s.kind)}</strong>
      <label>Label<input id="caption" value="${e(s.label??'')}"></label>
      <label>Private note<textarea id="annotation">${e(s.note??'')}</textarea></label>
      <label><input id="private" type="checkbox" ${s.dm?'checked':''}>DM only</label>
      <label>Zoom into<select id="target">${choices(children,s.link)}</select></label>
      <label>Visible from ×<input type="number" min="1" max="65536" step="any" id="threshold" value="${s.reveal||1}"></label>
      ${s.until?button('focus','Enter detail'):button('develop','Build settlement here')+button('floor','Build interior here')}
      ${s.points.length>1?button('nodes','Edit nodes')+button('insert','Insert node')+button('splitPath','Split line')+button('removeNode','Delete node')+button('curve',s.smooth?'Straighten':'Smooth')+button('applyWidth','Apply stroke width'):''}
      ${button('journal','Pin journal')}${button('child','Link new child')}`:items.length+' selected'
    if(items.length){
      const panel=el<HTMLDetailsElement>('inspector')
      panel.open=true
    }
  }
  type Box=[number,number,number,number]
  let cx=chart.cols/2,cy=chart.rows/2,zoom=1
  const locked=new Set<string>()
  let indexed:Shape[]|undefined,query:ReturnType<typeof makeIndex>,cache:Box|undefined,previous='',background='',thresholds:number[]=[]
  const view=():Box=>[cx-chart.cols/(2*zoom),cy-chart.rows/(2*zoom),cx+chart.cols/(2*zoom),cy+chart.rows/(2*zoom)]
  const step=()=>2**-Math.max(0,Math.floor(Math.log2(zoom)))
  const pen=()=>el('adaptive').checked?step():1
  const nodeMode=()=>tool.value==='nodes'
  let activeNode=-1
  let gestures:ReturnType<typeof installInteractions>|undefined
  const typeOptions=()=>({bold:el('typeBold').checked,italic:el('typeItalic').checked,halo:el('typeHalo').checked,align:el('typeAlign').value as Shape['align']})
  let inkChanged=false
  el('ink').addEventListener('input',()=>{inkChanged=true})
  el('texture').addEventListener('change',()=>{inkChanged=true})
  function applyFinish(s:Shape){
    if(['land','biome','room'].includes(s.kind)){
      s.texture=el('texture').value;s.textureScale=num('textureScale',.1,10);s.textureAngle=num('textureAngle',-360,360)
    }
    if(inkChanged&&['land','biome','room','river','road','border','label','street','wall'].includes(s.kind))s.color=el('ink').value
  }
  function addPath(points:Point[],kind:string){
    if(locked.has(kind)||hidden.has(kind))return message('Show and unlock the layer first.')
    const path:Shape={id:uuid(),kind,points,weight:num('weight',.05,30),opacity:num('alpha',1,100)/100,
      smooth:el('curves').checked,detail:pen(),reveal:Math.max(1,Math.min(65536,+el('minimum').value||.25/pen())),dm:layers.Private.split(' ').includes(kind)}
    applyFinish(path)
    if(kind==='wall')path.wallStyle=el('masonry').value
    if(['road','river','street','rampart','border'].includes(kind)&&el('routeStyle').value!=='Default')path.routeStyle=el('routeStyle').value
    const bridges=el('bridges').checked&&['road','street'].includes(kind)?crossings(path,publicShapes(chart.shapes,chart.sheets).filter(m=>(m.floor??0)===(chart.floor??0)&&zoom>=(m.reveal||0)&&zoom<(m.until||Infinity))):[]
    add([path,...bridges])
  }
  function highlight(){
    canvas.highlight(selected)
    gestures?.refresh()
    stage.querySelector('#handles')?.remove()
    if(!nodeMode()||selected.size!==1)return
    const s=chosen()[0]
    if(!s||s.points.length<2)return
    const pts=worldPoints(s),r=chart.cols/zoom*8/Math.max(150,stage.querySelector("svg")!.getBoundingClientRect().width)
    stage.querySelector('svg')!.insertAdjacentHTML('beforeend','<g id="handles" stroke-width="'+r*.24+'"><polyline points="'+pts.join(' ')+'" fill="none" stroke="#1b7180" pointer-events="none"/>'+pts.map(([x,y],i)=>'<circle data-node="'+i+'" r="'+r+'" fill="'+(activeNode===i?'#e98b39':'#fff3c9')+'" stroke="#2b4856" cx="'+x+'" cy="'+y+'"/>').join('')+'</g>')
  }
  function frame(force=false){
    if(indexed!==floorView.shapes){
      indexed=floorView.shapes;query=makeIndex(indexed);cache=undefined
      thresholds=[...new Set(indexed.flatMap(s=>[s.reveal||0,s.until||Infinity]))].sort((a,b)=>a-b)
      background=indexed.some(s=>s.kind==='land'||s.kind==='coast')?'#98b6b0':indexed.some(s=>s.kind==='room'&&!s.site)?'#9c8565':'#e7d199'
    }
    const box=view(),w=chart.cols/zoom,h=chart.rows/zoom
    const pixels=Math.min(stage.clientWidth/w,stage.clientHeight/h)
    const key=[Math.floor(Math.log2(Math.max(.01,pixels))*4),chart.cols,chart.rows,chart.grid?step():0,thresholds.findIndex(z=>z>zoom),...hidden,'/',...locked].join('|')
    if(force||previous!==key||!cache||box[0]<cache[0]||box[1]<cache[1]||box[2]>cache[2]||box[3]>cache[3]){
      cache=[box[0]-w*.38,box[1]-h*.38,box[2]+w*.38,box[3]+h*.38]
      const shapes=query(cache,zoom).filter(s=>!isolated(s)&&!hidden.has(s.kind)&&!(hidden.has('pin')&&s.dm))
      scene={...chart,legend:false,shapes:simplifyView(shapes,pixels)}
      previous=key
    }
    const svg=stage.querySelector('svg')!
    svg.style.width='min(100cqw, '+(100*chart.cols/chart.rows)+'cqh)'
    svg.setAttribute('viewBox',[box[0],box[1],w,h].join(' '))
    svg.style.aspectRatio=chart.cols+'/'+chart.rows
    svg.style.cursor=tool.value==='pan'?'grab':'crosshair'
    if(svg.dataset.legend!==revision+'-'+key){
      svg.dataset.legend=revision+'-'+key
      svg.querySelector('.atlas-key')?.remove()
      if(chart.legend)svg.insertAdjacentHTML('beforeend','<g pointer-events="none" class="atlas-key">'+legendArt({...floorView,shapes:publicShapes(chart.shapes,chart.sheets).filter(s=>(s.floor??0)===(chart.floor??0)&&zoom>=(s.reveal??0)&&zoom<(s.until??Infinity))})+'</g>')
    }
    overview(floorView,box)
    canvas.draw(scene,box,chart.background||background,step(),revision+'|'+key,true)
    el('zoom').textContent=(zoom>=100?Math.round(zoom)+'×':Math.round(zoom*100)+'%')
    el('resolution').textContent='Grid · '+Number((chart.scale*step()).toPrecision(4))+' '+chart.unit
    if(nodeMode()&&stage.querySelector('#handles'))highlight()
  }
  let raf=0
  function camera(x:number,y:number,z:number,now=false){
    zoom=Math.max(1,Math.min(65536,z))
    const clamp=(n:number,size:number)=>Math.max(size/zoom/2,Math.min(size-size/zoom/2,n))
    cx=clamp(x,chart.cols);cy=clamp(y,chart.rows)
    if(now){cancelAnimationFrame(raf);raf=0;frame()}
    else if(!raf)raf=requestAnimationFrame(()=>{raf=0;frame()})
  }
  const rawPoint=(x:number,y:number):Point=>{
    const b=stage.querySelector('svg')!.getBoundingClientRect()
    return [cx+(x-b.left-b.width/2)*chart.cols/(zoom*b.width),cy+(y-b.top-b.height/2)*chart.rows/(zoom*b.height)]
  }
  function magnify(x:number,y:number,factor:number){
    const [u,v]=rawPoint(x,y),z=Math.min(65536,Math.max(1,zoom*factor))
    camera(u+(cx-u)*zoom/z,v+(cy-v)*zoom/z,z)
  }
  stage.onwheel=ev=>{
    ev.preventDefault()
    if(pointer!==-1)return
    if(ev.shiftKey)return adjust('diameter',ev.deltaY<0?.2:-.2)
    if(ev.ctrlKey)return adjust('rotation',(ev.deltaY<0?1:-1)*(ev.altKey?1:15))
    magnify(ev.clientX,ev.clientY,Math.exp(Math.max(-1,Math.min(1,-ev.deltaY*(ev.deltaMode?0.04:.0025)))))
  }
  function focus(s:Shape){
    const [x,y]=s.points[0]
    if(s.until)return camera(x,y,Math.min(65536,s.until*3.3),true)
    const b=bounds(s)
    camera((b[0]+b[2])/2,(b[1]+b[3])/2,Math.max(s.reveal||1,Math.min(chart.cols/(b[2]-b[0]),chart.rows/(b[3]-b[1]))*.7),true)
  }
  function paint(){
    for(const k of ['cols','rows','scale','level','unit','parent'] as const)el(k).value=String(chart[k]??'')
    sheetUI()
    el('binding').value=chart.campaignId??campaignId??''
    floorView=floorScene(chart,true)
    const levelsHere=(chart.floors??[0]).slice().sort((a,b)=>a-b)
    el('floor').innerHTML=options(levelsHere.map(String),String(chart.floor??0))
    el('destination').innerHTML=options(levelsHere.filter(n=>n!==(chart.floor??0)).map(String))
    el('ghost').value=String(chart.ghost??0)
    el('hideRoofs').checked=!!chart.hideRoofs
    revision++
    el('historyStep').innerHTML=history.labels().map((name,i)=>'<option value="'+i+'">'+i+' · '+e(name)+'</option>').join('')
    el('historyStep').value=String(history.cursor)
    el('versions').innerHTML=checkpoints.map((c,i)=>'<option value="'+i+'">'+e(c.name)+'</option>').reverse().join('')
    cache=undefined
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
    el('gridType').value=chart.gridType??'square'
    el('effect').value=chart.effect??'none'
    el('gridColor').value=chart.gridColor??'#392d29'
    el('gridOpacity').value=String(chart.gridOpacity??.44)
    camera(cx,cy,zoom,true)
    el('background').value=chart.background||background
    highlight();inspect()
    const sites=chart.shapes.filter(s=>s.until)
    el('landmarks').innerHTML=sites.map(s=>'<button data-site="'+e(s.id)+'">'+e(s.label||s.kind)+' · '+Math.round(s.until!*3.3)+'×</button>').join('')||'<small>Place a settlement or add detail to a selected mark.</small>'
    message(chart.level+' · '+chart.shapes.length+' marks · Wheel or pinch to zoom · Middle drag to pan · Fit to return')
  }
  function change(patch:Partial<Chart>,label?:string){
    const n=(patch.shapes?.length??chart.shapes.length)-chart.shapes.length
    const name=label??(n>0?'Place '+n+' · '+tool.value:n<0?'Remove '+(-n):patch.shapes?'Edit marks':Object.keys(patch).join(', '))
    chart=history.apply(patch,name);mark();paint()
  }
  function edit(fn:(s:Shape)=>Shape){
    if(selected.size)change({shapes:chart.shapes.map(s=>selected.has(s.id)?fn(s):s)})
  }
  function add(items:Shape[],selectAll=false,sortDepth=false){
    if(sheet()?.locked||sheet()?.hidden)return message('Choose a visible, unlocked layer.')
    items=items.map(s=>({...s,layer:active||undefined,floor:chart.floor??0}))
    selected.clear()
    if(items.length===1||selectAll)for(const item of items)selected.add(item.id)
    const rest=items.some(s=>s.kind==='party')?chart.shapes.filter(s=>s.kind!=='party'):chart.shapes
    change({shapes:sortDepth?stackRelief(rest,items):rest.concat(items)})
  }
  async function save(action:string){
    const title=el('mapTitle').value.trim()
    if(!title)throw Error('Name this map first.')
    let rows=records.slice(),destination=row.id,updated=chart
    if(index.has(row.id)&&chart.parent!==charts.get(row.id)?.parent)rows=reparent(records,row.id,chart.parent??'')
    const insert=(r:Row)=>{
      const i=rows.findIndex(x=>x.id===r.id)
      if(i<0)rows.push(r);else rows[i]=r
    }
    const selectedMark=chosen().length===1?chosen()[0]:undefined
    if(action==='new'&&!maps.length)action='save'
    const attach=(patch:Partial<Shape>)=>{
      if(selectedMark)updated={...updated,shapes:updated.shapes.map(s=>s===selectedMark?{...s,...patch}:s)}
    }
    let journal:Row|undefined
    if(action==='child'||action==='new'||action==='cropChild'){
      const child=action!=='new'
      const level=child?el('childLevel').value:levels[0]
      if(action==='cropChild'&&!selected.size)throw Error('Select a location or area to crop first.')
      const source=action==='cropChild'?childFromSelection(chart,chosen(),level,row.id):blank(level,child?row.id:undefined)
      source.campaignId=chart.campaignId??campaignId
      if(child&&chart.styleId)source.styleId=chart.styleId
      const next=entry('Atlas',child&&selectedMark?.label||'New '+level,'',{chart:source})
      insert(next);destination=next.id
      if(child&&selectedMark)attach({link:next.id})
      else if(action==='cropChild'){
        const points=chosen().map(s=>s.points[0])
        const center:Point=[0,0]
        for(const [x,y] of points){center[0]+=x/points.length;center[1]+=y/points.length}
        updated={...chart,shapes:chart.shapes.concat({id:uuid(),kind:'pin',dm:true,floor:chart.floor,points:[center],link:next.id,label:next.title})}
      }
    }
    if(action==='journal'&&selectedMark){
      journal=rows.find(r=>r.kind==='Pins'&&r.id===selectedMark.pinId)
      if(!journal){
        journal=entry('Pins',selectedMark.label||title+' · '+selectedMark.kind,selectedMark.note||'')
        insert(journal);attach({pinId:journal.id})
      }
    }
    const fields={...row.fields,chart:{...updated,campaignId:updated.campaignId??campaignId},checkpoints}
    const result=index.has(row.id)?revise(row,{title,fields}):{...row,title,fields}
    chartOf(result,maps)
    const changed=dirty||updated!==chart||!index.has(row.id)
    if(changed)insert(result)
    else if(rows.length===records.length){
      if(action==='notes')host.show(row)
      else if(journal)host.show(journal)
      else host.notify('Atlas saved')
      return
    }
    const marker=updated.shapes.find(s=>s.kind==='party')
    const campaign=rows.find(r=>r.kind==='Campaign'&&(!fields.chart.campaignId||r.id===fields.chart.campaignId))
    const prior=charts.get(row.id)?.shapes.find(s=>s.kind==='party')
    const moved=prior?.label!==marker?.label||JSON.stringify(prior?.points)!==JSON.stringify(marker?.points)
    if(marker&&(moved||title!==row.title&&campaign?.fields.partyMap===row.id)){
      const location=title+(marker.label?' · '+marker.label:'')
      const patch={...campaign?.fields,Location:location,partyMap:row.id}
      insert(campaign?revise(campaign,{fields:patch}):entry('Campaign','Campaign','',patch))
      for(const m of maps){
        const c=charts.get(m.id)
        if(m!==row&&(c?.campaignId??campaignId)===fields.chart.campaignId&&c?.shapes.some(s=>s.kind==='party'))insert(revise(m,{fields:{...m.fields,chart:{...c,shapes:c.shapes.filter(s=>s.kind!=='party')}}}))
      }
    }else if(prior&&!marker&&campaign?.fields.partyMap===row.id){
      insert(revise(campaign,{fields:{...campaign.fields,Location:'',partyMap:''}}))
    }
    saving=true;root.inert=true
    try{
      cameras.set(row.id,[cx,cy,zoom]);await host.save(rows,destination)
      await recovery.clear()
      if(action==='notes')host.show(result)
      if(journal)host.show(journal)
    }finally{root.inert=false;saving=false}
  }
  function navigate(key:string){
    if(dirty)return host.notify('Save or discard map edits first.')
    host.navigate(key)
  }
  const fail=(err:unknown)=>host.notify(String(err))
  function develop(center:Point,inside:boolean,base?:Shape){
    const seed=el('seed').value.trim()||'Briar'
    if(base?.until){focus(base);return}
    const size=base?(base.detail||1)*(base.size||1):pen()
    const detail=size/(inside?30:24)
    if(detail<.00002)return message('This is the finest detail level.')
    const until=Math.max((base?.reveal||1)*1.1,.24/detail)
    if(!base&&(sheet()?.locked||sheet()?.hidden))return message('Choose a visible, unlocked layer.')
    const anchor:Shape={floor:chart.floor??0,layer:base?base.layer:active||undefined,...(base||{id:uuid(),kind:inside?'roof':'city',points:[center],label:seed,detail:size,reveal:Math.max(1,.2/size)}),until}
    const items=inside?interior(seed):settlement(seed,el('style').value)
    const transform=(p:Point):Point=>[center[0]+p[0]*detail,center[1]+p[1]*detail]
    const children=items.map(s=>({...s,points:s.points.map(transform),id:uuid(),site:anchor.id,floor:anchor.floor,layer:anchor.layer,detail,reveal:until,dm:anchor.dm||s.dm}))
    const shapes=base?chart.shapes.map(s=>s===base?anchor:s):[...chart.shapes,anchor]
    selected.clear();tool.value='select';change({shapes:shapes.concat(children)})
    focus(anchor);message('Detail added · '+items.length+' editable marks. Zoom out for the overview.')
  }
  function family(){
    return descendants(chart.shapes,selected)
  }
  function move(dx:number,dy:number){
    const ids=family()
    if(chart.shapes.some(s=>ids.has(s.id)&&unavailable(s)))return message('Show and unlock all linked layers first.')
    change({shapes:chart.shapes.map(s=>ids.has(s.id)?{...s,points:s.points.map(([x,y])=>[x+dx,y+dy] as Point)}:s)})
  }
  function visitFloor(floor:number){
    selected.clear()
    change({floor,floors:[...new Set([...(chart.floors??[0]),floor])]},'Visit floor '+floor)
  }
  let roomRoll=0,nameRoll=0
  function build(kind:string,seed:string,replace=false,heights?:number[]){
    if(sheet()?.locked||sheet()?.hidden)return message('Choose a visible, unlocked layer.')
    const next=generatePatch(chart,kind,seed,k=>el(k).value,active||undefined,replace,heights)
    migrateChart({...chart,...next})
    selected.clear();change(next,'Generate '+kind)
  }
  async function run(key:string){
    switch(key){
      case 'wizard':
        if(dirty)return message('Save or discard this map before creating another.')
        return wizard(root,async (title,source)=>{
          const next=entry('Atlas',title,'',{chart:{...source,campaignId}})
          saving=true
          try{await host.save([...records,next],next.id)}finally{saving=false}
        })
      case 'renameLayer':if(active&&el('sheetName').value.trim())updateSheet({name:el('sheetName').value.trim()});return
      case 'above':return visitFloor(Math.max(...chart.floors??[0])+1)
      case 'below':return visitFloor(Math.min(...chart.floors??[0])-1)
      case 'swing':return edit(s=>s.kind==='door'?{...s,doorStyle:s.doorStyle??'Wood',open:!s.open}:s)
      case 'furnish':case 'rerollRoom':{
        const room=chosen()[0]
        if(selected.size!==1||room?.kind!=='room')return message('Select a single room to furnish.')
        const old=new Set(chart.shapes.filter(s=>s.site===room.id&&s.furnished).map(s=>s.id))
        if(chart.shapes.some(s=>s.site&&old.has(s.site)||old.has(s.id)&&(unavailable(s)||s.note||s.pinId||s.link)))return message('Keep existing linked or annotated furnishings. Use a new room.')
        roomRoll=key==='rerollRoom'?roomRoll+1:0
        const batch=furnish(room,el('themeRoom').value,el('seed').value+roomRoll)
        if(!batch.length)return message('Enlarge the room to fit furnishings.')
        return change({shapes:chart.shapes.filter(s=>!old.has(s.id)).concat(batch)},'Furnish '+el('themeRoom').value)
      }
      case 'present':return present(chart,zoom,chosen().find(s=>s.kind==='token'&&!s.dm))
      case 'tokenStats':return edit(s=>s.kind==='token'?{...s,initiative:num('initiative',-100,1000),radius:num('vision',1,100)}:s)
      case 'fogRoom':case 'clearRoom':{
        const room=chosen()[0]
        if(room?.kind!=='room')return message('Select a room first.')
        return add([{id:uuid(),kind:key==='fogRoom'?'fog':'reveal',points:room.points,angle:room.angle,size:room.size,detail:room.detail,dm:true,site:room.id}])
      }
      case 'renameKey':{
        const mark=chosen()[0]
        if(!mark)return message('Select a symbol first.')
        return change({legend:true,legendNames:{...chart.legendNames,[mark.asset??mark.kind]:el('legendName').value}})
      }
      case 'swatches':return change({styleId:chart.styleId&&chart.styleId!=='classic'?chart.styleId:'parchment',swatches:Object.fromEntries(['paper','ink','sea','land','grass'].map(k=>[k,el('sw-'+k).value]))})
      case 'resetSwatches':return change({swatches:undefined})
      case 'travelLeg':{
        const patch=recordLeg(chart,measured,+el('pace').value,+el('Terrain').value*+el('Mount').value*+el('Weather').value,el('eventLog').value)
        selected.clear();change(patch,'Record journey')
        measured=[];el('eventLog').value='';return
      }
      case 'newLayer':{
        const sheets=chart.sheets??[],name=el('sheetName').value.trim()
        active=uuid()
        if(el('soloLayer').checked)selected.clear()
        return change({sheets:[...sheets,{id:active,name:name||'Layer '+(sheets.length+1)}]})
      }
      case 'cloneLayer':{
        const layer=sheet()
        if(!layer)return
        const part=chart.shapes.filter(s=>s.layer===active&&s.kind!=='party')
        const ids=new Map(part.map(s=>[s.id,uuid()]))
        const groups=new Map(part.filter(s=>s.group).map(s=>[s.group,uuid()]))
        const visible=new Set(publicShapes(chart.shapes,chart.sheets))
        active=uuid()
        const copies=part.map(s=>({...s,layer:active,id:ids.get(s.id)!,group:groups.get(s.group),site:ids.get(s.site??''),dm:s.dm||!visible.has(s),link:undefined,pinId:undefined}))
        selected.clear()
        change({sheets:[...chart.sheets??[],{...layer,id:active,name:layer.name+' copy'}],shapes:[...chart.shapes,...copies]},'Duplicate layer')
        return
      }
      case 'assign':{
        if(sheet()?.locked||sheet()?.hidden)return message('Choose a visible, unlocked layer.')
        return edit(s=>({...s,layer:active||undefined}))
      }
      case 'raise':case 'lower':{
        const sheets=[...chart.sheets??[]],i=sheets.findIndex(s=>s.id===active),j=i+(key==='raise'?1:-1)
        if(i<0||!sheets[j])return
        ;[sheets[i],sheets[j]]=[sheets[j],sheets[i]]
        return change({sheets})
      }
      case 'mergeBase':{
        if(!active||sheet()?.locked||sheet()?.hidden)return message('Show and unlock the layer first.')
        const id=active
        active=''
        return change({sheets:chart.sheets?.filter(l=>l.id!==id),shapes:chart.shapes.map(s=>s.layer===id?{...s,layer:undefined}:s)})
      }
      case 'autoPaper':return change({background:undefined})
      case 'group':case 'ungroup':{
        if(key==='group'&&selected.size<2)return message('Select two or more marks.')
        const group=key==='group'?uuid():undefined
        return edit(s=>({...s,group}))
      }
      case 'front':case 'back':{
        if(!selected.size)return
        const rest=chart.shapes.filter(s=>!selected.has(s.id))
        return change({shapes:key==='front'?rest.concat(chosen()):chosen().concat(rest)})
      }
      case 'flipX':case 'flipY':return edit(s=>s.points.length===1?{...s,[key]:!s[key]}:s)
      case 'arrange':{
        if(!selected.size)return message('Select marks to arrange.')
        const marks=chosen()
        if(marks.some(s=>s.site||s.until||s.kind==='party'))return message('Arrange independent marks only.')
        const result=arrange(marks,el('arrangement').value,num('arrayGap',.05,100)*step(),Math.round(num('copies',1,100)))
        const replacements=new Map(result.map(s=>[s.id,s]))
        const shapes=chart.shapes.map(s=>replacements.get(s.id)??s)
        const extras=result.filter(s=>!selected.has(s.id))
        for(const s of extras)selected.add(s.id)
        return change({shapes:shapes.concat(extras)},el('arrangement').value)
      }
      case 'finishPath':return edit(s=>s.kind==='label'?{...s,...typeOptions(),tracking:num('tracking',-.1,1),outline:el('outline').value}:
        {...s,routeStyle:el('routeStyle').value==='Default'?undefined:el('routeStyle').value})
      case 'styleSelection':return edit(s=>({...s,color:el('ink').value,font:el('face').value,opacity:num('alpha',1,100)/100,shadow:el('stampShade').checked}))
      case 'duplicateBranch':{
        if(dirty||!index.has(row.id))return message('Save the current map before duplicating.')
        const copies=duplicateTree(records,row.id,el('copyTo').value||chart.campaignId)
        if(copies.length)await host.save(records.concat(copies),copies[0].id)
        return
      }
      case 'cropChild':case 'save':case 'notes':case 'child':case 'new':case 'journal':return save(key)
      case 'discard':await recovery.clear();host.dirty(false);host.navigate(row.id);return
      case 'undo':case 'redo':return seek(history.cursor+(key==='undo'?-1:1))
      case 'checkpoint':{
        const name=el('checkpointName').value.trim()
        if(!name)return message('Name the scene first.')
        checkpoints.push({name,chart,at:Date.now()});el('checkpointName').value=''
        mark();paint();message('Checkpoint recorded. Save map to keep it.');return
      }
      case 'restorePoint':case 'resume':{
        const source=key==='resume'?pending:checkpoints[+el('versions').value]
        if(!source)return message('No scene available.')
        const next=migrateChart(source.chart)
        if(key==='resume'&&pending){
          el('mapTitle').value=pending.title;pending=undefined;el('recovery').hidden=true
        }
        selected.clear()
        const reset=Object.fromEntries(Object.keys(chart).map(k=>[k,undefined]))
        change({...reset,...next},'Restore scene');return
      }
      case 'forget':pending=undefined;el('recovery').hidden=true;await recovery.clear();if(dirty)mark();return
      case 'bundle':{
        const url=URL.createObjectURL(await pack(chart,el("includeStamps").checked?library.selection():undefined))
        const link=document.createElement('a');link.download='atlas.grimoiremap';link.href=url
        link.click();setTimeout(()=>URL.revokeObjectURL(url),30000);return
      }
      case 'fit':return camera(chart.cols/2,chart.rows/2,1,true)
      case 'in':case 'out':return camera(cx,cy,zoom*(key==='in'?1.5:1/1.5),true)
      case 'expand':root.classList.toggle('atlas-wide');return
      case 'focus':if(chosen()[0])focus(chosen()[0]);else message('Select a mark first.');return
      case 'settle':case 'inside':tool.value=key==='inside'?'building':'settlement';message('Tap the map to place '+tool.value+'.');return
      case 'develop':case 'floor':{
        const s=chosen()[0]
        if(s&&s.points.length===1)return develop(s.points[0],key==='floor',s)
        return message('Choose a single symbol for this action.')
      }
      case 'splitPath':{
        const a=chosen()[0]
        if(selected.size!==1||!['road','river','wall','border','rampart','corridor'].includes(a.kind)||activeNode<=0||activeNode>=a.points.length-1)
          return message('Choose a middle node on a line.')
        const pts=worldPoints(a),n=activeNode
        activeNode=-1
        const part={...a,size:1,angle:0}
        const second={...part,id:uuid(),points:pts.slice(n),note:undefined,label:undefined,link:undefined,pinId:undefined,entityId:undefined}
        return change({shapes:chart.shapes.flatMap(s=>s===a?[{...part,points:pts.slice(0,n+1)},second]:s)},'Split line')
      }
      case 'joinPaths':{
        const lines=chosen(),shapes=connectPaths(chart,lines)
        selected.delete(lines[1].id);activeNode=-1
        return change({shapes},'Join lines')
      }
      case 'toggleTones':el('toneOptions').hidden=!el('toneOptions').hidden;return
      case 'grade':return edit(s=>({...s,...grading()}))
      case 'addMix':case 'clearMix':
        if(key==='clearMix')mix.clear()
        else if(tool.value==='motif')mix.add(asset)
        else return message('Choose a numbered engraving in the stamp library.')
        el('mixNames').textContent=[...mix].join(' · ')
        return
      case 'replaceArt':
        if(tool.value!=='motif'&&!stampKinds.includes(tool.value))return message('Choose a stamp in the library first.')
        return edit(s=>s.kind==='motif'||stampKinds.includes(s.kind)?
          {...s,kind:tool.value,asset:tool.value==='motif'?asset:undefined,assetVersion:1}:s)
      case 'curve':return edit(s=>({...s,smooth:!s.smooth}))
      case 'applyWidth':return edit(s=>({...s,weight:Math.max(.05,Math.min(30,+el('weight').value||1))}))
      case 'nodes':tool.value='nodes';activeNode=-1;highlight();return
      case 'insert':case 'removeNode':{
        const s=chosen()[0]
        if(!s||activeNode<0||!s.points[activeNode])return message('Select a node first.')
        const points=[...s.points],i=Math.min(activeNode,points.length-2)
        if(key==='insert'){
          const [x,y]=points[i],[u,v]=points[i+1]
          points.splice(i+1,0,[(x+u)/2,(y+v)/2]);activeNode=i+1
        }else if(points.length>2){points.splice(activeNode,1);activeNode=-1}
        else return message('Keep at least two nodes.')
        return edit(s=>({...s,points}))
      }
      case 'generate':case 'reroll':case 'rebuild':{
        if(key==='reroll')el('seed').value=el('seed').value.replace(/ · (\d+)$/,'')+' · '+(Number(el('seed').value.match(/ · (\d+)$/)?.[1]??0)+1)
        if(key==='rebuild'&&!chart.elevation)return message('Generate a world first.')
        return build(el('generator').value,el('seed').value,key!=='generate',key==='rebuild'?chart.elevation:undefined)
      }
      case 'rollName':el('nameResult').value=fantasyName(el('seed').value+(++nameRoll),el('culture').value,el('nameType').value);return
      case 'nameMark':if(el('nameResult').value)edit(s=>({...s,label:el('nameResult').value}));return
      case 'cities':return change({shapes:chart.shapes.map(s=>s.kind==='city'&&!s.label&&!unavailable(s)?{...s,label:fantasyName(el('seed').value+s.id,el('culture').value,'City')}:s)},'Label cities')
      case 'realmChildren':{
        if(dirty||!index.has(row.id))return message('Save this realm before creating linked maps.')
        const children:Row[]=[]
        const shapes=chart.shapes.map(s=>{
          if(s.kind!=='city'||s.link||unavailable(s))return s
          const next=entry('Atlas',s.label||'New city','',{chart:{...blank('City',row.id),campaignId,styleId:chart.styleId}})
          children.push(next)
          return {...s,link:next.id}
        })
        if(!children.length)return message('All city marks are linked, or no cities are present.')
        const parent=revise(row,{fields:{...row.fields,chart:{...chart,shapes}}})
        return host.save(records.map(r=>r.id===row.id?parent:r).concat(children),row.id)
      }
      case 'export':return download(floorScene({...chart,grid:chart.grid&&!el('omitGrid').checked,shapes:publicShapes(chart.shapes,chart.sheets).filter(s=>zoom>=(s.reveal||0)&&zoom<(s.until||Infinity))},false),el('format').value,+el('density').value,el('alphaPaper').checked,+el('pixelWidth').value)
      case 'copy':{const ids=family(),visible=new Set(publicShapes(chart.shapes,chart.sheets))
        clipboard=chart.shapes.filter(s=>ids.has(s.id)&&s.kind!=='party').map(s=>visible.has(s)?s:{...s,dm:true})
        message(clipboard.length+' copied');return}
      case 'paste':{
        const ids=new Map(clipboard.map(s=>[s.id,uuid()]))
        const groups=new Map(clipboard.filter(s=>s.group).map(s=>[s.group,uuid()]))
        if(clipboard.length)add(clipboard.map(s=>({...s,id:ids.get(s.id)!,group:groups.get(s.group),site:ids.get(s.site||''),pinId:undefined,link:undefined,points:s.points.map(([x,y])=>[x+step(),y+step()] as Point)})),true)
        return
      }
      case 'delete':{
        const ids=family()
    if(chart.shapes.some(s=>ids.has(s.id)&&unavailable(s)))return message('Show and unlock all linked layers first.')
        if(ids.size>selected.size&&!confirm('Delete this landmark and all its detail?'))return
        const shapes=chart.shapes.filter(s=>!ids.has(s.id));selected.clear();change({shapes});return
      }
      case 'rotate':return edit(s=>({...s,angle:((s.angle||0)+15)%360}))
      case 'grow':case 'shrink':return edit(s=>({...s,size:Math.min(20,Math.max(.1,(s.size||1)*(key==='grow'?1.25:.8)))}))
      case 'paint':return edit(s=>({...s,color:el('ink').value}))
    }
  }
  root.ondragstart=ev=>{
    const from=(ev.target as HTMLElement).closest<HTMLElement>('[data-chart]')?.dataset.chart
    if(from)ev.dataTransfer?.setData('application/x-atlas-map',from)
  }
  root.ondragover=ev=>{if((ev.target as HTMLElement).closest('[data-chart]'))ev.preventDefault()}
  root.ondrop=ev=>{
    ev.preventDefault()
    const to=(ev.target as HTMLElement).closest<HTMLElement>('[data-chart]')?.dataset.chart
    const from=ev.dataTransfer?.getData('application/x-atlas-map')
    if(!from||!to||!index.has(from)||!index.has(to)||from===to||saving)return
    if(dirty)return message('Save the map before moving a branch.')
    try{const rows=reparent(records,from,to);host.save(rows,row.id).catch(fail)}catch(error){fail(error)}
  }
  root.onclick=ev=>{
    const b=(ev.target as Element).closest('button')
    if(!b||saving)return
    if(b.dataset.pen){usePen(b.dataset.pen);return}
    if(b.dataset.site){const s=chart.shapes.find(s=>s.id===b.dataset.site);if(s)focus(s);return}
    if(b.dataset.chart)navigate(b.dataset.chart)
    if(b.dataset.map)run(b.dataset.map).catch(fail)
  }
  root.oninput=ev=>{
    if((ev.target as HTMLElement).id==='mapTitle'){
      mark();message('Editing map name')
      root.querySelectorAll('[data-chart][aria-current]').forEach(n=>n.textContent=el('mapTitle').value)
    }
  }
  let measured:Point[]=[]
  function estimate(){
    if(!['pace','Terrain','Mount','Weather'].every(k=>+el(k).value>0))return message('Use positive speeds and multipliers.')
    const {distance,hours,area,days}=distanceLog(measured,chart,+el('pace').value,+el('Terrain').value*+el('Mount').value*+el('Weather').value)
    const text=Number.isFinite(hours)&&hours>=0?`${distance.toFixed(2)} ${chart.unit} · ${(hours*60).toFixed(1)} min (${hours.toFixed(2)} h) · ${days.toFixed(2)} days · ${area.toFixed(2)} ${chart.unit}²`:'Enter positive speeds.'
    el('estimate').textContent=text;message(text)
  }
  async function importSymbol(file:File){
    if(!['image/png','image/jpeg','image/webp'].includes(file.type)||file.size>4000000)throw Error('Choose a PNG, JPEG or WebP under 4 MB.')
    const bitmap=await createImageBitmap(file)
    const canvas=document.createElement('canvas')
    canvas.width=canvas.height=128
    canvas.getContext('2d')!.drawImage(bitmap,0,0,128,128);bitmap.close()
    image=canvas.toDataURL();tool.value='custom';highlight();message('Tap to place your symbol.')
  }
  root.onchange=ev=>{
    const field=ev.target as HTMLInputElement,k=field.id,v=field.value
    if(field.dataset.lock){
      for(const name of layers[field.dataset.lock as keyof typeof layers].split(' '))field.checked?locked.add(name):locked.delete(name)
      selected.clear();paint();return
    }
    if(field.dataset.layer){
      for(const name of layers[field.dataset.layer as keyof typeof layers].split(' '))field.checked?hidden.delete(name):hidden.add(name)
      selected.clear();paint();return
    }
    switch(k){
      case 'historyStep':return seek(+v)
      case 'heightFile':{
        const file=field.files?.[0],source=chart;field.value=''
        if(file)heightImage(file,chart).then(heights=>{
          if(chart===source&&root.isConnected)build('World',el('seed').value,true,heights)
        }).catch(fail)
        return
      }
      case 'bundleFile':{
        const file=field.files?.[0];field.value=''
        if(!file)return
        if(dirty)return message('Save or discard this map before importing.')
        saving=true;root.inert=true
        unpack(file,async raw=>{
          if(confirm('Also import bundled stamps into your personal library? Matching artwork will use the bundled tags.'))await library.importPack(raw)
        }).then(next=>{
          const imported=entry('Atlas',file.name.replace(/\.[^.]+$/,'')||'Imported map','',{chart:{
            ...next,campaignId,parent:undefined,shapes:next.shapes.map(s=>({...s,link:undefined,pinId:undefined,entityId:undefined}))
          }})
          return host.save([...records,imported],imported.id)
        }).catch(fail).finally(()=>{saving=false;root.inert=false})
        return
      }
      case 'sheet':active=v;if(!el('soloLayer').checked){sheetUI();return}
      case 'soloLayer':selected.clear();paint();return
      case 'layerBlend':return updateSheet({blend:v})
      case 'sheetOpacity':return updateSheet({opacity:+v})
      case 'sheetHidden':return updateSheet({hidden:field.checked})
      case 'sheetLocked':return updateSheet({locked:field.checked})
      case 'floor':return visitFloor(+v)
      case 'ghost':return change({ghost:+v})
      case 'hideRoofs':selected.clear();return change({hideRoofs:field.checked})
      case 'frame':case 'mapHeading':return change({[k]:v})
      case 'compass':case 'scaleBar':return change({[k]:field.checked})
      case 'rose':return change({rose:+v-1,compass:true})
      case 'speed':el('pace').value=v==='Fast'?'4':v==='Slow'?'2':'3';estimate();return
      case 'legend':return change({legend:field.checked})
      case 'ambient':return change({ambient:v})
      case 'ambientAmount':return change({ambient:el('ambient').value,ambientAmount:+v})
      case 'weatherOpacity':case 'grain':case 'vignette':return change({[k]:+v})
      case 'weatherArt':return change({weather:v})
      case 'styleId':return change({styleId:v})
      case 'ocean':return change({ocean:field.checked})
      case 'gridType':return change({gridType:v as Chart['gridType'],grid:true})
      case 'gridOpacity':return change({gridOpacity:+v,grid:true})
      case 'gridColor':return change({gridColor:v,grid:true})
      case 'background':return change({background:v})
      case 'effect':return change({effect:v as Chart['effect']})
      case 'tool':
        usePen(v)
        if(v==='ruler')el<HTMLDetailsElement>('travel').open=true
        message('select pan'.split(' ').includes(v)?'Drag to '+v:'Tap for symbols, drag for shapes and paths.');break
      case 'level':{const {scale,unit}=blank(v);change({level:v,scale,unit});break}
      case 'unit':change({unit:v});break
      case 'binding':return change({campaignId:v||campaignId})
      case 'parent':change({parent:v||undefined});break
      case 'cols':case 'rows':case 'scale':if(v&&field.validity.valid)change({[k]:+v,...(k==='scale'?{}:{elevation:undefined})});else paint();break
      case 'grid':change({grid:field.checked});break
      case 'caption':edit(s=>({...s,label:v}));break
      case 'annotation':edit(s=>({...s,note:v}));break
      case 'private':edit(s=>({...s,dm:field.checked}));break
      case 'threshold':if(v&&field.validity.valid)edit(s=>({...s,reveal:+v}));break
      case 'target':edit(s=>({...s,link:v||undefined}));break
      case 'symbol':if(field.files?.[0])importSymbol(field.files[0]).catch(fail);break
      case 'Terrain':case 'Mount':case 'Weather':case 'pace':estimate()
    }
  }
  function outline(kind:string,[a,b]:Point,[x,y]:Point):Point[]{
    if(kind==='rectangle')return [[a,b],[x,b],[x,y],[a,y],[a,b]]
    const rx=(x-a)/2,ry=kind==='circle'?Math.sign(y-b||1)*Math.abs(rx):(y-b)/2
    return Array.from({length:49},(_,i)=>[a+rx+rx*Math.cos(i*Math.PI/24),b+ry+ry*Math.sin(i*Math.PI/24)] as Point)
  }
  const primitive=(kind:string)=>['rectangle','circle','ellipse'].includes(kind)
  let trace:Point[]=[],hit='',pointer=-1
  const point=(ev:PointerEvent):Point=>{
    const [x,y]=rawPoint(ev.clientX,ev.clientY)
    if(ev.ctrlKey)return [x,y]
    if(['window','door','wall'].includes(tool.value)&&el('snap').checked){
      const joined=smartJoin([x,y],floorView,.35*step())
      if(joined[0]!==x||joined[1]!==y)return joined
    }
    if(el('magnet').checked){
      let best=chart.cols/zoom/80,target:Point|undefined
      for(const s of query([x-best,y-best,x+best,y+best],zoom)){
        if(unavailable(s)||hidden.has(s.kind)||selected.has(s.id))continue
        for(const p of worldPoints(s)){
          const d=Math.hypot(x-p[0],y-p[1])
          if(d<best){best=d;target=p}
        }
      }
      if(target)return target
    }
    // Hidden grid lines must not force stamps onto one-cell stair steps.
    if(brush()||stamp(tool.value)&&(!chart.grid||!el('snap').checked))return [x,y]
    if(chart.grid&&el('snap').checked&&chart.gridType&&chart.gridType!=='square'){
      const h=step(),w=h*(chart.gridType==='hex'?Math.sqrt(3):2)
      const near=(offset:number):Point=>[(Math.round(x/w-offset)+offset)*w,(Math.round(y/h-offset)+offset)*h]
      const a=near(0),b=near(.5)
      return Math.hypot(a[0]-x,a[1]-y)<Math.hypot(b[0]-x,b[1]-y)?a:b
    }
    const grid=el('snap').checked?step():step()/1000
    return [Math.round(x/grid)*grid,Math.round(y/grid)*grid]
  }
  let pan:{id:number,x:number,y:number}|undefined,dragNode=-1
  const touches=new Map<number,Point>()
  let pinch=0,pressure=1,samples=0,space=false
  let center:Point=[0,0],twist=0
  const midpoint=(a:Point,b:Point):Point=>[(a[0]+b[0])/2,(a[1]+b[1])/2]
  const angle=(a:Point,b:Point)=>Math.atan2(b[1]-a[1],b[0]-a[0])
  function sample(ev:PointerEvent){
    if(ev.pointerType==='pen'&&ev.pressure>0&&brush()&&el('pressure').checked){
      pressure+=(.3+.7*ev.pressure-pressure)/++samples
    }
  }
  stage.onkeydown=ev=>{if(ev.code==='Space'){space=true;ev.preventDefault()}}
  stage.onkeyup=ev=>{if(ev.code==='Space')space=false}
  stage.onblur=()=>{space=false}
  const span=()=>{const [a,b]=[...touches.values()];return Math.hypot(a[0]-b[0],a[1]-b[1])}
  function stampBatch(mark:Shape,makeId:()=>string){
    const mode=el('placement').value,spacing=num('spacing',.1,20)
    const {kind,detail=1,size=1}=mark
    const width=detail*size,cap=kind==='custom'?32:500
    const band=mode==='Brush'?swath(trace,spacing*width,num('spread',.1,5)*width,cap):undefined
    const points=band?.points??distribute(trace,mode,spacing*width,cap)
    let variants:string[]=[]
    if(kind==='motif'&&(mix.size||el('mix').checked)){
      const current=catalogue.find(c=>c.id===asset)
      variants=mix.size?[...mix]:catalogue.filter(c=>c.family===current?.family&&c.category===current?.category).map(c=>c.id)
    }
    const batch=scatter(mark,points,num('jitter',0,100)/100,el('seed').value+kind+String(trace[0]),makeId,{
      spacing,variants,upright:el('upright').checked,sizeJitter:num('sizeJitter',0,75)/100,
      spread:mode==='Area'||band?0:num('spread',0,5),scales:band?.scales
    })
    if(el('depth').checked)batch.sort((a,b)=>depthOf(a)-depthOf(b))
    if(!el('noOverlap').checked)return batch
    const kept:Shape[]=[]
    for(const item of batch){
      const [x,y]=item.points[0],r=detail*(item.size??1)*.45
      const close=(m:Shape)=>stamp(m.kind)&&Math.hypot(m.points[0][0]-x,m.points[0][1]-y)<r+(m.detail??1)*(m.size??1)*.45
      if(!kept.some(close)&&!query([x-r,y-r,x+r,y+r],zoom).some(close))kept.push(item)
    }
    return kept
  }
  let updateStamps:()=>void
  function startStampPreview(){
    const target=document.createElementNS('http://www.w3.org/2000/svg','g')
    target.id='trace';target.setAttribute('pointer-events','none')
    stage.querySelector('svg')!.append(target)
    const draw=previewStamps(target)
    let pending=false
    updateStamps=()=>{
      if(pending)return
      pending=true
      requestAnimationFrame(()=>{
        pending=false
        if(!target.isConnected)return
        const kind=tool.value
        draw(stampBatch({id:'',kind,points:[],detail:pen(),size:num('diameter',.1,30),angle:num('rotation',-360,360),
          opacity:num('alpha',1,100)/100,asset:kind==='motif'?asset:undefined,image:kind==='custom'?image:undefined},()=>''))
      })
    }
    updateStamps()
  }
  stage.onpointerdown=ev=>{
    if(ev.button>1)return
    stage.focus({preventScroll:true})
    stage.setPointerCapture(ev.pointerId)
    if(ev.pointerType==='touch'){
      touches.set(ev.pointerId,[ev.clientX,ev.clientY])
      if(touches.size>=2){pointer=-1;pan=undefined;pinch=span();const [a,b]=[...touches.values()];center=midpoint(a,b);twist=angle(a,b);el('trace')?.remove();return}
    }
    if(space||tool.value==='pan'||ev.button===1||ev.altKey){
      pan={id:ev.pointerId,x:ev.clientX,y:ev.clientY};return
    }
    if(pointer!==-1||!(ev.target as Element).closest('svg'))return
    dragNode=Number((ev.target as SVGElement).dataset.node??-1)
    hit=pickAt(ev)||''
    pressure=1;samples=0;sample(ev)
    pointer=ev.pointerId;trace=[point(ev)]
    if(stamp(tool.value))return startStampPreview()
    const preview=document.createElementNS('http://www.w3.org/2000/svg','polyline')
    preview.setAttribute('id','trace');preview.setAttribute('fill','none')
    preview.setAttribute('stroke','#9c351a');preview.setAttribute('stroke-width',String(.1/zoom))
    if(brush()){
      preview.setAttribute('stroke-linecap',el('squareBrush').checked?'square':'round')
      preview.setAttribute('stroke-linejoin',el('squareBrush').checked?'bevel':'round')
      preview.setAttribute('stroke',el('ink').value)
      preview.setAttribute('stroke-width',String(num('diameter',.1,30)*pen()))
      preview.setAttribute('opacity','.65')
    }
    preview.setAttribute('pointer-events','none')
    stage.querySelector('svg')!.append(preview)
  }
  stage.onpointermove=ev=>{
    if(touches.has(ev.pointerId)){
      touches.set(ev.pointerId,[ev.clientX,ev.clientY])
      if(touches.size>=2){
        const [a,b]=[...touches.values()],next=span()
        if(pinch&&next){
          const mid=midpoint(a,b),[x,y]=rawPoint(...center),[u,v]=rawPoint(...mid)
          camera(cx+x-u,cy+y-v,zoom)
          magnify(...mid,next/pinch)
          center=mid
          if(stamp(tool.value)){
            const turn=angle(a,b)-twist
            if(Math.abs(turn)>.08){adjust('rotation',Math.round(Math.atan2(Math.sin(turn),Math.cos(turn))*180/Math.PI));twist=angle(a,b)}
          }
        }
        pinch=next;return
      }
    }
    if(pan?.id===ev.pointerId){
      const [x,y]=rawPoint(pan.x,pan.y),[u,v]=rawPoint(ev.clientX,ev.clientY)
      camera(cx+x-u,cy+y-v,zoom);pan.x=ev.clientX;pan.y=ev.clientY;return
    }
    if(ev.pointerId!==pointer)return
    const p=point(ev),last=trace.at(-1)!
    if(stamp(tool.value)&&el('trace')?.tagName==='g'){
      const mode=el('placement').value
      if(mode==='Single')return
      if(mode==='Trail'||mode==='Brush'){
        for(const sample of ev.getCoalescedEvents?.()??[]){
          if(sample.clientX===ev.clientX&&sample.clientY===ev.clientY)continue
          const a=point(sample),b=trace.at(-1)!
          if(a[0]!==b[0]||a[1]!==b[1])trace.push(a)
        }
        trace.push(p)
      }else trace[1]=p
      updateStamps()
      return
    }
    if(Math.hypot(p[0]-last[0],p[1]-last[1])<.08/zoom)return
    if(dragNode>=0){
      const handle=stage.querySelector('[data-node="'+dragNode+'"]')
      handle?.setAttribute('cx',String(p[0]));handle?.setAttribute('cy',String(p[1]))
    }
    sample(ev)
    if(samples)el('trace')?.setAttribute('stroke-width',String(num('diameter',.1,30)*pen()*pressure))
    trace.push(p)
    const [a,b]=trace[0],[x,y]=p
    const box=tool.value==='select'&&!hit
    el('trace')?.setAttribute('points',primitive(tool.value)?outline(tool.value,trace[0],p).join(' '):box?[[a,b],[x,b],[x,y],[a,y],[a,b]].join(' '):trace.join(' '))
  }
  stage.onpointercancel=ev=>{touches.delete(ev.pointerId);pan=undefined;pointer=-1;el('trace')?.remove();highlight()}
  stage.onpointerup=ev=>{
    touches.delete(ev.pointerId)
    if(pan?.id===ev.pointerId){pan=undefined;return}
    if(pointer!==ev.pointerId)return
    pointer=-1;el('trace')?.remove()
    const kind=tool.value,p=trace[0],q=point(ev),dx=q[0]-p[0],dy=q[1]-p[1]
    if(String(q)!==String(trace.at(-1)))trace.push(q)
    if(locked.has(kind)||hidden.has(kind))return message('Show and unlock this layer before drawing.')
    const finish={
      color:el('ink').value,texture:el('texture').value,textureScale:num('textureScale',.1,10),textureAngle:num('textureAngle',-360,360),
      gradient:el('useGradient').checked?el('gradient').value:undefined,hardness:num('hardness',0,1),scatter:num('scatter',0,1),
      opacity:num('alpha',1,100)/100*num('flow',.05,1)
    }
    if(primitive(kind)){
      if(!dx||(!dy&&kind!=='circle'))return message('Drag to set the shape bounds.')
      if(locked.has('biome')||hidden.has('biome'))return message('Unlock and show Landscape first.')
      return add([{id:uuid(),kind:'biome',points:outline(kind,p,q).slice(0,-1),detail:pen(),...finish}])
    }
    if(kind==='placeKey')return change({legend:true,legendPoint:p})
    if(kind==='raiseLand'||kind==='lowerLand'){
      try{build('World',el('seed').value,true,relief(chart,trace,num('diameter',1,30),kind==='raiseLand'?1:-1))}catch(error){fail(error)}
      return
    }
    if(kind==='fill'||kind==='smooth'){
      const id=canvas.pick(rawPoint(ev.clientX,ev.clientY),s=>!unavailable(s)&&!locked.has(s.kind)&&!(s.dm&&locked.has('pin'))&&
        (['land','room','paint','coast','biome'].includes(s.kind)||kind==='smooth'&&['river','road','street'].includes(s.kind)))
      if(!id)return message('Choose a painted area, land polygon or room.')
      selected.clear();selected.add(id)
      return edit(s=>{
        if(kind==='fill')return {...s,...finish}
        if(brushes.includes(s.kind))return {...s,hardness:Math.max(0,(s.hardness??1)-.2)}
        if(s.kind==='room')return s
        return {...s,smooth:true,points:s.points.map(([x,y],i,a)=>i===0||i===a.length-1?[x,y]:[(2*x+a[i-1][0]+a[i+1][0])/4,(2*y+a[i-1][1]+a[i+1][1])/4] as Point)}
      })
    }
    if(kind==='Forests'||kind==='Mountains'){
      const d=pen(),marks=grove(chart,trace,kind,num('diameter',.1,30)*d,num('spacing',.2,20)*d,d,el('seed').value)
      if(!marks.length)return message('No room for more stamps. Try a wider brush.')
      return add(marks.map(s=>({...s,assetVersion:1,reveal:Math.max(1,.25/d)})))
    }
    if(kind==='stairLink'){
      if(!el('destination').value)return message('Add another floor first.')
      if(sheet()?.locked||sheet()?.hidden)return message('Choose a visible, unlocked layer.')
      const pair=stairsPair(p,chart.floor??0,+el('destination').value,pen()).map(s=>({...s,layer:active||undefined}))
      selected.clear();usePen('select')
      return change({shapes:chart.shapes.concat(pair)},'Link stairs')
    }
    if(kind==='cavern'){
      if(trace.length<3)return message('Trace an enclosed cave.')
      return add([{kind:'cave',id:uuid(),detail:pen(),points:trace,wallStyle:el('masonry').value,...finish}])
    }
    if(kind==='lake'){
      if(trace.length<3)return message('Outline the shore of your lake.')
      return add([{id:uuid(),kind:'biome',points:simplify(trace,.035/zoom),smooth:true,detail:pen(),...finish,color:'#388997',gradient:'#a4d6c6'}])
    }
    if(kind==='settlement')return develop(p,false)
    if(kind==='building'){
      const base=chart.shapes.find(s=>s.id===hit&&s.points.length===1&&
        ['house','roof','tower','temple','stall','ship','shrine','ruin','gate','custom','windmill','lighthouse','castle','tavern','motif'].includes(s.kind))
      return develop(base?.points[0]??p,true,base)
    }
    if(nodeMode()){
      if(dragNode>=0&&selected.size===1){
        activeNode=dragNode
        if(!dx&&!dy){highlight();return}
        return edit(s=>{
          const pts=worldPoints(s);pts[dragNode]=q
          return {...s,points:pts,size:1,angle:0}
        })
      }
      selected.clear();activeNode=-1;if(hit)selected.add(hit);highlight();inspect();return
    }
    if(kind==='select'){
      const group=ev.shiftKey||el('multi').checked
      const mark=chart.shapes.find(s=>s.id===hit)
      if(mark?.destinationFloor!==undefined&&!group&&!dx&&!dy)return visitFloor(mark.destinationFloor)
      if(mark?.link&&!group&&!dx&&!dy&&children.some(m=>m.id===mark.link))return navigate(mark.link)
      if(!group&&!selected.has(hit))selected.clear()
      if(hit){
        pick(hit,group&&selected.has(hit)&&!dx&&!dy)
        if(dx||dy)return move(dx,dy)
      }else if(dx||dy){
        const box:Box=[Math.min(p[0],q[0]),Math.min(p[1],q[1]),Math.max(p[0],q[0]),Math.max(p[1],q[1])]
        for(const s of query(box,zoom)){
          const [a,b]=s.points[0]
          if(!unavailable(s)&&a>=box[0]&&a<=box[2]&&b>=box[1]&&b<=box[3]&&!locked.has(s.kind)&&!hidden.has(s.kind)&&!(s.dm&&(locked.has('pin')||hidden.has('pin')))&&!['cutout','erase'].includes(s.kind)){
            if(!s.group)selected.add(s.id);else if(!selected.has(s.id))pick(s.id)
          }
        }
      }
      highlight();inspect();return
    }
    if(kind==='ruler'){measured=trace.length>2&&!el('snap').checked?trace:[p,q];estimate();return}
    if(kind==='custom'&&!image)return message('Import a symbol in Stamp library first.')
    const gesture=registry.get(kind)?.gesture
    const free=gesture==='stroke',two=gesture==='drag'
    if((free||two)&&kind!=='label'&&trace.length===1)return message('Drag across the map to draw.')
    const points=free?simplify(trace,.05/zoom):two?[p,q]:[p]
    const detail=pen(),reveal=Math.max(1,Math.min(65536,+el('minimum').value||.25/detail))
    const s:Shape={id:uuid(),kind,points,detail,reveal,weight:Math.max(.05,Math.min(30,+el('weight').value||1)),smooth:free&&el('curves').checked,dm:layers.Private.split(' ').includes(kind)}
    applyFinish(s)
    s.opacity=num('alpha',1,100)/100
    if(brushes.includes(kind)){
      return add([{...s,points:simplify(trace,.025/zoom),square:el('squareBrush').checked,weight:Math.max(.1,num('diameter',.1,30)*pressure),...finish,opacity:finish.opacity*pressure}])
    }
    if(kind==='wall')s.wallStyle=el('masonry').value
    if(kind==='room'){s.texture=finish.texture;s.textureScale=finish.textureScale;s.textureAngle=finish.textureAngle}
    if(kind==='light'){s.color=el('lightColor').value;s.radius=num('radius',.1,40);s.intensity=num('intensity',0,1);s.lightType=el('lightType').value}
    if(kind==='door'){s.doorStyle=el('gateStyle').value;s.dm=['Secret','Trapped'].includes(s.doorStyle)}
    if(kind==='window')s.angle=num('rotation',-360,360)
    if(kind==='motif'){s.asset=asset;s.assetVersion=1}
    if(['road','river','street','rampart','border'].includes(kind)&&el('routeStyle').value!=='Default')s.routeStyle=el('routeStyle').value
    if(kind==='label'){
      Object.assign(s,typeOptions())
      s.label=el('inscription').value||'Place'
      const factor=[1,1.3,1.8,2.4,2.8][el<HTMLSelectElement>('typeScale').selectedIndex]
      s.size=num('diameter',.1,30)*(points.length===1?factor:1)
      s.angle=num('rotation',-360,360);s.tracking=num('tracking',-.1,1);s.outline=el('outline').value
    }
    if(stamp(kind)){
      s.size=num('diameter',.1,30);s.angle=num('rotation',-360,360);s.shadow=el('stampShade').checked
      if(kind==='custom')s.image=image
      const kept=stampBatch({...s,...grading()},uuid)
      if(!kept.length)return message('No room here. Reduce the size or disable collision avoidance.')
      add(kept,false,el('depth').checked)
      if(kept.length>1)message(kept.length+' stamps placed · Undo removes this batch')
      return
    }
    const extras=kind==='street'?houses(points.map(([x,y])=>[x/detail,y/detail])).map(h=>({...h,kind:'roof',detail,reveal,points:h.points.map(([x,y])=>[x*detail,y*detail] as Point)})).filter(h=>h.points.every(([x,y])=>x>=0&&y>=0&&x<=chart.cols&&y<=chart.rows)):[]
    const bridges=el('bridges').checked&&['road','street'].includes(kind)?crossings(s,publicShapes(chart.shapes,chart.sheets).filter(m=>(m.floor??0)===(chart.floor??0)&&zoom>=(m.reveal||0)&&zoom<(m.until||Infinity))):[]
    add([s,...extras,...bridges])
  }
  if(matchMedia('(max-width: 700px)').matches)root.querySelectorAll('details').forEach(d=>d.open=false)
  if(!/Android/i.test(navigator.userAgent))refreshStack=organize(root,()=>chart,()=>active,id=>{active=id;sheetUI()},
    sheets=>change({sheets},'Reorder layers'),(s,extend)=>{
      if(!extend)selected.clear()
      pick(s.id,extend&&selected.has(s.id));focus(s);highlight();inspect()
    },s=>!!unavailable(s)||hidden.has(s.kind)||locked.has(s.kind)||!!s.dm&&(hidden.has('pin')||locked.has('pin')))
  const last=cameras.get(row.id);if(last)[cx,cy,zoom]=last
  paint()
  installLayout(root)
  const stack=root.querySelector('[data-objects]')?.closest('details')
  if(stack)el('sheets').after(stack)
  installCommands(root,()=>chart.shapes.filter(s=>s.label&&!unavailable(s)&&!hidden.has(s.kind)).map(s=>({
    label:'Find · '+s.label,
    run:()=>{selected.clear();pick(s.id);focus(s);highlight();inspect()}
  })))
  if(!/Android/i.test(navigator.userAgent)){
    enhanceWorkspace(root,rawPoint,()=>selected.size,()=>dirty)
    gestures=installInteractions({addPath,root,stage,tool,point,rawPoint,pickAt,chosen,selected,step,pen,stamp,brush,pick,usePen,move,run,fail,edit,inspect,highlight,adjust,message,
      chart:()=>chart,asset:()=>asset,image:()=>image,busy:()=>saving||pointer!==-1||!!pan,canPaste:()=>!!clipboard.length,
      setAsset:chooseStamp,panBy:(dx,dy)=>camera(cx+dx,cy+dy,zoom)})
  }
  recovery.load().then(draft=>{
    if(!draft||dirty||!root.isConnected)return
    pending=draft;el('recovery').hidden=false
    el('recovery').querySelector('span')!.textContent='Local draft · '+new Date(draft.at).toLocaleString()+(draft.revision!==row.revision?' · Based on an older revision. Review before saving.':'')
  }).catch(()=>message('Draft recovery unavailable.'))
  if(row.fields.lines&&!row.fields.chart)message('Legacy overlay · marks are private. Unsupported symbols use pins. Original data retained.')
}
