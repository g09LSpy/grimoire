import {escape as e} from '../../../core/journal.ts'
import {doorStyles,wallStyles} from '../dungeon.ts'
import {themes} from '../furnish.ts'
import {frames,routes} from '../linework.ts'
import {styleNames,weatherNames} from '../styles.ts'
import {grounds} from '../painted.ts'
import {brand} from '../pictures.ts'
import {textures} from '../terrain.ts'
import {tips} from '../tips.ts'
import {button,options,pens} from './markup.ts'

const drawingPens=[
  ['select','Select'],['coast','Land +'],['cutout','Land −'],['paint','Brush'],['erase','Erase'],['label','Text'],
  ['road','Road'],['river','River'],['room','Room'],['fill','Fill'],['lake','Lake'],['smooth','Soften'],
  ['Forests','Grove'],['Mountains','Range']
]
const dungeonPens=[['room','Room'],['wall','Wall'],['cavern','Cave'],['door','Door'],['window','Window'],['light','Light']]
const editions=Object.entries(styleNames).map(([id,name])=>'<option value="'+id+'">'+e(name)+'</option>').join('')
const finishes=[
  ['ambientAmount','Tint strength'],['weatherOpacity','Weather opacity'],['vignette','Style lighting'],['grain','Paper grain']
].map(([key,title])=>'<label>'+title+'<input id="'+key+'" type="range" min="0" max="1" step=".05"></label>').join('')
const swatches=[
  ['paper','#ecd4a2'],['ink','#493022'],['sea','#97aba0'],['land','#e2c38b'],['grass','#acaa62']
].map(([key,value])=>'<label>'+key+'<input type="color" id="sw-'+key+'" value="'+value+'"></label>').join('')

// Values of painted grounds carry the brand. editor/edits.ts turns them into the fields that are saved.
const textureOptions='<optgroup label="Painted">'+Object.entries(grounds).map(([id,g])=>`<option value="${brand+id}">${g.title}</option>`).join('')+
  '</optgroup><optgroup label="My pictures" id="ownGrounds"></optgroup><optgroup label="Drawn">'+options(textures,'Plain')+'</optgroup>'
const tipOptions=tips.map(t=>`<option value="${t.id}">${t.name}</option>`).join('')

const overview=()=>`<details open><summary>Overview</summary><div id="lookout"></div>
    <label>Map style<select id="styleId">${editions}</select></label>
    <label>Weather<select id="weatherArt">${options(weatherNames)}</select></label>
    <details><summary>Lighting & finish</summary>
    <label>Ambient tint<input id="ambient" type="color"></label>
    ${finishes}
    <small>Style lighting and paper grain apply to styled maps. Choose an edition above.</small></details>
    <details><summary>My palette</summary>
    ${swatches}
    ${button('swatches','Save on map')}${button('resetSwatches','Reset colours')}</details>
    <label><input id="ocean" type="checkbox">Shaded sea</label>
    <label title="Draws all land on this map with the painted coast. Turn it off and the map looks as before."><input id="coastline" type="checkbox">Painted coast on all land</label></details>`

const drawingDesk=()=>`<details id="workshop" open><summary>Drawing desk</summary>
    <div class="atlas-kit">${pens(drawingPens)}</div>
    <div class="atlas-pair">
    <label>Size<input type="number" id="diameter" min=".1" max="30" step=".1" value="1"><input type="range" id="diameterSlide" min="0" max="100" step=".5" aria-label="Size slider"></label>
    <label>Roughness<input type="range" id="coastRough" min="0" max="1" step=".05" value=".6" title="How ragged the edge of the Coast brush is"></label>
    <label>Opacity %<input type="number" id="alpha" min="1" max="100" value="100"></label>
    <label>Ink<input id="ink" type="color" value="#809961"></label>
    <label>Texture<select id="texture">${textureOptions}</select></label>
    <label>Brush<select id="tip">${tipOptions}</select></label></div>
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
    <label>Anchor<select id="typeAlign"><option value="middle">Centre</option><option value="start">Left</option><option
      value="end">Right</option></select></label></div>
    <label>Letter spacing<input type="number" id="tracking" value="0" min="-.1" max="1" step=".025"></label>
    <label>Outline<input type="color" id="outline" value="#f6e8be"></label>
    ${button('finishPath','Restyle selection')}</details>`

const dungeonDesk=()=>`<details><summary>Border & compass</summary>
    <label>Frame<select id="frame">${options(frames)}</select></label>
    <label>Cartouche<input id="mapHeading" maxlength="80"></label>
    <label><input type="checkbox" id="compass">Compass rose</label>
    <label>Rose design<select id="rose">${options(Array.from({length:20},(_,i)=>String(i+1)))}</select></label>
    <label><input type="checkbox" id="scaleBar">Scale bar</label></details>
    <details id="keep"><summary>Dungeon & floors</summary>
    <div class="atlas-kit">${pens(dungeonPens)}</div>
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
    <div id="packs"></div>`

export const drawingPanels=()=>[overview(),drawingDesk(),dungeonDesk()].join('\n    ')
