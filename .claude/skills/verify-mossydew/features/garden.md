# Garden: Greenhouse, Herbarium, level-up

Each level crossed (150 XP) adds a random moss to the herbarium. Mosses grow in a greenhouse that never produces on its own: completed tasks bring dew, the bigger the greenhouse the more each task brings, and dew buys upgrades and field trips.

## Sub-features

- `greenhouse` title `Greenhouse`, subtitle `Glasshouse level N · N pots · N dew yield per task`, four tiles: `Dew`, `Yield` (`N / task`, `Potted mosses: N`), `Pots` (`1 / 2`), `Watering` (`× 2`).
- `pots` table `No. | Moss | Rarity | Yield | Planted`: `Plant a moss`, `Change`, `Unplant <name>`, locked row `Opens at glasshouse level N`.
- `plant-dialog` `Plant a moss in pot N` lists the mosses owned (`in pot N` for those planted); `No moss to plant yet` with `Open the herbarium` when none.
- `facilities` Glasshouse (more pots), Misters (+10% yield per level), Rain barrel (watering multiplier): level `1 / 11`, `Now → next`, cost, `Upgrade` with confirm `Upgrade the <facility> to level N?`, `N dew spent · <what the level brings>`, `Levels never drop, so this cannot be undone.`, button `Upgrade for N dew`, `N dew short`, `Max level`. The open confirmation keeps the level and price it opened with; if the facility was upgraded elsewhere meanwhile, confirming shows `Your greenhouse changed, so nothing was spent.`, and any refused upgrade refreshes the page.
- `expedition` `Field trip`: cost formula, `Set out`, `N mosses left to find`; the dialog `Back from the field` with the new moss, shown only if the player is still on the Greenhouse when the answer arrives.
- `dew-sources` `Where dew comes from`: per quadrant base, greenhouse bonus, total, with the formula.
- `herbarium` title `Herbarium`: moss cards (photo, `No. N`, rarity Common to Very rare, name, note, `Collected <date>`, `Photo: <attribution>`), `N mosses left to find` with empty slots, `Your herbarium is empty for now...`, the rarity note.
- `level-up` dialog `Level N` with the flipping moss card and `A common moss joins your herbarium.`, `Continue`; many mosses at once `N mosses join your herbarium.`; `Your herbarium is complete` at the end. Motion stops with reduced motion.
- `shared-goal-moss` a reached shared goal gives everyone dew and a moss (see Friends).

## How to get to it (user POV)

- Rail `Garden` (Greenhouse), the dew number on the rail, section tab `Herbarium`, the `N of 48 mosses` link on the rail.
- Plant dialog: `Plant a moss` or `Change` on a pot. Upgrade and expedition: the Facilities and Expedition blocks.
- Level-up: completing the task that crosses the level, on any list.
- `Plant a moss` is disabled while the herbarium holds nothing to plant; locked pots open with the Glasshouse.

## Driving it with verify

Preconditions: `verify reset`.

```
.claude/skills/verify-mossydew/scripts/verify run .claude/skills/verify-mossydew/steps/garden.mjs
```

- **Journey drives.** The greenhouse page, the Change and Plant dialogs, the herbarium and the rail's moss link; completes one Plant task and cancels the Glasshouse upgrade (Misters still disabled); completes a second, upgrades and reads `greenhouse`; completes tasks up to level 3 and checks the reveal and `2 of 48 mosses`; plants and unplants in pot 2.
- Handles: `getByTestId('dew-balance' | 'yield' | 'watering' | 'expedition' | 'pot-N' | 'facility-glasshouse' | 'facility-misters' | 'facility-rain_barrel' | 'dew-source-<quadrant>' | 'species-card')`, `[data-test^=plant-]`.
- **Not driven.** choosing a moss through `Change`; upgrading `Misters` or `Rain barrel` and `Max level`; `Set out` (150 dew, more than the journey earns); the `dew-sources` figures; the empty herbarium and `No moss to plant yet`; several mosses at once, `Your herbarium is complete` and reduced motion; `shared-goal-moss`.

## Gotchas

- The locked pot row has no handle: match its text.
- Upgrades cost 80, 100 and 150 dew; without enough the button is disabled.
- A level-up changes the account for good: `verify reset`.
