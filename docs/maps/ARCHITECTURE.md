# Maps architecture

This design starts from Grimoire 0.3.2. The checklist records delivery status. A design decision here does not imply a shipped feature.

## Ownership and persistence

- The Maps tab mounts into `#atlas` through `src/app.ts`. Keep the existing host callbacks for dirty state, navigation, record cards, notifications and save. Use the existing TypeScript modules, Tauri webview, theme tokens and responsive CSS. All art and data must resolve offline.
- One Atlas journal record owns one map. Its stable ID, title, notes, tags, ownership, revision and timestamps belong to the record. Keep the serializable scene in `fields.chart`. Keep map schema version separate from the vault transaction version and record revision. Treat unversioned charts as a legacy schema. Pure migrations should validate each step on a copy, preserving the original on failure or a newer schema. Back up before replacing saved data.
- Keep Chart and Shape as the shared editable representation. Shape kinds distinguish terrain, paths, regions, labels, light, markers, fog and tokens. Store points in map cells. One cell maps to the chart scale in the specified unit. Sheet IDs control stacking, visibility, lock and opacity. Base objects have no sheet ID. Use stable IDs for groups, sites, links and future asset references. Use parent record IDs for the tree and site IDs for detail on the same canvas. Reject cycles on reparenting.
- Save all related revisions in one host operation. The host writes through `writeVault`, which checks the expected head in an IndexedDB transaction, then rebuilds search after success. On stale writes, preserve the draft and require reloading or reconciling changes. Restore through vault snapshots. Keep the original Python journal readable.
- Future cross-device exchange should transmit changed records and missing hash-addressed blobs only. Compare the common base revision. Fast-forward a one-sided change, keep both copies for divergent changes, and require explicit resolution for deletion conflicts. Never select a winner by device time. Local transaction checks do not provide network sync.

## Editing and rendering

1. A tool registry describes each tool's ID, input mode, supported shape kinds and options. Convert pointer coordinates through the inverse camera transform before snapping. A second touch cancels the draft before starting a pinch. Keep transient previews, pointer capture, selection and camera outside saved data.
2. Commit each gesture as one typed command with reversible changes. Keep a cursor over history and discard redo after a branching edit. Named checkpoints store validated scene snapshots, independent of automatic vault recovery. Undo must restore all group and site relations.
3. Query packed geometry bounds by viewport and zoom. Filter hidden layers and detail ranges, then draw in stable layer and depth order. Use the same ordering reversed for picking. Refine bounds against stroke distance, polygon containment or local stamp coordinates. Locked objects remain visible but cannot be edited.
4. Compose cached canvas tiles from offline rasterized SVG drawing fragments. Key cache entries by scene revision, layer, detail band, resolution and tile coordinates. Invalidate old and new bounds including shadows. Discard stale asynchronous raster jobs. Draw selection, previews and handles separately. Never persist raster caches. Keep SVG for image export and independent rendering tests.
5. Filter private marks, hidden sheets and their descendants before viewport filtering, public export, clipboard detachment or public preview. Never include journal notes, internal IDs or private links in a shared image. A future project archive is private and must be clearly distinguished from image export.

## Delivery checks

Use deterministic fixture maps with synthetic records. Test unversioned migration, malformed input, round-trip saves, checkpoint restoration, branching history, nested privacy, hit priority and geometry at zoom boundaries. Compare fixed-camera screenshots on desktop and narrow touch layouts. Profile warmed and cold pan/zoom separately with 5,000 marks on Windows and 1,500 on Android. Report measured frame times and memory alongside device, resolution and build. The 60 fps target allows roughly 16.7 ms per frame. A geometry benchmark alone cannot establish that target.

## Drawn towns

A chart can hold a town in one optional field, `city`. `src/features/maps/city/` has all of it.

| File | Does |
|---|---|
| `plan.ts` | The data: areas, roads, cliffs, walls, houses, trees, small things, landmarks, names. `isPlan` checks a plan from a file. `publicPlan` is what players may see. |
| `paint.ts`, `sprites.ts` | Paint one part of a plan at one scale onto a canvas. Detail follows from the pixels a foot gets. All light comes from `sun`. |
| `layer.ts` | Tiles of 512 pixels, each scale twice the one before. A coarser tile stands in while a sharp one is painted. Names and the players' fog are drawn anew for every frame. |
| `svg.ts` | The same town as plain shapes, for previews and exports. |
| `build.ts`, `found.ts` | Houses along a street, yards, trees, farmland and whole towns, always the same for the same seed. |
| `tools.ts`, `card.ts` | The town desk, and the card of a house. |
| `painting.ts` | The painted look as it is stored: types, checks, heights as text, and the light while playing, which is in no map. |
| `painted/survey.ts` | Turns a plan into a town for the painter. What the plan leaves out follows from blocks, roads, edges and areas. |
| `painted/view.ts` | One open map in the painted look: its painter, its town and its clicks. Comes in with the first painted town. |
| `painted/` (the rest) | The painter: `shapes`, `works`, `landmarks` and `land` build faces, `shaders` and `painter` put them on the graphics card. |

### The painted look

`Plan.painted`, `House.paint` and the heights `z` of areas, roads, cliffs and walls are all optional. `off` shows the town drawn and keeps the details. A plan without them is stored byte for byte as before.

The picture is the map. All places in a plan are where one sees the foot of a thing, never a place on the ground. The painter shows height `z` at `y - LEAN * z`, and `lift` in `survey.ts` goes the other way. So marks, fog, names and clicks need no second set of coordinates, and fog hides exactly the part of the picture that it covers. Sizes of painted parts are in thirds of a foot.

A click asks `sights` for the nearest wall or roof at that place in the picture. Things without an owner let the click through; town walls and hills do not.

`layer.ts` keeps the tiles, names and veil for both looks. It draws the town when it may not or cannot paint: on a phone, without WebGL2, with a software renderer, above 6,000 houses, or while the graphics card is lost. A lost card that comes back is used again. Closing a map frees its painter.

Known limits: any change in the shape of a painted town builds all of it again, about half a second for a thousand houses. The painted sun stands still, so `sun` and `tint` count for the drawn look only. SVG exports and previews show the drawn blocks.

Marks lie above the town and keep the old renderer. Plans are never changed in place: replace the object, so that only the tiles around a change are painted again. A house that is named or drawn by hand has `keep`, and stays when its street is built again.
