# Windows map studio comparison

## Regional landscape tools in 0.6.0

The [Map Effects tree guide](https://www.mapeffects.co/tutorials/forest-trees-top-down) informed the use of overlapping crowns and size variation. The [Fantastic Maps mountain tutorial](https://www.fantasticmaps.com/2013/05/quick-mountain-tutorial/) informed branching ridges and directional shading. The [stamp controls](https://feedback.inkarnate.com/help/articles/2431733-stamp-tool) and [paint controls](https://feedback.inkarnate.com/help/articles/4018103-brush-tool) informed family mixing, stroke density, edge softness and layering. All new drawings and patterns are original.

The regional shelf has 240 variants in 30 families. Nature offers 12 paint surfaces with five edge treatments. Tests in `relief.test.mjs` and `relief.browser.mjs` cover diagonal placement, spacing, curved bands, taper, depth order, preview counts, undo, SVG output and reloading the editable valley. Stamps remain individually editable. Very long strokes thin out to respect the placement cap.

## 0.17.0

| Feature | Before | Now | Check | Remaining gap |
|---|---|---|---|---|
| Land brush | even edge, each stroke its own rim | ragged coast with roughness, one coastline, light, ripples, textured land and sea | shore.test.mjs, coast.browser.mjs | land inside an imported picture is not recognised |

## 0.16.0

| Feature | Before | Now | Check | Remaining gap |
|---|---|---|---|---|
| Stamps | drawn in code from line and fill | 198 painted stamps in front of the drawn ones | art.test.mjs, brushes.browser.mjs | fewer painted kinds than a paid library |
| Paint | round and square | twelve tips with live preview | map-pictures.test.mjs, brushes.browser.mjs | no blending of two textures in one stroke |
| Custom art | 256 px stamps | 512 px stamps and repeating grounds, carried by the map | map-pictures.test.mjs, brushes.browser.mjs | none known |
| Workspace | editor in the page, separate studio | one canvas-first editor on desktop and phone | studio.browser.mjs, brushes.browser.mjs | real phone |

## Previous comparison

Baseline f9efd86. Sources refer to [audit](INKARNATE-AUDIT.md) unless linked. Status describes tested scope only. Grimoire-specific targets are marked brief.

| Feature | Reference behaviour | Evidence | 0.4.0 | Improvement | Status | Check | Remaining gap |
|---|---|---|---|---|---|---|---|
| Workspace | Tool context, separate organization panels | Editor overview | two long docks | centralize active controls | desktop studio | studio.browser.mjs at three widths | visual review |
| Navigation | pointer zoom, pan, contextual tools | Controls guide | middle, Space, Alt, focus and wheel | secondary actions and previews | desktop gestures | studio.browser.mjs | modifier coverage |
| Rendering | interactive at scale | brief | tiled SVG raster, whole cache invalidated | local dirty tiles | 1 of 15 rerasterized | graphics.browser.mjs 5k and 20k | WebView measurements |
| Land | mask add and subtract, shore effects | Land tool | per-sheet coast strokes | richer shores | estuaries and relief | paint then cut | connected flood and depth |
| Paint | texture library, blend brushes | Brush tool | dropdown and patterned fills | preview swatches and presets | square and round presets | stroke, undo, reload | custom texture blending |
| Stamps | catalogue, variants, transforms | Stamp tool | generated variants, trail, area | curated silhouettes, mixed sets, grading | partial | place and replace | 2,500 distinct illustrations unverified |
| Shapes | click control points | Line and shape | freehand and node drag | precision creation and splitting | click paths, rectangles, ellipses and circles tested | edit nodes | cubic handles |
| Labels | styled labels on paths | brief | three font families, tracking, outlines | typesetting controls | alignment, weight, italic, glow | export and reopen | font library, collision layout |
| Layers | organization panel | Editor overview | named sheets and flat groups | search, solo and reorder | search, solo and reorder | hidden and locked marks | nested masks |
| Creation | choose style before drawing | creation guide | starter settings on existing scene | separate wizard and preview | 24 setups and ten demos | scenes.browser.mjs, offline reload | illustration depth |
| Dungeons | scatter, lighting, room drawing | [Dungeondraft](https://dungeondraft.net/) and [Dungeon Scrawl](https://www.dungeonscrawl.com/) | floors, doors, walls, furnishing | tactical templates | five demos and three castle floors | visit stairs | precise occlusion |
| Finishing | stack filters and lighting | [site](https://inkarnate.com/) | weather, glow, single effect | independent controls | tint, grain, vignette and weather opacity | compare export | arbitrary stacks |
| Recovery | offline editable archive | brief | IndexedDB drafts, checkpoints, ZIP | protect saved hierarchy | partial | migration, restore | crash window before debounce |
| Export | selectable image output | brief | raster and SVG, private filtering | preserve public filtering | grid toggle, alpha and width | atlas-edits.browser.mjs | 32 MP limit |
| Release | updater discovery | brief | v0.4.0 preview | verify installer via Actions | pending | digest and Vault | native validation |
