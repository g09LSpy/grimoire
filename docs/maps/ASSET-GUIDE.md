# Grimoire Maps • Stamps and personal artwork

## Find a stamp

Focus the canvas and press **F**, or open **Stamp library**. Search by name, ID, category or tags. Try `pine snow`, `fort 01` or `ship`. Choose a collection to narrow the results. Each page displays up to 24 thumbnails.

Click a thumbnail to use it. Click its **variants** button to inspect the individual drawings. **Favourite** remembers a choice on this device. **Recent** keeps up to 48 choices. **Randomise** chooses a different drawing from the selected family.

## Paint a landscape

Open **New map → Mountain valley → Editable example** to explore Thornmere. To make your own, press **B**, choose **Nature** by the texture search box and lay a watercolour wash on the ground. Paint wild grass over it at reduced opacity. Press **F**, choose the **Relief** collection and select Taiga. Set **Place → Brush** and drag a curve. Reduce Radius to narrow the forest near a road. Switch to Alpine and **Trail** to trace a ridge, then use Foothills along the lower edge.

Spacing is measured in stamp widths. **Dense** sets it to 0.30, **Natural** to 0.45 and **Open** to 0.85. Choose a smaller value for closer overlap. The grid only snaps stamps when both Grid and Snap are on. Hold Ctrl to bypass snapping for a stroke. Use **Keep upright** to preserve the angle while varying positions. Turn off **Mix family variants** to repeat one exact design.

| Placement | Use it for | Gesture |
|---|---|---|
| Single | One watchtower or ruin | Tap the desired position. |
| Trail | Trees beside a road | Draw a path. Increase Spread to scatter stamps to either side. |
| Line | A diagonal avenue | Drag from one endpoint to the other. |
| Brush | A forest or ridge belt | Click for a cluster or drag a band. The stamps taper in size near the edges. |
| Area | An orchard or market | Drag between opposite corners. Jitter breaks up the staggered rows. |
| Grove or Range | A forest or mountain belt | Use the corresponding Drawing desk brush and drag. |

Set **Size** and **Angle** in the Studio toolbar. Turn on **Shadow** in Stamp library. A stroke can be undone in one step. Each stroke places up to 500 marks, or 32 personal images. Long strokes use wider spacing to stay within the limit. Use shorter strokes for dense woodland. For geometric layouts, select independent marks and use **Selection → Arrange** for alignment, distribution, arrays or radial copies.

## What the library contains

**Relief** adds 30 original families of regional artwork with eight variations each. Search for mountains, cliffs, marsh, autumn, taiga, grassland, waves or hamlets. Consecutive relief strokes on the same layer interleave by the height of each stamp's base when **Sort stamps by depth** is on. Switch this off to keep drawing order.

The **Illustrations** collection includes 18 original compositions across six groups. Try Frost fir, High pass, Twin citadel, Gabled inn, Plank span and Merchant dhow. Try the overhead crowns, court and roof on tactical maps. These stamps retain their chosen view when the map style changes. The new World, Regional, Illustrated, Ink, Village and Natural editions also redraw compatible individual symbols with this artwork. Count these drawings once.

The generated collection has 2,976 procedural drawings in 162 families. Variants share original vector designs and vary geometry, silhouette and detail. These counts exclude the original individual stamp buttons, personal uploads and terrain patterns.

| Collection | Variants | Examples |
|---|---:|---|
| Forests | 1,312 | Fir, oak, birch, palm, orchard, spectral and mushroom forms |
| Mountains | 192 | Peak, ridge, mesa, crag |
| Architecture | 192 | Hall, keep, cottage, mill |
| Landforms | 160 | Canyon, glacier, atoll |
| Districts | 192 | Guildhall, smithy, chapel |
| Relics | 160 | Ladder, torch, altar |
| Heraldry | 192 | Encounter, danger, quest |
| Vessels | 128 | Caravel, barge, longship |
| Bestiary | 192 | Dragon, deer, whale |
| Skies | 160 | Storm, sun, comet |
| Ornament | 96 | Seal, banner, compass |

Generated drawings use a stable family and variant ID such as `oak-03`. The app draws them when needed. A decorative creature stamp has no combat statistics. Use **Campaign links → Drop token** for a token linked to a creature record.

## Bring your own artwork

For quick placement use **Stamp library → Import stamp**. This route accepts PNG, JPEG or WebP up to 4,000,000 bytes and draws it into a 128 × 128 square. Use a square source to avoid stretching.

For a reusable, searchable library, open **Personal stamps** instead.

1. Enter a name and comma-separated tags. For one image leave **Columns** and **Rows** at 1. For a sprite sheet, count the columns and rows before choosing the file. An 8 × 4 sheet produces 32 cells in row order.
2. Choose **Import sheet or pack** and select PNG, JPEG, WebP or a standalone SVG. Use an even grid with no margins between cells. A sheet can have at most 128 cells. The source must fit within 24 MiB and decode to at most 16,777,216 pixels.
3. Each picture is centred on a transparent 256 × 256 PNG while preserving proportions. Keep the original file for future editing. The library stores one entry per resulting image hash, so importing identical pixels again can update the existing entry.
4. Search by name or tag. Enable **Tint when placing**, pick a tint, then choose the stamp. The tint affects the placed copy. Use **Update selected** to save revised names or tags.
5. **Remove selected** removes the library copy after confirmation. Marks already on a map retain their images.

For SVGs, convert text to outlines and remove scripts, external references, CSS, embedded images and animation. Use basic paths, shapes, groups and local gradients. The importer accepts at most 5,000 elements and one million characters. If an illustration uses unsupported effects, render it to a transparent PNG first.

## Move a pack between devices

Filter **Personal stamps** to the items you want. Choose **Export matches** to download `grimoire-stamps.json`. On the other device, choose that file through **Import sheet or pack**. Clear the search to see all imported entries. Split large libraries by tag to keep each export within 512 images and 24 MiB.

The version 1 JSON uses `format` equal to `grimoire-stamps`, a numeric `version` and an `items` array. Each entry has a nonempty name, a tags array and a PNG data URL in `png`. Imported names may contain up to 100 characters. Each item supports 24 tags of 48 characters each. Use the app's exporter for a working example.

A private `.grimoiremap` includes placed images. Check **Bundle personal stamps** to include all matches of the current personal filter. The recipient can opt into importing this pack alongside the map. Matching artwork takes the bundled tags. Device-local favourites, recents and unplaced artwork do not sync automatically. Share only artwork you have permission to distribute.
