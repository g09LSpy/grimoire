import {button,options} from './markup.ts'

const layerHelp='Top layer first. Brush erasers affect this layer at the same detail level. Turn off adaptive scaling to keep a'+
  ' single detail level.'
const placementHelp='Trail follows your hand. Brush paints a band with smaller stamps at the edges. Line joins two points. Area '+
  'fills a rectangle. Spacing below 1 overlaps marks.'
const keyHelp='Focus the canvas to use shortcuts. B brush · M land · F stamps · T text · V select · Esc cancel. W / S or '+
  'Shift-wheel size · E / D opacity · comma / period or Ctrl-wheel rotate · H / J mirror selection. Ctrl + G '+
  'groups, Ctrl + Shift + G ungroups. Right-click a stamp for actions. Ctrl + Z undo · Ctrl + Y redo · Delete '+
  'removes the selection.'

const tablePanels=()=>`<details><summary>Table & legend</summary>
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
    <small>Save map to keep named scenes in the journal. Undo history lasts until this editor closes.</small></details>`

const layerPanel=()=>`<details id="sheets"><summary>Map layers</summary>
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
    <label><input id="sheetFree" type="checkbox">Stack by hand. “To front” always means on top</label>
    <label><input id="sheetPrivate" type="checkbox">Only for the DM. Players and exports never see this layer</label>
    <label><input id="sheetLocked" type="checkbox">Lock layer</label>
    ${button('mergeBase','Merge into base')}</div>
    <small>${layerHelp}</small></details>`

const stampPanel=()=>`<details id="stamps"><summary>Stamp library</summary>
    <div id="stampShelf"></div>
    <div id="stampPresets" hidden></div>
    <label>Place<select id="placement">${options(['Single','Trail','Line','Brush','Area'],'Trail')}</select></label>
    <div class="atlas-pair">
    <label title="Distance between centres in stamp widths">Spacing<input
      id="spacing" type="number" value=".8" min=".1" max="20" step=".05"></label>
    <label title="Distance to either side of the stroke in stamp widths"><span id="spreadTitle">Spread</span><input
      id="spread" type="number" value="0" min="0" max="5" step=".05"></label>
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
    <label title="Interleave consecutive relief strokes on this layer"><input
      id="depth" type="checkbox" checked>Sort stamps by depth</label>
    <small>Choose an engraving, then add it to a mixed brush. Clear to return to a single stamp.</small>
    ${button('addMix','Add engraving')}${button('clearMix','Clear mix')}<output id="mixNames"></output>
    </div>
    <label>Use a picture of my own<input type="file" id="symbol" accept="image/png,image/jpeg,image/webp"></label>
    <small>${placementHelp}</small></details>`

const paperPanels=()=>`<details><summary>Paper & grid</summary>
    <label>Grid style<select id="gridType">${options(['square','hex','isometric'])}</select></label>
    <label>Grid ink<input id="gridColor" type="color"></label>
    <label>Grid opacity<input id="gridOpacity" type="range" min="0" max="1" step=".01"></label>
    <label>Paper<input id="background" type="color"></label>${button('autoPaper','Automatic paper')}
    <label>Atmosphere<select id="effect">${options(['none','sepia','night','mono'])}</select></label></details>
    <details><summary>Mouse & keys</summary><small>${keyHelp}</small></details>`

export const libraryPanels=()=>[tablePanels(),layerPanel(),stampPanel(),paperPanels()].join('\n    ')
