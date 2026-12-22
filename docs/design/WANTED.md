# Wanted plates
Slots left empty because nothing good and verifiably CC0 was found. `src/ui/art.ts` returns `undefined` for them and pages leave the space out.

| Slot | Work wanted | Where |
|---|---|---|
| `emptyFor('Legal')` | None needed. The page always has content | |
| Unicorn | A calm unicorn, for example from the Unicorn Tapestries. Dürer's shows an abduction, so it was dropped | Met, The Cloisters |
| Snakes other than constrictors | An adder or viper from a natural history. The one we had carries a human head | Biodiversity Heritage Library |
| Giants, elementals, oozes, constructs, plants, most aberrations | Bestiary or grotesque prints. They show a type symbol for now | Aberdeen Bestiary, Commons |
| Dragons by colour | Only red, blue, black and green have their own print. The rest share one study | Harley MS 3244, Commons |
| Large plates beside stat blocks | Only the hydra has one | Met, Commons |

The Met's image host and Wikimedia's upload host were not reachable when the library was built, and Commons answered 429.
To add a plate, add an entry to `docs/design/art.json` and run `scripts/art.py fetch`, then `build`.
