# Validation and delivery limits

## Phase 1
- The development workspace has Node 24, no npm executable, no cached Tauri dependency and no package registry DNS. GitHub did not report a run on the preceding push. No native binary or device FPS result is claimed.
- The visual fixture captures the generated map through an offline SVG rasterizer. It does not show the interactive WebView. Playwright coverage is in tests/maps.browser.mjs and requires the normal development environment.
- Canvas tiles cache rasterized vector scenes. Edits invalidate the full scene cache. Per-layer dirty rectangles, a shared stamp atlas and bitmap terrain source tiles remain open.
- Portable archives store PNGs separately by hash. In the live vault images still use the compatible embedded format. No cross-device transport is configured. See the conflict policy in ARCHITECTURE.md.
- Recovery is a debounced IndexedDB draft. It cannot cover changes made within the last half-second of a crash. Checkpoints are persisted with Save map.

## Phase 2

The sea uses stylized depth. Geometric region fill does not flood connected raster pixels. Noise blending, height fields and on-device preview checks remain.

## Phase 3

The catalogue counts distinct generated variants across 12 families. Complete font packs, curve fitting, more cultures and user packs remain.

## Phase 4

The optional 3D preview, furniture occlusion and guaranteed door clearance remain open. Reroll or move props if a doorway is blocked.

## Phase 5

Cropping clips path control points. Creature tokens use available record size or a manual override. Automatic cross-device transport is outstanding.

## Phase 6

Continent height generation is a stylized model. Dungeon CR entries are prompts for DM review, not party-balanced encounters. Elevation grids are stored as scene arrays, and heightmap import needs a live device check.

## Phase 7

Styles share vector geometry. Weather is static. Pack import is local. Table preview runs inside the editor. Device and installer checks remain open.

## Phase 8

Native builds, live browser interactions, device performance, backup and sync across devices and visual approval remain unverified. Node mock canvas median cold preparation was 6.9 ms at 1,500 marks and 22.1 ms at 5,000. Cached pan p95 was 0.04 ms in both runs excluding image decoding, GPU work and display. Screens are synthetic SVG rasterizations, not application captures. Full commercial feature and artwork parity remains open.
