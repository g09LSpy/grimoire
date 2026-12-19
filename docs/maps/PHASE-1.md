# Phase 1 • Atlas foundation

1. Preserve journal IDs, revision history and current maps. Add version checks, migration and JSON round trips.
2. Keep the existing viewport index. Rasterise visible map art in bounded cached canvas tiles with a lightweight editing overlay and geometry picking.
3. Add undoable layer operations, named checkpoints, history and recovery. Keep saves on the existing vault write path.
4. Test migration, replay, picking, persistence and existing maps. Capture a synthetic atlas for visual review. Record any unmet gates before proceeding.

## Results
- [x] Added schema v1 migration and validated private map bundles with SHA-256 PNG references.
- [x] Added tiled canvas and geometry picking, layer duplication and blend modes.
- [x] Added history, checkpoints and local drafts. Kept the existing host save transaction.
- [x] 15 focused Node checks passed, including mocked canvas lifecycle. Rendered [Amberfleet](screens/phase-1.png) using the offline scene renderer.
- [ ] Live WebView, browser recovery and device performance checks remain open.
