# Grimoire

A private, offline-first campaign journal for one DM. The new dashboard uses TypeScript, Web Components, Vite and IndexedDB. No analytics, accounts or AI generation. Windows and Android share the same bundle through Tauri 2. The native packages are development builds.

## Build

Use Node 24. Run `npm install`, `npm test` and `npm run build` before starting the host. For a dependency-free local preview, run `node scripts/build.mjs --offline` instead. Both builds create dist. Without a build the host opens the original workbench. Restart the host after rebuilding.

## First use

Open the dashboard once online and let the offline cache finish. Start a campaign or choose **Import notes or journal**. Select a journal.json, a version 1 export, a pack, or a Markdown or text file. You can also paste notes with headings such as `NPC: Keeper`, `Location: Old gate` or `Session 2: Night watch`. Review the titles and categories before adding entries. Check the flagged character choices. Import is additive. Reimporting legacy data can create duplicates.

Use Ctrl/Cmd+K for private search. Open any entry for notes, tags, attachments, version history and pinning. In Vault export a complete .grimoirepack to separate storage. Packs are unencrypted and include DM secrets and version history. Local snapshots cover the last 20 changes. Original imports are kept in the same browser profile. Clearing site data removes these copies too. Each origin, browser and native installation has its own vault.

**Compatibility** · Vault opens the original workbench for cartography, equipment, sheets and printing. It has separate storage. Transfer its changes via JSON. The new vault does not send anything to the old sync endpoint. Per-record merge code is in development. Pairing, signed updates and production distribution are pending.

See [licenses](LICENSES.md), [credits](ASSETS.md), [rules pipeline](src/data/README.md) and [pack format](src/packs/README.md). CI runs tests on push, then builds Windows and Android on main and tags. For the browser test use `npx playwright install chromium` and `node tests/browser.mjs` after a production build.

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

## Original workbench data

Enable Sync now on your main device first, then connect a second device. Sync uses one entire journal, no automatic merging. Back up before replacing/importing a journal. Export JSON before switching hosts, import on the new host and then enable sync. Keep journal.json and exports private. Avoid large images as local storage is limited. The Python server accepts up to 25 MB per write. Never serve this directory as a static public folder.

## Smoke tests

Run node test.cjs with Node 22+ for simulated DOM and storage tests. Verify device installation, printing and sync separately.

## 0.5 · Working with the editors

- Map → + Map. Choose World, Region, Town, Dungeon, Battle or Parchment and assign a parent. Dimensions represent one inch per cell at print size. A 14 by 20 dungeon fits four 7 by 10 A4 tiles. Print portrait at actual size, test the first square with a ruler, and disable headers and footers.
- Trace a shore with Land. Drag Mountain or Forest for a chain of symbols. Street places houses on both sides. Room and Corridor merge their interiors. Select size before placing, then use Move, Erase and Undo. Only the Pin tool allows drag scrolling on the canvas. Pins are private. Everything visible on the canvas including labels appears in PNG and tile output. Check visible layers before sharing.
- Characters use editable sheets. Check imported species, background, origin feat and proficiency choices.
- Campaign index searches across chapters. Use [[Exact title]] in notes to establish references. Update them if the target title changes. Player handouts print just that field. Printing the full note can include secrets.
- Gear uses pounds and gp per unit. Prep uses totals per batch and euros per kg. Summaries cover the whole chapter. Blank values contribute zero except item quantity, which defaults to one.
