import {layers} from '../model.ts'
import {lineage,type Atlas} from './atlas.ts'
import {drawingPanels} from './drawingPanels.ts'
import {libraryPanels} from './libraryPanels.ts'
import {mapPanels} from './mapPanels.ts'
import {android,button,mapButton,options} from './markup.ts'

const extraTools=['select','pan','nodes','ruler','settlement','building','fill','lake','smooth','Forests','Mountains','cavern',
  'stairLink','raiseLand','lowerLand','placeKey']
const shapeTools=['rectangle','ellipse','circle']
const camera=()=>button('out','−')+'<output id="zoom">100%</output>'+button('in','+')+button('fit','Fit')+
  button('focus','Zoom to selection')+button('expand','Full canvas')+'<small id="resolution"></small>'

export const template=(atlas:Atlas)=>
  `<div class="atlas-bar">${lineage(atlas,atlas.row).map(r=>mapButton(atlas,r)).join(' › ')}
    ${android()?button('new','New world'):button('wizard','New map')}${button('child','New child')}${button('notes','Map notes')}
    ${button('present','Table preview')}<button class="primary" data-map="save">Save map</button>${button('discard','Discard')}</div>
    <div class="atlas-bar"><select id="tool" aria-label="Drawing tool">${options(android()?extraTools:[...extraTools,...shapeTools])}
    ${Object.entries(layers).map(([k,v])=>`<optgroup label="${k}">${options(v.split(' '))}</optgroup>`).join('')}</select>
    ${button('undo','Undo')}${button('redo','Redo')}${camera()}
    <label><input id="grid" type="checkbox">Grid</label><label><input id="snap" type="checkbox" checked>Snap</label>
    <label><input id="multi" type="checkbox">Multi-select</label></div>
    <div id="recovery" hidden><span></span>${button('resume','Recover draft')}${button('forget','Forget draft')}</div>
    <div class="atlas-layout"><div class="atlas-tools">
    ${drawingPanels()}
    ${libraryPanels()}
    ${mapPanels(atlas)}
    </div><div class="atlas-stage atlas-enter"></div></div><div class="atlas-status" role="status"></div>`
