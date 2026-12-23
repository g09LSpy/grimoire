# Grimoire packs

A .grimoirepack is a private, unencrypted ZIP32 archive. It may contain DM secrets, including older versions. Use exportPack and importPack from pack.ts. Import returns a detached selection. The caller must resolve conflicts and save records and assets together in a backed-up transaction.

The first entry is manifest.json in UTF-8 with version 1, an array of records and an array of asset descriptors (id and type). An optional number `format` says which record format the pack holds: 2 now, 1 when it is absent. A pack with a higher number is refused. Asset n, counting from one, is stored as assets/n.bin. Only image/png, image/jpeg and image/webp are supported. IDs are stable and never used as file paths. References in attached notes and retained history are included with the selection.

The reader accepts only the writer's deterministic ZIP subset, with STORE, fixed date 1980-01-01, no extensions and matching local and central headers. Repacking with a generic ZIP manager can make the archive unreadable. CRC-32 detects accidental damage. It does not authenticate a source. For version 1 the reader caps packs at 128 MiB, manifests at 32 MiB, records at 20,000 and attachments at 4,095.

## Version 2, for large vaults

A selection that does not fit in version 1 is written with `"version": 2, "format": 3`. Everything that fits keeps version 1, which 0.7.0 opens. 0.7.0 refuses version 2, and 0.8.0 says that the pack is newer.

The manifest then holds counts instead of records: `records`, and `shared` and `parts`, the numbers of text entries. After it come the shared entries, the part entries and the attachments, all named assets/n.bin. A text entry is a JSON list of about 16 MiB.

- A shared value is a picture as a data URL, or a chart as `{value, refs}`. Each is stored once.
- A part is a record as `{value, refs}`.
- A ref is `[number of the shared value, ...path]`. The value at that path is null in the file and is replaced on import. Charts may refer to pictures only.

The limits are 1 GiB for a pack, 320 MiB in a Windows data folder, 200,000 records, 60,000 attachments, 256 MiB for one text entry and 1 GiB of characters for restored charts. The writer leaves charts in place that would go over the last one.
