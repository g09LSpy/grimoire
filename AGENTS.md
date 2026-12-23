# Grimoire
A private Dungeon Master app for Windows and Android. TypeScript, Web Components, Vite, IndexedDB, Tauri 2. Node 24.

## Commands
`npm ci`, `npm test`, `npm run build`, then `npm run test:browser` (add names to filter, for example `npm run test:browser -- campaign`). Set `CHROMIUM` to use an installed browser. `npm run build:offline` builds without dependencies.

## Rules that do not bend
- Data is sacred. Back up and test migrations before changing a storage format. Vaults and packs from every released version must still open. Upgrade fixtures live in `tests/fixtures`.
- The repository is public. Never commit campaigns, notes, maps, keys, passwords, exports or private planning. Test data is invented.
- DM only. Offline first. No accounts, analytics or AI generation inside the app.
- 2024 rules: SRD 5.2.1, homebrew, and original or openly licensed material. Never copy commercial text or art. Record the source and licence of every asset in `ASSETS.md`.
- Every record keeps its private notes, history, links, tags, owner and revision.
- Do not remove a working feature without telling the owner. Never report something as working without having seen it work.

## Targets
Start-up under 2 s, search under 100 ms at 10,000 records, smooth maps at 5,000 objects. Measure them.

## Order of work
1. Audit, research and art direction (done: Folio, with a vellum day theme).
2. Foundation (done): upgrade tests, design system, homebrew schema, split files, performance, old workbench features moved over.
3. One tab per phase. Monsters, Combat, Campaign, Sessions, Prep, NPCs, Characters, Gear and Maps are built. Stop after each phase with screenshots and what changed.
4. Sync, packaging and a full review.

Work on a branch in small commits with a changelog entry. The owner approves every merge to main. Each diff gets a read-only review by someone who did not write it. Agents working at the same time must not share files.
