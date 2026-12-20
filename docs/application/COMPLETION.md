# Grimoire 0.7.0 preview

| Feature | Change from 0.6.0 | Verification and remaining work |
|---|---|---|
| Campaign | Single dashboard now supports separate campaigns and scoped search, links and exports | Browser switch and isolation passed. Legacy unassigned records belong to the first campaign. |
| Records | Extended shared journal with dossiers, typed relationships, citations, NPC duplication, story, world and sessions | Browser rename, backlink and event recap passed. Timeline dates are manual. Markdown supports a subset. Note draft recovery is session-only. |
| Prep | Encounter roster, XP budgets, tracker and templates alongside tasks | Browser budget, round and defeated creature passed. Creature tracking only. |
| Characters | Extended creator with starting level, portrait, inventory and trackers | Browser creation and advancement passed. DM input needed for resources, overrides, multiclass decisions and other advanced choices. |
| Library | Structured browsing and homebrew based on 1,633 pinned SRD entries | Parser and browser tests passed. No commercial additions. Habitat unavailable. Crafting estimates need DM review and materials are tracked manually. |
| Vault | Folder authority, validated import, recovery, scoped campaign and full vault packs | IndexedDB and simulated bridge tests passed. Native picker and physical drive tests outstanding. |
| Shell | Responsive rail, keyboard navigation and global search | Browser checks at desktop and phone sizes. Physical Android testing outstanding. |
| Packaging | Existing Windows and Android push jobs, preview updater | Windows linker unavailable locally. Check push run for package and release status. |

## Storage and recovery

Back up with **Vault → Export full pack** before switching. On Windows choose **Vault → Choose or open data folder**. Select a local directory. Confirm a new copy or open an existing vault. Cancel and choose another folder to keep both. The old source stays intact. **Use default storage** explicitly reopens the prior IndexedDB journal without copying changes back.

The selected directory contains a dedicated Grimoire.v1 directory. Keep other files out of it. Each numbered .grimoirepack is a full revision using the validated ZIP32 manifest v1 format. Optional retained IDs preserve unlinked attachments. The highest revision is authoritative. Temporary files are ignored. Writes lock the directory, check the prior digest and revision, verify a staged copy, publish without replacement and rotate the previous 20 revisions. Recovery creates a new revision. For longer retention keep separate full exports. Limits are 128 MiB per revision, 32 MiB for the manifest, 20,000 records and 4,095 assets. Large vaults need extra RAM and disk space.

The device-local selected-v1.json pointer lives in app local data. Preferences, legacy raw import originals and earlier IndexedDB snapshots stay device-local. The legacy workbench remains separate. If the drive goes offline, reconnect it at the original path and restart. If validation fails, review the offered earlier revision. Preserve a separate copy before manual recovery. Never edit numbered files in place. A missing or unreadable folder blocks startup. Use one instance during relocation. No remote storage or synchronization.

