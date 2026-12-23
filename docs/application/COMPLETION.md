# State of Grimoire, own pictures phase

What works, how it was checked, and what is still open. This describes version 0.15.0.

"Tested" means automatic tests with Node 22 and headless Chromium on Linux, with invented data. **Nobody has run this phase on Windows, in WebView2, on an Android device, in Firefox or Safari, with a screen reader, or on Node 24, except where CI builds the packages.**

| Feature | Now | Checked, and what remains |
|---|---|---|
| Look | Two painted themes, chapter bar, phone dock, address per chapter | Browser tests at desktop and phone sizes, contrast tests. No physical phone. |
| Campaign | Separate campaigns, dashboard, scoped search, links and exports | Browser tests. Unassigned records belong to the first campaign. |
| Records | Dossiers, relationships, citations, status and other filters, handouts. Forms and running fights ask before unsaved input is dropped | Browser tests. Timeline dates are manual. Markdown supports a subset. A handout prints in the browser, no real printer was tried. |
| Sessions and Tonight | Prepare, play and recap one session, quick note on every page, carry-over to the next session | Unit tests, and a browser test that prepares, plays and recaps a session at desktop and phone size with typed text and clicks. With 10,000 records: start 1.1 s, a change saved and drawn 0.12 s. With two windows open, the second one cannot save until it is reloaded. Its words are kept on the device and offered again. |
| NPCs | Wall of faces, a page for each person, and a generator in which every field can be locked and rolled again, with undo, portraits and links into the campaign | Unit tests, and a browser test of every button at desktop and phone size with typed text and clicks. With 10,000 records: start 0.9 s, search on the wall 25 ms, a person rolled in 48 ms and saved in 0.3 s. No tiefling portrait, one goliath and one gnome; few old women and few people with dark skin. The page says so when nobody suits. See docs/design/WANTED.md. The arrows of the browser follow a person and the wall, not the three parts of the chapter. Undo is gone after a reload, the person is not. |
| Prep | Encounter roster, XP budgets with a second look, print totals, random tables that lead to each other. The fight itself is in Combat | Unit and browser tests. The second look is a rule of thumb, not a rule of the game. |
| Combat | Turn order with party, foes and guests, turn reminders, conditions with rules, concentration, death saves, legendary and lair actions, dice, damage for many, undo, recovery after a crash | Unit tests, and a browser test that plays a whole fight at desktop and phone size, kills the window in the middle, and uses two windows at once. With 10,000 records: start 1.2 s, creature search 4 ms, a turn 20 ms. Resistances are shown beside the damage buttons, not applied. Undo is gone after the app is closed; the fight is not. |
| Characters | Party overview with rests and XP for all, a page for each character, a level on one screen, multiclassing, class resources, hooks and the spotlight, builder and import | Unit tests check levels 1 to 20 of all twelve classes against the tables in the SRD text, and multiclass spell slots. A browser test clicks and types through the chapter at desktop and phone size. With 10,000 records: start 0.4 s, the chapter 0.14 s, a character 0.05 s, a level 0.1 s. Many effects of features and feats are text to read, not numbers that change by themselves. Import does not bring used resources, and does not warn about a character of the same name. No tiefling portrait and few orcs, so two characters may share a face. |
<<<<<<< HEAD
| Gear | Illustrated cards and folio, shops with stock, keeper and haggling, treasure by level, party stash with a purse and undo. Homebrew items work in all four | Unit tests, and a browser test of every part at desktop and phone size. With 10,000 records: start 0.74 s, the chapter 0.42 s, search 4 to 11 ms, a shop 0.13 s, a treasure 17 ms. 255 pictures; other items borrow one of their kind and say so, and 48 show a symbol. See docs/design/WANTED.md. The price of the plain item is not added to a magic one that is always made from it, which is under 1% off. |
| Own pictures | The DM's own picture on every chapter, entry, creature, item and shop, and in the place of any painting of the app, with a frame to cut it in. Vault, Pictures shows them all | Unit tests, and a browser test of every button at desktop and phone size, with a pack that is opened in a clean browser. Stored as before: in the entry itself, or in a hidden Homebrew entry for something of the app. Framing again starts from the saved cut, not from the original file. A painting of the app can be replaced, not cut. Pictures are added one at a time. Dropping, pasting and pinching were not tried by hand on a real device. |
=======
| Gear | Illustrated cards and folio, shops with stock, keeper and haggling, treasure by level, party stash with a purse and undo. Homebrew items work in all four | Unit tests, and a browser test of every part at desktop and phone size. With 10,000 records: start 0.74 s, the chapter 0.42 s, search 4 to 11 ms, a shop 0.13 s, a treasure 17 ms. 254 pictures; other items borrow one of their kind and say so, and 48 show a symbol. See docs/design/WANTED.md. The price of the plain item is not added to a magic one that is always made from it, which is under 1% off. |
>>>>>>> 9a2e25f940d0dcac3fa18fa0cce8230fb98264cc
| Monsters | Card wall and folio, own pictures, dice in the stat block, Fight now, paste import, balance check | Unit and browser tests at desktop and phone sizes. The estimate was compared with all 330 SRD creatures: 71% exact, 98% within one step. It does not count control spells, lair actions or damage from reactions. 96 creatures have no picture, see docs/design/WANTED.md. |
| Library | 1,633 SRD entries and structured homebrew of eleven types | Unit and browser tests. No commercial content. Two slips in the imported rules text remain: "In sight" for Insight in the Wizard skills, and +2 beside Wisdom 13 of the Ancient White Dragon. |
| Maps | Unchanged in use, split into modules | Compared step by step with the previous build. Zooming a map with 5,000 marks is well below the smooth target. |
| Vault | Format number with upgrade backup, quick saves, shared snapshots for small changes, packs | Large packs come back exactly in tests and in the browser; a data folder near 320 MiB was not tried on Windows. Vaults and packs of all ten released versions open in tests. A vault damaged by the import fault of 0.7.0 exports again. The folder code on Windows was tested through a stand-in for the native part. |
| Packaging | Windows installer, portable program and a signed Android app from CI, preview updater | Windows: not installed or started in this phase. Android: see ANDROID.md for the emulator test. Never on a real phone. |

## Still open

Ordered by how much it can hurt.

1. **An Android app of 0.7.0 or earlier cannot hand over its campaign.** It cannot save a pack, and no update installs over it. The new app stands beside it. See [ANDROID.md](ANDROID.md).
2. **Two versions on one data folder.** Once a vault needs the large pack form, 0.7.0 takes the newest revision for a damaged one and offers an older one. Update every computer that opens the folder, and refuse that offer.
3. **A data folder with a foreign file does not open.** A file such as `2 (1).grimoirepack`, which cloud drives like to make, in Grimoire.v1 stops the vault from opening. Remove the file by hand. Fix: ignore and report unknown names.
4. **A missing data folder stops the start.** If the drive is away, the app shows an error and no way to choose another folder. Reconnect the drive at the same path and restart. Fix: a recovery page with retry, other folder and default storage.
5. **No sync between devices.** Merging per record exists as tested code, but nothing uses it. Move data with packs. Do not open one data folder from two devices at once.
6. **Two windows on one vault.** Each window keeps its own unsaved tracker values, and a save that would overwrite the other window is refused. The refused window has to be reloaded or its form copied by hand. Work in one window where you can.
7. **Importing a pack while other campaigns exist** can place a new entry in the wrong campaign when its own campaign is skipped. Check the campaign after such an import.
8. **The browser may clear storage** when the disk is full. The app does not ask for permanent storage yet.
9. Pictures that were replaced, pictures of deleted entries, original imports and the upgrade backup stay in the vault. There is no clean-up button.
10. Homebrew whose name or text was changed in 0.7.0 is read again from its text when you open it here. Check its numbers before saving. Earlier values stay in the entry's history.
11. The Windows installer is not signed. The updater checks the file against the number GitHub publishes, not against a signature.

12. **An older version drops the party from a fight.** 0.9.0 and earlier know foes only: saving an encounter there removes characters, guests, turn and log. Hit points on the sheets stay, and the entry's history has the fight. Update every device.
13. **Very large letters on a phone.** With the text size of the browser at 200%, the bars at the bottom take most of a small screen, in every chapter.
14. **An older version forgets the choices of a character.** 0.12.0 and earlier drop what was chosen at which level when they save a sheet. The numbers stay, and choices already made are not asked again. The same goes for changing the class of a sheet made before 0.13.0: choices of the new class are made by hand.
15. Links go by name. A link to a deleted entry still looks like a link and opens the search. Two people of one name are warned about when the second is made in NPCs.
16. **An older version does not show the stash, shops and treasure.** 0.13.0 has no page for them. Update every device.
17. On a screen of 320 pixels wide the bar at the top is a little too wide, in every chapter.
18. Small ones: if a window crashes and is opened again within a minute on a browser without Web Locks, its unsaved tracker values are offered only after that minute. After two failed saves in a row the message may blame another window. Text typed in a player handout preview is dropped without a question.

## Release steps

0. The secret `ANDROID_KEY` must exist, see [ANDROID.md](ANDROID.md).
1. For the next version, set it in package.json, package-lock.json, src-tauri/Cargo.toml, src-tauri/Cargo.lock and src/core/version.ts. `npm test` fails while they differ.
2. Run the tests on Node 24, then `npm run build` and the browser tests.
3. Try the Windows package with a copy of a real vault: upgrade, data folder, unplugged folder, restore. Try the Android package on a device.
4. The owner approves the merge. **Merging publishes:** a successful build of main puts a version that does not exist yet online as a preview, and a Windows copy offers it when you check for updates in Vault, or at the start if you turned that on.

## Storage and recovery

Back up with **Vault → Export full pack** before switching. On Windows choose **Vault → Choose or open data folder**. Select a local directory. Confirm a new copy or open an existing vault. Cancel and choose another folder to keep both. The old source stays intact. **Use default storage** reopens the earlier IndexedDB journal without copying changes back.

**Snapshots in default storage.** The last 20 changes can be restored. A change marked as small joins the newest snapshot when that one was made by a small change too, less than ten minutes ago. The snapshot keeps the oldest value of every entry it covers, so restoring it goes back to just before the first of those changes. Adding, removing or moving an entry, or changing a picture, always makes a snapshot of its own. The entry's own version history, up to twelve versions, may still hold steps in between. Tracker changes within ten minutes share one version there too.

**Data folder.** The selected directory contains a dedicated Grimoire.v1 directory. Keep other files out of it. Each numbered .grimoirepack is a full revision. Optional retained IDs preserve unlinked attachments. The highest revision counts. Temporary files are ignored. Writes lock the directory, check the prior digest and revision, verify a staged copy, publish without replacement and rotate the previous 20 revisions. Small changes do not share a revision here. Recovery creates a new revision. For longer retention keep separate full exports. Large vaults need extra RAM and disk space.

**On this device only.** The selected-v1.json pointer lives in app local data. Preferences, original imports and earlier IndexedDB snapshots also stay on the device. The original workbench has its own journal. If validation of the latest revision fails, review the earlier one that is offered. Keep a separate copy before any manual recovery, and never edit numbered files in place. Use one instance while moving a vault.
