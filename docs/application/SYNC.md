# Sync between laptop and phone

## Parts

| Part | Where |
|---|---|
| Connection: finding, pairing, encryption | `src-tauri/link`, used by `src-tauri/src/sync.rs` |
| Comparing, messages, order of saving | `src/sync/exchange.ts`, on top of `src/sync/merge.ts` |
| What a device remembers, and backups | `src/sync/memory.ts`, database `grimoire-sync` |
| Pairing, questions, when it happens | `src/app/sync.ts` |

## Connection

The phone listens on port 47621 while the app is in view. The laptop looks for it, so Windows never has to let anything in, also not on a public network. The laptop tries the last address, calls on every local network, and tries every address beside its own when you press **Sync now** or pair. Only private addresses are answered.

Pairing uses SPAKE2 with the code, so who listens in has nothing to guess with, and each guess takes a new connection. The laptop makes a new code after five wrong ones. The key goes into a Noise handshake (XXpsk3) in which both learn each other's lasting key. After that every session is Noise XX, and both refuse any other device. Strangers get five seconds and small packets, each beside the others, so they do not hold up the phone. The keys are in `pair.txt` in the data folder of the app and never reach the page.

## Comparing

Both keep all entries as they were after their last sync, under the ID of that sync. The laptop does a three-way comparison and tells the phone what to do.

- An entry that is missing counts as deleted only if it was there at the last sync.
- Devices without a common sync look for a common version in the history of each entry, for example after a pack.
- What needs a decision stays out of the new point, so it is compared with the old one again until it is answered. An answer names both versions that it was given for. If either changes first, the DM is asked again.
- When the phone never confirmed a sync, the laptop still knows what it saw then, so what it deleted since does not come back.
- Two devices without a single entry in common only sync right after pairing.
- Pictures are only added. Their content never changes under the same ID.

## Saving

Nothing is written until everything has arrived. Then the laptop makes its backup and saves, and after that the phone. If the connection breaks in between, the laptop is one sync ahead. The laptop keeps the point before, and the next sync starts from there. If nothing changed on either device, nothing is written.

`tests/exchange.test.mjs` breaks the connection at random messages in 60 made-up histories and checks that both end up the same and no text is lost.
