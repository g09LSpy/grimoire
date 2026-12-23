# Grimoire

A private, offline-first campaign journal for one DM running D&D 2024. TypeScript, Web Components, Vite and IndexedDB. No accounts, analytics or AI generation. Windows and Android share the same bundle through Tauri 2. The native packages are development builds. What is tested and what is still open is listed in [docs/application/COMPLETION.md](docs/application/COMPLETION.md).

## What is inside

- **Two looks.** Moonlight with crimson and gold, or vellum by day, with a painting for every chapter. The chapters are in a bar along the top. On a phone, four are at the bottom and the rest are under **All**. Switch themes and the drifting embers in **Vault**.
- **Campaign journal.** People, places, quests, scenes, sessions and preparation, linked to each other. Status and other filters, private notes, version history, player handouts with a preview.
- **Combat.** The party and the monsters in turn order, with hit points, conditions and their rules, death saves, dice and undo. A fight survives a restart.
- **Sessions.** Prepare an evening, play it from one page on Campaign with the party, scenes, secrets and a quick note (J), and turn the log into a recap.
- **Characters.** The party at a glance, a page for each character, and levels 1 to 20 with multiclassing and class resources.
- **Gear.** Illustrated item cards, shops with a keeper and prices, a treasure generator and the party stash. Your homebrew items are in all of them.
- **NPCs.** Make up a person with a face, a voice, a secret and ties to your campaign. Lock what you like and roll the rest.
- **Random tables.** Your own, ready-made ones and those of the rule book. A line can roll on another table.
- **Library.** Monsters, equipment, magic items, spells and rules from SRD 5.2.1, offline.
- **Homebrew.** A guided form for monsters, spells, items, recipes, species, classes, subclasses, backgrounds, feats, conditions and tables. Your entries work in search, encounters, maps, character sheets, crafting and packs. **Duplicate and modify** starts from an existing entry.
- **Characters.** Guided, quick or manual creation. At the table the sheet tracks Hit Points, spell slots, Hit Dice, death saves, conditions, counters and rests. **Party stash** in Gear shows who carries what.
- **Maps.** Worlds, towns, dungeons and battle maps. See the [map guide](docs/maps/USER-GUIDE.md).

## Build and test

Use Node 24.

```
npm ci
npm test                                 unit and storage tests, a few seconds
npm run build                            creates dist
npm run test:browser                     needs a build, runs every browser test
npm run test:browser -- maps vault       only the tests with these words in their name
npm run build:offline                    builds without installed dependencies
node tests/benchmark-vault.mjs           loading, searching and saving 10,000 entries
```

For the browser tests run `npx playwright install chromium` once, or set `CHROMIUM` to the path of an installed one. `GRIMOIRE_TEST_BASE` sets the first port and `GRIMOIRE_TEST_JOBS` how many run at the same time. Restart the host after rebuilding. Without a build the host opens the original workbench.

CI runs the tests and browser tests on every push, then builds Windows and Android on main and tags.

## First use

Open the dashboard once online and let the offline copy finish. Start a campaign, or choose **Bring in a campaign** and select a journal.json, a version 1 export, a pack, or a Markdown or text file. You can also paste notes with headings such as `NPC: Keeper`, `Location: Old gate` or `Session 2: Night watch`. Review the titles and types before adding them, and check the character choices that carry a review mark.

Importing only adds. When you bring in the same workbench journal again, entries you already have are recognised and start unticked, so only new ones are added. An entry is not recognised if its title was changed during the first import. For a pack with entries you already have, choose between keeping yours and importing separate copies.

Ctrl/Cmd+K searches everything, private notes included.

## Backups

- **Vault → Export full pack** writes one .grimoirepack with all campaigns. Keep it on another drive. Packs are not encrypted and contain DM secrets and version history.
- **Vault → Recovery** lists the last 20 changes. Small ones, such as ticking tasks or tracking damage, share one line for ten minutes. Restoring goes back to just before that line, for all campaigns, and can itself be undone.
- The first start of a version with a new storage format makes a full copy of the vault, also listed under Recovery. It stays there.
- Imported originals are kept in the same browser profile. Clearing site data removes everything named here except your exported packs. Every browser, address and installed app has its own vault.
- A full pack holds up to 1 GiB, a Windows data folder 320 MiB. **Vault** shows how much is used and warns at three quarters. Read [what is still open](docs/application/COMPLETION.md) before you rely on it.
- On Android a pack is saved with the system's own dialog and read back to check it. See [Android builds and updates](docs/application/ANDROID.md).

## Original workbench

**Vault → Open workbench** still opens the old page, with its own separate journal. Its trackers, character sheets, totals, handouts and map pictures now exist in the new app. To move over, export its JSON and bring it in. An imported character offers **Rebuild as a full sheet**, and every original field stays on the entry. The new vault sends nothing to the old sync address. Syncing the new vault between devices does not exist yet.

See [licenses](LICENSES.md), [credits](ASSETS.md), [rules pipeline](src/data/README.md) and [pack format](src/packs/README.md).

## Run the host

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

Open http://127.0.0.1:8787 and log in as dm. Use the same password when restarting. For access from other devices, configure a private authenticated HTTPS reverse proxy on the same host, forwarding the whole origin to localhost port 8787 with Authorization preserved. Keep private, never expose the development server directly. Use the browser install menu. The first visit requires a connection. Each device has its own local data.

## Original workbench: sync and data

This section and the next two are about the old page only. Enable Sync now on your main device first, then connect a second device. Sync uses one entire journal, no automatic merging. Back up before replacing/importing a journal. Export JSON before switching hosts, import on the new host and then enable sync. Keep journal.json and exports private. Avoid large images as local storage is limited. The Python server accepts up to 25 MB per write. Never serve this directory as a static public folder.

## Original workbench: smoke tests

`node test.cjs` runs simulated DOM and storage tests, and is part of `npm test`. Verify device installation, printing and sync separately.

## Original workbench: working with the editors

- Map → + Map. Choose World, Region, Town, Dungeon, Battle or Parchment and assign a parent. Dimensions represent one inch per cell at print size. A 14 by 20 dungeon fits four 7 by 10 A4 tiles. Print portrait at actual size, test the first square with a ruler, and disable headers and footers.
- Trace a shore with Land. Drag Mountain or Forest for a chain of symbols. Street places houses on both sides. Room and Corridor merge their interiors. Select size before placing, then use Move, Erase and Undo. Only the Pin tool allows drag scrolling on the canvas. Pins are private. Everything visible on the canvas including labels appears in PNG and tile output. Check visible layers before sharing.
- Characters use editable sheets. Check imported species, background, origin feat and proficiency choices.
- Campaign index searches across chapters. Use [[Exact title]] in notes to establish references. Update them if the target title changes. Player handouts print just that field. Printing the full note can include secrets.
- Gear uses pounds and gp per unit. Prep uses totals per batch and euros per kg. Summaries cover the whole chapter. Blank values contribute zero except item quantity, which defaults to one.
