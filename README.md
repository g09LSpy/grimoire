# Grimoire

A single-owner fantasy campaign journal and manual cartography app. Starts empty. No AI generation, external libraries or analytics. The front end is index.html with inline CSS and JavaScript. The Python server serves only named assets and a revision-checked journal endpoint.

## Run

Use Python 3.10+ as an unprivileged user in a writable private folder. On Windows PowerShell, run these commands from the repository directory.

```powershell
$env:GRIMOIRE_PASSWORD = (Get-Credential -UserName dm -Message 'Choose a unique password of at least 16 characters').GetNetworkCredential().Password
python Grimoire.py
```

On Linux in Bash (including Debian LXC)

```bash
read -rsp 'Password (16+ characters): ' GRIMOIRE_PASSWORD
export GRIMOIRE_PASSWORD
python3 Grimoire.py
```

Open http://127.0.0.1:8787 and log in as dm. Use the same password when restarting. For Android and Windows on the same journal, configure a private authenticated HTTPS reverse proxy on the same host, forwarding the whole origin to localhost port 8787 with Authorization preserved. Keep private, never expose the development server directly. Use Install Grimoire or the browser install menu. Opening requires a connection. Local data persists per browser and origin.

## Data

Enable Sync now on your main device first, then connect a second device. Sync uses one entire journal, no automatic merging. Back up before replacing/importing a journal. Export JSON before switching hosts, import on the new host and then enable sync. Keep journal.json and exports private. Avoid large images as local storage is limited. The Python server accepts up to 25 MB per write. Never serve this directory as a static public folder.

## Smoke tests

Run node test.cjs with Node 22+ for simulated DOM and storage tests. Verify device installation, printing and sync separately.

## 0.5 · Working with the editors

- Map → + Map. Choose World, Region, Town, Dungeon, Battle or Parchment and assign a parent. Dimensions represent one inch per cell at print size. A 14 by 20 dungeon fits four 7 by 10 A4 tiles. Print portrait at actual size, test the first square with a ruler, and disable headers and footers.
- Trace a shore with Land. Drag Mountain or Forest for a chain of symbols. Street places houses on both sides. Room and Corridor merge their interiors. Select size before placing, then use Move, Erase and Undo. Only the Pin tool allows drag scrolling on the canvas. Pins are private. Everything visible on the canvas including labels appears in PNG and tile output. Check visible layers before sharing.
- Characters → Build a hero uses 2014 level-one suggestions, optional point buy and custom entries. Skill selections are manual. Check bonus choices, class and race traits, gear, armored AC, spells and multiclass changes against your own rulebook. Open the sheet and save to keep the hero. A blank sheet supports existing heroes and homebrew.
- Campaign index searches across chapters. Use [[Exact title]] in notes to establish references. Update them if the target title changes. Player handouts print just that field. Printing the full note can include secrets.
- Gear uses pounds and gp per unit. Prep uses totals per batch and euros per kg. Summaries cover the whole chapter. Blank values contribute zero except item quantity, which defaults to one.

### Workflow references

| Area | References and design decisions |
| --- | --- |
| Drawing | [Dungeondraft](https://dungeondraft.net/) and [Dungeon Scrawl](https://www.dungeonscrawl.com/about) informed connected rooms, wall treatment and snap. [Wonderdraft](https://wonderdraft.net/) and [Canvas of Kings](https://store.steampowered.com/app/2498570/Canvas_of_Kings/) informed coastlines, paths and asset placement. All symbols are original vector drawings. |
| Characters | [D&D Beyond](https://www.dndbeyond.com/characters/builder) and [Roll20](https://help.roll20.net/) informed guided entry, editable sheets and grouped values. |
| Story and sessions | [Sly Flourish](https://slyflourish.com/eight_steps_2023.html) informed scene, opening and clue prompts. |
| Items, monsters, miniatures | [Kanka](https://docs.kanka.io/en/latest/features/inventory.html), [Improved Initiative](https://improvedinitiative.app/), [Paint Pad](https://paintpad.app/) informed ownership, short stat summaries and painting records. |

Tests simulate browser behavior. They do not measure screen layout, paper size, pen precision or cloud availability.
