# Wanted pictures
Slots left empty because nothing good with a licence we can check was found. `src/ui/art.ts` returns `undefined` for them, and pages show a type symbol or leave the space out. No creature borrows the picture of another kind.

| Slot | Work wanted |
|---|---|
| 149 of 330 rule-book creatures | Mostly oozes, constructs, giants, fiends, aberrations and swarms |
| Dwarf, halfling, gnome, orc, goliath, tiefling and dragonborn portraits | Wesnoth has dwarves and orcs, but only under the GPL |
| Items | No item pictures yet. Flare's icons are 64 pixels wide |
| Unicorn | A calm one. Dürer's shows an abduction, so it was dropped |

To add a picture, add an entry to `docs/design/art.json`, then run `python3 scripts/art.py fetch <work folder>` and `build <work folder>`.
