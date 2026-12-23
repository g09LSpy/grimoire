# Grimoire packs v1

A .grimoirepack is a private, unencrypted ZIP32 archive. It may contain DM secrets, including older versions. Use exportPack and importPack from pack.ts. Import returns a detached selection. The caller must resolve conflicts and save records and assets together in a backed-up transaction.

The first entry is manifest.json in UTF-8 with version 1, an array of records and an array of asset descriptors (id and type). An optional number `format` says which record format the pack holds: 2 now, 1 when it is absent. A pack with a higher number is refused. Asset n, counting from one, is stored as assets/n.bin. Only image/png, image/jpeg and image/webp are supported. IDs are stable and never used as file paths. References in attached notes and retained history are included with the selection.

The reader accepts only the writer's deterministic ZIP subset, with STORE, fixed date 1980-01-01, no extensions and matching local and central headers. Repacking with a generic ZIP manager can make the archive unreadable. CRC-32 detects accidental damage. It does not authenticate a source. The reader caps packs at 128 MiB, manifests at 32 MiB, records at 20,000 and attachments at 4,095.
