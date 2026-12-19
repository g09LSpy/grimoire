# Grimoire

## 0.3.1 · Living atlas
- Add interior now attaches rooms to the building you tap and hides its exterior while inside.
- In Maps, choose Citadel, Harbour or Village and Place settlement. Tap the map, then use Fit or zoom into named sites. Select a roof to build an interior on the same canvas.
- Zoom with the wheel or pinch. Pan with middle drag, Alt-drag or Pan. Edit path nodes, lock layers and adjust zoom visibility, snapping, spline smoothing and stroke weight.
- Added viewport culling, 20 new symbols and inherited privacy for generated sites. Older linked maps retain their separate navigation.

## 0.3.0 · Company ledger
- Open Characters for guided creation, quick rolls with locks or manual entry. Track PCs, NPCs and pre-gens in the same journal.
- Arrange scores, spend points, filter the spellbook, advance levels and review automatic statistics. Check prerequisites, special features and custom effects manually.
- Print a sheet without the private journal. Character JSON includes private fields. Use full vault packs to keep note history and attachments.

## 0.2.0 · Windows updates
- In Vault, check GitHub for newer Windows releases or opt into checks on launch. Checks include previews and send no journal data.
- Confirm to download and verify the x64 installer against GitHub’s SHA-256 digest. Grimoire closes when setup starts. Portable users can switch to the installed edition this way.
- For future previews, bump package.json and Cargo.toml together. A successful main build publishes the version once. Never replace an existing release.

## Phase 1 · Linked atlas
- Added linked maps, editable seeded terrain, settlements and keyed dungeons. Mark the party, measure travel and keep private layers and pin journals.
- Save explicitly to the versioned vault. Legacy map data remains intact. Unknown legacy marks appear as private pins.
- Export public artwork as SVG, PNG, PDF, one-inch tiles or Universal VTT. Fog is a private reference only.

## 0.1.0 · Phase 0 preview
- Added a DM dashboard, current session bar, campaign import review, searchable private notes and two offline themes.
- Preserved original journal exports before conversion, moved attached images into IndexedDB and added 20 reversible changes. Imported characters carry 2024 review flags.
- Added validated selection packs, per-record merge logic and a 12-section offline SRD 5.2.1 library.
- Retained the original map and print workbench with separate storage. Open it from Vault. Its old level-one suggestions have been retired.
- Added web tests, screenshot review and Tauri Windows and Android build checks. Packages are test artifacts. New-vault device sync, production signing and automatic updates are pending.
