# Maps delivery checklist

Maps phase 8, 0.4.0 preview. Each row tracks a requirement from the brief. Partial means only the features described in the last column are present. Deferred items have no verified implementation. Done records code coverage, with device validation tracked separately in the phase reports.

## 3.1 Map editing

| Status | Acceptance criteria | Coverage or gap |
|---|---|---|
| Partial | Canvas — custom sizes, presets per map type, grid on/off, map resizing/cropping, background fill and texture, infinite-feeling pan/zoom with mini-map. | Cached canvas tiles, dimensions, zoom and grid work. Draggable overview with coordinates. Cropping remains. |
| Partial | Layers — unlimited named layers with visibility, lock, opacity, blend mode, reorder, group, merge, duplicate, separate built-in layer stacks for base terrain, water, land features, stamps, paths, text, overlays, fog, lighting. | Named sheets support lock, visibility, opacity, ordering and merge into base. Blend modes and duplication added. Sheet groups remain. |
| Partial | Terrain painting — brush-based painting of land/ocean/biomes with texture brushes (grassland, forest floor, desert, tundra, snow, savanna, swamp, volcanic, badlands, jungle, farmland, rocky, cobblestone, dirt, sand, ice, lava, void/astral, cursed ground), brush size, opacity, hardness, flow, scatter, texture rotation/scale, eraser, smooth/blur, fill bucket, gradient fill, noise-based blending between biomes, sharp vs soft edges. | 117 patterned fills, hardness, flow, scatter and gradients. |
| Partial | Ocean/water — depth-shaded oceans, shallow→deep gradient, wave patterns, shoreline foam/glow, rivers with width taper (source → mouth), lakes, ponds, waterfalls, swamps, tide lines, ice sheets, ocean currents, coast fade style options (hand-drawn ink coastline, watercolor, parchment, satellite-ish, modern-fantasy). | Wave patterns, gradient sea, shoreline foam, lakes and rivers. Bathymetry and taper remain. |
| Partial | Mountains/hills/forests/trees — brush-placed AND stamp-placed, scatter brush with density, size variance, rotation variance, biome-aware randomisation, "paint a forest/mountain range" tool that places hundreds of correct, non-overlapping, depth-sorted objects. | Seeded biome-aware groves and ranges with collision checks. |
| Partial | Stamps/objects — drag, rotate, scale, flip, colour tint, opacity, shadow, z-order, snap, copy/ paste, multi-select, group, lock, align/distribute, mirror, array/radial/path-array duplicate. | Basic transforms, groups and batching work. Alignment, distribution and rectangular, radial and path arrays added. |
| Partial | Roads/paths/borders — draw by spline/polyline with styles (dirt road, paved road, trail, river, railway, wall, fence, hedge, cliff line, border dashed, ancient road, bridge), width, dash patterns, curvature smoothing, auto-bridges where road crosses water, snap to points. | Editable paths and several strokes exist. 12 path finishes and automatic bridges over existing river lines. |
| Partial | Political borders & regions — fill regions with colour/pattern, border strokes (inner/outer glow), labelled territories, ownership data (faction/country) stored per region. | Dashed regions only. |
| Partial | Text — curved text along paths (rivers, coasts, roads), straight labels, banners, scroll headings, font library (10+ fantasy fonts), size, letter-spacing, colour, outline, shadow, glow, curve controls, label hierarchy (ocean/continent/country/city/POI sizes), auto-fit. | Curved labels, hierarchy, tracking, outlines and three generic font families. |
| Partial | Symbols/icons — city, town, village, castle, fort, ruins, temple, tower, cave, mine, port, camp, shrine, battlefield, etc. (see section 5 for the full list), with legend integration. | Searchable catalogue and legend. |
| Partial | Effects & lighting — shadows, ambient occlusion feel, global tint/colour grading, vignette, grain, parchment paper overlay, burnt edges, stains, folds/creases, ink bleed, torch glow, day/night, weather overlays (clouds, rain, snow, fog, storm), light sources with colour, radius, flicker animation. | Static weather, lights, global tint, grain. |
| Partial | Frames/borders — decorative map frames, compass roses, scale bars, titles/cartouches, legends, mini-key, north arrow, sea monsters, ships, flourishes, corner ornaments. |  30 frame combinations, 20 roses, headings and scale bars. |
| Partial | Styles — a style switcher that re-skins the entire map (see 4). | 12 live treatments. Geometry shared. |
| Partial | Import/export — image export (PNG/JPG/WebP) at selectable resolution, JSON project export, import background image/trace, import heightmap, import another Grimoire map as a layer. | Scaled PNG, private ZIP map archives with JSON and PNGs, single custom stamp upload. |

## 3.2 Elevation and regional tools

| Status | Acceptance criteria | Coverage or gap |
|---|---|---|
| Partial | Heightmap-based terrain (elevation brush), automatic coastline generation, biome-by-height presets, mountain/hill auto-placement along elevation ridges, river generation from heightmap (flows downhill), lake fill, symbol rules that auto-place by biome, path tools, name generators for continents/seas/rivers/cities with fantasy culture presets (elven, dwarven, orcish, human variants, etc.), label tool with curve and tracking, map overlay for grids (square, hex, regional), scale rulers, "Mark all the cities" auto-label tool. | Height import, raise/lower, climate regeneration and names. Manual hydrology editing is limited. |

## 3.3 Tactical drawing

| Status | Acceptance criteria | Coverage or gap |
|---|---|---|
| Partial | Grid-based drawing — square and hex grid, snap on/off, multiple grid sizes, feet-per-square setting, wall tool with auto-joining corners, thick/thin/diagonal/curved walls, wall styles (stone, brick, wood, cave rock, ice, bone, flesh, ruined, magical force), doors (wood, iron, portcullis, secret, trapped, barred, double, arch), windows, archways, gates, with open/closed state, floor/pattern tool (stone, tile, wood, dirt, carpet, marble, grates, lava, water, runes, checkerboard, cobblestone), room tool (draw a room, auto-walls + floor), cave brush (organic cave walls), path tool (decor strips — rugs, rails, rivers), terrain blending, shapes (rectangle/ellipse/polygon/freehand), portal tool (teleporters, stairs, one-way doors), light tool (point/cone/area lights with colour and intensity), line-of-sight/shadow casting from walls and objects, object tool with smart-snap and "custom colours" per object, level tool (multiple floors in one map), roof tool (toggle roofs on/off, roof styles by building), prop sorting (above/below walls, overlay), tags & search in asset panel, custom asset pack import (PNG/WebP with metadata), random scatter tool. | Walls, rooms, caves, doors, windows, floors, ghost views and raycast lighting. Further roof styles and pack integration remain. |

## 3.4 Sketch and furnishing

| Status | Acceptance criteria | Coverage or gap |
|---|---|---|
| Partial | Quick-sketch mode — instant black-and-white or parchment ink "hand-drawn" style from grid drawing, with textures like hatch shading, stippling and cross-hatching, wall shadows, floor tiles drawn as hand-inked patterns. | Hatching pattern and monochrome filter only. |
| Partial | Auto-furnish — select a room and choose a theme (tavern, library, barracks, throne room, alchemist lab, crypt, kitchen, bedroom, shrine, prison, workshop, treasury) → auto-place furniture, props and lighting, user can reroll or edit. | 12 seeded room themes with editable props, reroll and lighting. Door clearance still needs review. |
| Deferred | Interior 3-D-looking isometric preview option for buildings (optional stretch goal, document if skipped). | Optional stretch goal skipped. Current renderer uses planar geometry with no wall heights. |

## 3.5 Generators

| Status | Acceptance criteria | Coverage or gap |
|---|---|---|
| Partial | See section 6. | See generator rows. |

## 3.6 Running a session

| Status | Acceptance criteria | Coverage or gap |
|---|---|---|
| Partial | Fog of war with reveal/hide brushes and rooms, dynamic line-of-sight from tokens, token placement with sizes (tiny → gargantuan), initiative markers, measurement tools (ruler, cone, circle, line, cube) using D&D 2024 areas of effect, grid calibration, player-view (second-screen) preview, ping markers, notes pins, GM-only layer. Fog and tokens are DATA stored with the map, they do not need to be networked in phase 1 but the model must allow it later (player companion app is a future phase). | Token sight, manual fog, table preview, initiative, pings and ruler. |

## 4 Visual styles

| Status | Acceptance criteria | Coverage or gap |
|---|---|---|
| Partial | Classic Parchment Ink (hand-drawn, brown ink, aged paper) | Ink, grain, paper lighting and recolouring. Full font pack outstanding. |
| Partial | Watercolour Atlas | Ink and terrain palette with paper lighting. Missing full font and frame set. |
| Partial | Vibrant Fantasy (painted) | Pigments and shading. |
| Partial | Dark Grimoire (black/gold, occult) | Dark palette and gilt outlines. |
| Partial | Old Cartographer (engraved copperplate, hatching) | Copper inks and hatching. |
| Partial | Medieval Illuminated Manuscript (gold leaf, borders) | Gilt palette. |
| Partial | Modern Fantasy (clean, vector, high contrast) | Clean contrasting inks. |
| Partial | Battle-map Realistic (textured) | Textured vector treatment. |
| Partial | Blueprint / Architect (for buildings and cities) | Architect palette. |
| Partial | Pixel/8-bit Retro | Pixel rendering treatment. |
| Partial | Frozen North / Norse (runic borders, cold palette) | Cold palette. |
| Partial | Desert Sands / Arabian-inspired | Warm palette. |
| Partial | Save custom palettes and styles | Chart swatches. |
| Partial | Grain, hand-drawn variation, animation, lighting and sign-off on every pack | Static grain, lighting and variants. Animation and full style approval remain. |

## 5 Asset collections

| Status | Acceptance criteria | Coverage or gap |
|---|---|---|
| Partial | 2,500 distinct licensed or original assets with IDs, metadata, biome and style compatibility, anchors, shadow and tint, search, tags, favourite and recent lists, drag and drop, randomized variants, uploads and a compact offline atlas | 2,976 procedural variants in 162 families. Shared geometry, not individually illustrated. |
| Partial | TERRAIN FEATURES — mountains (snowy/volcanic/rocky/jagged/rounded), hills, cliffs, canyons, mesas, craters, dunes, glaciers, geysers, volcanoes, caves, sinkholes, rifts, floating islands, bluffs, standing stones, oases, salt flats, reefs, atolls | Several terrain symbols, no full variant families. |
| Partial | VEGETATION — 60+ tree types (oak, pine, birch, willow, palm, baobab, dead, burning, cursed, glowing, mushroom trees, giant trees, bamboo, cactus), bushes, flowers, grass, reeds, vines, mushrooms, crops, orchards, vineyards, hay bales, fields | 64 tree forms plus foliage. |
| Partial | SETTLEMENTS (map-scale icons AND detailed top-down) — capital, city, large/small town, village, hamlet, castle, keep, fortress, citadel, tower, watchtower, walled city, port, harbor, farm, windmill, manor, monastery, temple, abbey, cathedral, mage tower, thieves' guild, elven treehouse city, dwarven hold gate, orc stronghold, floating city, underwater city, ruined city, nomad camp, military camp | A few settlement marks. |
| Partial | BUILDINGS (city/town zoom, multiple styles by culture — medieval human, elven, dwarven, orcish, desert, Asian-inspired, Norse, gothic, steampunk) — houses, cottages, tavern, inn, smithy, bakery, butcher, alchemist, apothecary, general store, bank, bathhouse, library, school, arena, theatre, barracks, jail, guild halls, docks, warehouses, stables, markets, fountains, statues, bridges, gates, walls, towers, graveyards, ruins | Limited medieval building symbols. |
| Partial | DUNGEON & INTERIOR PROPS — doors, traps (pit, spike, dart, scythe, collapsing floor, fire, poison gas, magic rune, pressure plate, tripwire), stairs, ladders, levers, chests, mimics, altars, sarcophagi, coffins, statues, pillars, fountains, braziers, torches, chandeliers, tables, chairs, beds, shelves, bookcases, barrels, crates, sacks, weapons racks, armour stands, kitchen items, laboratory items, cells, shackles, torture devices, rubble, bones, skulls, webs, slime, blood, fungi, crystals, portals, summoning circles, thrones, tapestries, rugs, wells, cauldrons, magic circles, gates, bridges, chasms, lava, pits, idols, treasure hoards, secret door markers, hidden switches | Basic furniture and markers. |
| Partial | TOKENS / MARKERS — player tokens, NPC pins, monster tokens (with size categories), quest markers, danger markers, treasure markers, secret markers, encounter markers, clue markers, battle sites, camp, rest site, shrine, portal, teleport circle, trap marker, ambush point, condition icons (all 2024 conditions), status rings, initiative numbers | Generic tokens and private marks. |
| Partial | WATER & SEA — ships (rowboat, caravel, galleon, longship, pirate, ghost, warship, airship), sea monsters (kraken, leviathan, serpent, whirlpool), icebergs, whirlpools, waves, reefs, docks, lighthouses, shipwrecks | Ship, reef and lighthouse. |
| Partial | CREATURES & ANIMALS (map flavour) — dragons, wyverns, giants, herds, birds, whales, wolves, bears, deer, camels, sandworms, roc, griffons, hydra | Generated creature variants, incomplete species. |
| Partial | MAP DECORATION — compass roses (20+ styles), scale bars, cartouches, banners, ribbons, frames (30+), corner flourishes, borders, titles, stamps/seals, wax seals, torn edges, coffee stains, burn marks, fold lines, ink splatters, pins, push-pins, string | Frames, seal motifs, scale bars and roses. |
| Partial | WEATHER & ATMOSPHERE — clouds, storms, rain, snow, fog banks, aurora, magical storms, volcanic ash, dust storms, light rays, fireflies, embers | Seven static overlays. |
| Partial | LIGHT & MAGIC EFFECTS — torch, lantern, campfire, magic glow, spell circles, runes (Elder Futhark, Dwarven, Elvish-inspired fictional runes), force-field, darkness, necrotic mist, radiant light, portals, lightning, fire, ice | Light, brazier and portal symbols. |
| Partial | REGION OVERLAYS — political colours, climate zones, trade routes, travel-time heatmap, danger zones, faction control, magical-leyline network, travel paths with day counters | Tinted regions only. |
| Partial | TERRAIN FILLS/TEXTURES — 100+ seamless textures (see 3.1 list plus cobblestone variants, floor tiles, wood types, carpets, marble, cave floors, wet stone, moss, bone, flesh, void) | 117 variations and plain fill. |
| Partial | CUSTOM — user can import images/SVGs, slice sprite sheets, tag them, tint them, and save them as personal packs that sync across devices. | Local JSON packs and sanitized raster imports. |

## 6 Procedural generators

| Status | Acceptance criteria | Coverage or gap |
|---|---|---|
| Partial | World generator — tectonic-style continents, heightmap, rivers, lakes, biomes by temperature+ moisture, mountains, forests, deserts, islands, ocean currents, climate zones, volcano placement, sliders — land %, continents count, roughness, sea level, temperature, rainfall. | Seeded elevation contours, climate, drainage, ridges and currents. No tectonic plate simulation. |
| Partial | Realm generator — countries/states/provinces by Voronoi cells, capitals, towns, burgs, religions, cultures, languages, road network, trade routes, ports, borders, population numbers, editable ownership, generates linked child maps skeletons. |  Voronoi states, capitals, linked city skeletons and roads. |
| Partial | City generator — districts, walls, gates, streets, plazas, rivers, markets, castle, cathedral, slums, harbour, farmland, coloured by district type, each building clickable → generates house interior floor plan. | Editable settlements with generated interiors, limited templates. |
| Partial | Town/village generator — layouts for hamlets, crossroads towns, riverside, hilltop, coastal. | Six seedable settlement layouts. |
| Partial | Dungeon generator — rooms, corridors, doors, secret doors, traps, stairs, multi-level, themes (crypt, cave, mine, temple, fortress, sewer, ruins, mind-flayer lair), with room-keyed stocking — encounter/monster slots (CR-appropriate, 2024 rules), treasure, traps, hazards, puzzles, random tables. | Keyed rooms, paired stairs, theme hazards, puzzles and monster slots. Party balancing remains. |
| Partial | Cave / wilderness encounter map generator — caves, forests, roads, ruins, rivers, camps. |  Seeded editable caves and wilderness. |
| Partial | Building interior generator — houses, taverns, shops, temples, castles, ships, towers, with furniture automatically placed by room type. | Seven furnished building types. |
| Done | Name generators — continents, nations, cities, rivers, mountains, taverns, shops, dungeons, factions, per-culture, click-to-apply to labels. |  Six cultures and eleven name types. |
| Done | Every generator must output real editable layers/objects, not a flat image. | Current generators return editable shapes. |

## 7 Editor controls

| Status | Acceptance criteria | Coverage or gap |
|---|---|---|
| Partial | Layout — central canvas, left tool palette, right context-sensitive panel (properties/assets/ layers/tree), top bar (project, undo/redo, zoom, grid, snap, view modes), bottom bar (coordinates, scale, zoom, layer indicator, status). Collapsible, dockable, remembers layout. Compact touch layout for mobile with bottom sheets and big hit targets. | Saved dock and swap preferences, mobile trays, layer and tool readout. No floating panels. |
| Partial | Input — mouse, trackpad, touch (pinch/pan/rotate), stylus with pressure for brush size/opacity. Full keyboard shortcut set + shortcut customisation + cheat-sheet overlay. | Pinch, pan, stamp twist, per-stroke pen pressure and remappable tool keys. No continuous stroke taper. |
| Partial | Undo/redo with unlimited history (command pattern + snapshots), history panel, named checkpoints/versions ("Before the flood"), restore any version, autosave + crash recovery. | Uncapped in-session history, checkpoint snapshots, vault saves and local recovery drafts. Device crash recovery validation remains. |
| Partial | Selection — rectangle, lasso, magic-wand-by-type, select-all-of-asset, select by layer, transform handles, nudge, snap guides, smart alignment guides. | Box and shift selection with snap and node editing. |
| Partial | Search/command palette (Ctrl+K) — find assets, tools, layers, labels, linked entities. | Search tools, stamps, current-floor labels, layers and records. No global fuzzy matching. |
| Partial | Measuring — ruler with real-world units (miles/km/feet/travel days with selectable travel pace per 2024 rules), area measurement, travel route planner with time/distance calculation by terrain. | Pace presets, terrain factor, area, time and days. |
| Partial | View modes — edit view, "DM view" (secrets visible), "player view" (secrets hidden, fog on), presentation mode (hide UI, fullscreen), layer solo. | Editor, wide view and sanitized table preview with fog. |
| Partial | Legend generator — auto-built from used symbols and colours, editable, placeable on map. | Map key for up to twelve entries. |
| Partial | Accessibility — colour-blind-safe overlay palettes, scalable UI, high contrast UI theme. | Contrast and enlarged controls. Colour-blind palettes unverified. |
| Partial | Onboarding — starter templates per map level and style, example maps, short tutorial tour. | 11 starter setups and a seven-step tour. No prebuilt examples for every style. |

## 8 Campaign integration

| Status | Acceptance criteria | Coverage or gap |
|---|---|---|
| Partial | Pins/markers link to Grimoire entities — NPCs, monsters (with token auto-created from the monster entry and correct size), locations, quests, items, session notes, encounters, factions. Clicking a pin opens a side card with the linked entity's data. | Linked campaign cards, sized tokens, journal links and child portals. |
| Partial | Per-pin DM notes, player-visible description, secret-until-revealed flag, "reveal to players" toggle, session-tagging ("first appeared in session 7"). | DM notes, explicit reveal, public description and first-session tag. |
| Partial | Encounter placement — drop a saved encounter on a battle map, auto-arrange tokens by size. |  Structured rosters and exact-title Prep lines. |
| Partial | Region data — each region/country/province/settlement stores population, ruler, faction, tags, notes, history, sortable overview table of all settlements on a map. | Editable ruler, population, tags, faction and sortable register. Dedicated region history remains. |
| Partial | Timeline/travel — track the party's current position, draw their travelled route, auto- advance days of travel, log events along the route. | Private route log, party marker and day counts. |
| Partial | Campaign binding — every map belongs to a campaign, maps can be shared across campaigns by duplication, world maps can be reused by multiple campaigns. | Campaign binding and branch duplication. Legacy records can be unbound. |
| Partial | Random-encounter table zones painted onto the map by region (by 2024 DMG style tables). | Choose a painted region and roll on its private custom table. No built-in DMG tables. |
| Partial | Session recap generator can include maps visited and pins revealed. | Map-level log and revealed pins. |
| Partial | Own notes per map and per entity, with markdown. | Journal supports notes. Inline map annotation is plain text. |
| Partial | Homebrew pack format must be able to bundle maps and asset packs. | Single-map ZIP can include a filtered personal pack. No multi-map homebrew collection. |
