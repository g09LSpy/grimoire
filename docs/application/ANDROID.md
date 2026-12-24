# Android builds and updates

Android installs an update only when it carries the same signature as the app that is there. Up to 0.7.0 every build had a signature of its own, so no update could install. From 0.8.1 on every published build is signed with one key.

## The key

- It is in the repository secret `ANDROID_KEY`, as one line: password, colon, PKCS12 keystore in base64, which holds one key.
- The public fingerprint is in `src-tauri/android-certificate.sha256`. `scripts/sign-apk.sh` refuses any other key.
- **Keep two copies outside GitHub.** GitHub never shows a secret again. When the key is lost, no installed app can be updated any more. Anyone who has it can make an update that phones accept.
- Never put it in the repository.

Without the secret the workflow still builds, but has no Android file, and a release has none either.

**Make the key:** run `scripts/android-signing.ps1` in Windows PowerShell on your own computer. The line is then on the clipboard and in Documents. The fingerprint that it shows is public. Put that in `src-tauri/android-certificate.sha256`. The key that this file named until 0.19.0 was lost before any app was published with it. Once an app is published, never make another one.

**Set the secret:** open Settings → Secrets and variables → Actions → New repository secret on GitHub. Name it `ANDROID_KEY`, paste the whole line and save. Do this before a merge to main. A version that was published without Android does not get it later.

## Coming from 0.7.0 or earlier

The new app is called `io.github.g09lspy.grimoire`. The older ones ended in `.debug`, so both stand side by side and the old one keeps its data. **Do not remove the old app before its campaign is in the new one.**

The old app cannot save a pack on Android: its web view ignores downloads. If a campaign exists only there, it can be read out over USB with `adb shell run-as io.github.g09lspy.grimoire.debug`, because those were debug builds. This has not been tried yet.

## Maps

On Android, `src/features/maps/viewer.ts` takes the place of the map editor. It shows maps and changes nothing in them. `tests/viewer.browser.mjs` runs it at the size of a phone, with touch.

## Test

Run the workflow by hand on a branch. The job `android-update` starts an emulator, installs a build, brings in an invented campaign through the file chooser, saves a full pack through the save dialog, reads that pack, tries an update with a foreign signature, opens the map and its player view, updates in place and compares every record. Then it pairs with a laptop that the test plays (`tests/peer.mjs`), over the real connection, and syncs twice. It passed on 23 December 2026 with Android 14. It uses throwaway keys and an x86-64 build with the inspector on. The published ARM64 file itself is not started anywhere.
