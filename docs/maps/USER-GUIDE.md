# Grimoire Maps • A first expedition

## Windows Studio

Open **Maps**. **Whole window** gives the map all the room, and **More** holds what you need less often. Use **New map** after saving any draft. Choose a map type, a blank canvas or an editable example, then set the art style, scale, grid and dimensions. Examples require at least 16 cells on each side. Blank maps support 4 to 128. Image import adds a locked reference layer and a drawing layer. The image is included in public exports unless its layer is hidden. Work with a copy of sensitive artwork.

- In the whole window, press **Tab** to hide the interface, **?** for shortcuts and **Ctrl+K** to find a tool or change a key. See the [control guide](CONTROLS.md).
- Pick **Brush** and a swatch. Choose one of the twelve tips: the button shows the stroke. Under **Brush finish**, change flow and hardness. Store settings in **My brushes**. Swatches preview the basic fill before map-wide grading.
- **Use a picture of my own** under the textures makes a repeating ground of it. The same button in the stamp library makes a stamp, and **My pictures** takes many files, a sheet or a pack at once.
- **Stamps** opens on the painted stamps. Search, or choose a group, to find the drawn ones. Under **Colour & variation** add numbered engravings to a mix or turn on family variation. Clear the mix when done. Drag with Trail or Area for multiple marks.
- Use **Map layers** for active-layer isolation. **Objects & stacking** searches the current floor and layer. Drag a named layer to reorder it. Solo affects editing only. Use layer visibility for exports. A map opens on the layer you used last on this device while it is visible and not locked, else on the top one that is and that is not only for the DM.
- Use **New map → Castle** for a three-floor example. Select stairs to change floors. Shift-click selects the link for editing.
- In **Export**, choose transparent paper for a PNG, WebP or SVG with no paper, overall tint or weather overlay. Choose **Omit grid** independently. An optional width overrides the scale for PNG, WebP and JPEG. The safety limits still apply.


Start with a stretch of coastline, link one port to a tavern, then prepare the cellar for play. A map is an editable Atlas journal record. **Save map** writes it into the current vault. An exported image captures only one view.

Use **Tools** for drawing and **Properties** for the selected mark, campaign links, layers, overview, map settings and export. On a narrow screen, switch between the two panels or tap the open panel's button again to give the canvas more space. On desktop, **Swap sides** moves the panels. **Contrast** and **Larger controls** adjust the controls. All three are under **More**. Layout preferences are stored locally where available.

Focus the map and press **Ctrl+K** or choose **Commands**. Search, open the seven-step tour, assign tool keys or choose among eleven starting setups. **Apply setup** changes the controls. Click **Generate** separately to add editable marks.

Hold Space while dragging to pan. Two fingers pan and pinch to zoom. Twist with a stamp tool active to set its rotation. The pen pressure option applies average stroke pressure to brush width and flow. Turn it off for uniform strokes.

## 1. Draw the coast

1. Open **Maps**. If an existing map appears, choose **New world**. Under **Map & scale**, name the map *Salt Marches*, set **Level** to World and choose 40 columns and 24 rows. Set **One cell** and the unit before measuring distances.
2. In **Overview**, choose **Watercolour Atlas** and turn on **Shaded sea**. In **Living atlas**, enter a name and seed. The seed guides generation and variation.
3. In **Cartographer**, select **World**. Adjust land percentage, continents, roughness, sea level, temperature and rainfall. Choose **Generate**. Each batch adds editable marks. **Reroll batch** replaces the last batch of that type, including your changes to it.
4. To change the generated relief, choose **Raise** or **Lower** and drag. **Apply sea & climate** rebuilds the generated world. An imported PNG, JPEG or WebP heightmap supplies brightness values at the map's cell resolution.
5. Add a named layer for local edits. Use **Land +** and **Land -** for shores. The **Coast** brush gives them bays, points, light and ripples; **Roughness** sets how ragged they are. **Painted coast on all land**, under **Overview**, gives all other land of the map the same look. Use **Brush** and **Erase** for paint. **Fill** recolours a whole supported shape. **Soften** rounds a path or feathers a painted stroke. **Grove** and **Range** scatter editable trees and peaks.
6. Under **History & recovery**, name a checkpoint and choose **Keep checkpoint**. Press **Save map** to preserve the scene and checkpoint.

![A coastal map with a river, islands and towns](screens/phase-2.png)

## 2. Build the port

There are two ways to move from a wide view to a detailed location.

- **Stay on one canvas.** In **Living atlas**, choose **Harbour**, **Place settlement**, then tap the coast. Zoom into the settlement. Choose **Add interior** and tap a building. Zoom out or use **Fit** to see its exterior again. The landmark list jumps back to that detail.
- **Create a separate map.** Select the port or a region, choose a **Child level** under **Map & scale** and use **Create child from selection**. This clips supported terrain and paths to the selection bounds. **New child** starts with a blank scene. A single selected mark can link to the new child. Click the mark in Select mode to enter it. Return using the breadcrumb above the canvas.

![Amberfleet harbour](screens/phase-1.png)

Use **Map tree** to inspect the branch. Drag a saved map onto its parent or use **Parent** under **Map & scale** on touch screens. Save first. **Copy branch to** and **Duplicate branch** create a separate branch for another campaign. Check linked records after copying.

## 3. Prepare the tavern and cellar

1. Create a child at **Building interior** level. In **Cartographer**, select **Interior** and choose **Tavern**. Alternatively, drag out a room, select it and use **Dungeon & floors → Room theme → Furnish room**. **Reroll** replaces generated furniture. Check that doorways remain clear.
2. Draw walls, pick a door style, then place doors and windows along edges. Select a door to **Open / close door**. Place point, cone or area lighting with the desired radius, glow and intensity.
3. Use **Add below** to create a cellar. Switch back to the tavern, set **Stairs to** to the cellar and choose **Place linked stairs**. Tap the landing. The two stairs share a position. Click either in Select mode to travel. **Ghost neighbours** shows adjacent floors for alignment in the editor.
4. For a larger dungeon, generate a **Stronghold** with a theme and floor count. Inspect the private room keys for traps, hazards, puzzles and treasure. Check candidate monster CRs against your actual party before play.

## 4. Connect campaign records

In **Campaign links**, search by record title or chapter. Select a mark and choose **Link mark**, or choose **Place pin** to create one at the viewport centre. A linked mark shows a private record card. **Open record** opens the journal entry. Add a description, private notes and first-session tag. Under **Region & settlement**, record population, ruler, faction and tags. Sort the **Places** table by clicking a heading.

**Drop token** uses a creature's recorded size, defaulting to Medium. Use the override if necessary. To place an encounter, choose a saved roster or a Prep entry containing one creature title per line, such as `3 × Wolf`. Match the titles exactly. Review the resulting group for missing creatures. The tool arranges footprints around the centre and avoids existing tokens on that floor. Check walls and terrain before play.

## 5. Run the session

- **Keep secrets private.** New encounter tokens and campaign pins start private. Use **Reveal mark** deliberately. A label on a revealed mark may be visible to players. Keep secrets in **DM notes**.
- **Preview before sharing.** Select a room and choose **Fog room** or **Reveal room** in **Table & legend**. Set initiative and sight on tokens. Select a public token for its sight view, or clear selection for exploration fog. **Table preview** opens inside Grimoire. Tap the preview to ping. Close it before editing. It is not a networked player screen.
- **Record travel.** Choose **ruler** and drag. Turn Snap off for a winding route. Under **Travel estimate**, choose a pace and adjust multipliers. Add a journey event and select **Record route & move party**. Review the DM recap and save. This updates the party location and a map travel log.

## On a phone

On Android maps are for looking. Drag to move, pinch or double tap to zoom, and tap a mark to read its notes, open its record or go to its linked map. The name of the map opens the list of all maps. **Player view** shows what players may see and zooms too. To make or change a map, use the laptop.

## Paint a drawn town

1. Open a map with a drawn town and open **Drawn town** on the left. Under **Look**, choose **Painted**. The first time takes a few seconds. Until then you see the town roughly drawn.
2. Under **Light**, choose **Day**, **Night** or **Parchment** and save. This is the light the map opens with.
3. While you play, use the light switch at the top right of the map. It changes your map and the player view, and every other painted town you open after it. It is not saved. Choosing a light at the town desk, or closing the app, ends it.
4. Click a wall or a roof to open the card of that house. The town tools work as before. Draw where you want to see the foot of a house: its walls and roof rise above that line.
5. Fog covers the part of the picture where you draw it. A tower can stick out above it, so draw the fog over its top as well.

**Drawn** brings the old look back and keeps all painted details. On a phone, without a graphics card and with more than 6,000 houses, the town stays drawn. Pictures you export and the small previews show it drawn too. The painted sun does not move. In very large woods only a part of the trees is painted.

A map file can hold a small model of a whole land. Its `city.model` says how many feet one cell is for the painter and the town tools, from 8 to 600. **One cell** and the unit under **Map & scale** stay the real ones, so distances, the scale bar and travel times are true. Changing them does not change the picture.

## Controls

Focus the canvas first. Text and numeric inputs keep their own keyboard behaviour.

| Action | Input |
|---|---|
| Zoom and pan | Wheel or pinch to zoom. Middle drag, Alt-drag or Pan to move. Drag the Overview frame for longer jumps. |
| Select | V, then click or drag a rectangle from empty space. Shift-click or enable Multi-select to extend selection. |
| Paint, land, stamps, text | B, M, F, T |
| Adjust size or opacity | W/S or Shift-wheel for size. E/D for opacity. |
| Rotate and mirror | Comma/period or Ctrl-wheel to rotate. H/J to mirror selected stamps. |
| Copy, paste and group | Ctrl+C, Ctrl+V, Ctrl+G. Ctrl+Shift+G ungroups. |
| Edit a line | Use Nodes to drag a vertex. Selection also offers insertion and deletion. |
| History and save | Ctrl+Z, Ctrl+Y, Ctrl+S |
| Cancel or remove | Esc cancels the gesture. Delete removes selected marks. |

## Recovery, transfer and export

**Undo history** lasts for the editing session. Revisit an edit from **History & recovery**. A new edit after undo replaces the redo branch. For older saved states, use named checkpoints. **Recover draft** restores a local recovery copy when one is available. The latest half-second of work may not be in the draft. **Discard** abandons unsaved changes.

| Goal | Use | Important detail |
|---|---|---|
| Keep working in the same vault | Save map | Also saves named checkpoints. |
| Transfer an editable scene | Export → Save .grimoiremap | Private ZIP with scene and embedded artwork. Includes hidden marks and notes. |
| Transfer a world with its countries, cities and rooms | Export → Save with all maps below it | One private `.grimoiremaps` file. Holds this map, every map under it and the Zoom into links between them. Not the party marker, map notes or named scenes. |
| Delete a map or a whole set | Map tree → × | Deletes the map with all maps below it, after asking. To undo it, restore the snapshot under Recovery in the Vault. That puts the whole vault back to that moment, and only the last 20 changes are kept. |
| Open an archive | Export → Open a map or a set of maps | Save current edits first. Creates new maps. A set keeps its own links, and links to anything outside the file are cleared. |
| Share an image | Export → PNG, JPEG, WebP or SVG | Full active floor at the current detail level. **Image export does not hide unexplored areas behind fog.** Inspect the output first. |
| Move personal stamps | Personal stamps → Export matches | Transfer the JSON pack separately. |

Image scaling is capped at 8,192 pixels per side and 32 megapixels. A `.grimoiremap` contains one scene, a `.grimoiremaps` up to 500 linked ones. Both hold at most 64 MB. Include filtered personal stamps with the optional bundle checkbox. Other campaign data needs a vault backup. Keep a vault backup. Automatic device-to-device sync is not configured.

### Link a map folder (Windows)

**Export → Link a map folder** follows one folder with `.grimoiremap` and `.grimoiremaps` files, for example one that another program keeps up to date. Grimoire looks there when it starts, when you come back to its window, and when you press **Check now**. It only reads. Folders inside it are skipped.

- A new file comes in as new maps, in the campaign that was open when you linked the folder. A map that you opened by hand before is not recognised, so delete that copy.
- A changed file updates the same maps. Links, map notes, named scenes and the place of the top map in your tree stay.
- If you changed a map yourself, you choose: **Keep mine**, **Take the new one** (yours goes to the versions under Map notes) or **Keep both**. Close the question to decide later: it comes back when you press **Check now** or start Grimoire again.
- Nothing happens while you have unsaved changes or the player view is open. It waits.
- A map or file that is gone from the folder stays in Grimoire. A map that you delete in Grimoire does not come back, unless you stop syncing and link the folder again.
- A place can lead to a map in another file of the folder: its `link` is the `id` that the map has in that file, at most 193 characters. The order does not matter, and a link to a map that is not there yet waits for it. If more files have a map with that `id`, a map in the same file goes first, then the first file by name.

## Region encounters

Draw a region and select it. Under **Region & settlement**, enter one private outcome per line and move focus out of the field. Choose **Roll encounter** to pick an outcome with equal probability. Repeat a line to give it more weight. Only the DM sees the result.

## If something looks wrong

- **Eraser misses a stroke.** Match its named layer and zoom detail. Disable **Scale tools with zoom** for a single detail level. Use **Land -** for land and **Erase** for paint.
- **A mark disappears.** Check the floor, hidden layers, roof toggle, zoom thresholds and any linked interior. Use **Fit** and the landmark list.
- **A mark appears in an export.** Use **DM only** or the named layer's **Hide from map and export**. Temporary category visibility and fog are editing aids.

See the [asset guide](ASSET-GUIDE.md), [style guide](STYLE-GUIDE.md), [delivery checklist](CHECKLIST.md) and [known limits](DEVIATIONS.md).
