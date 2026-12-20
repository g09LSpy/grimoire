# Windows map studio comparison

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
