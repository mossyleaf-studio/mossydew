# Moss Mysteries

An optional logic puzzle (Settings switch). Someone has been found dead in a house full of guests. A generated floor plan has one possible solution, and each completed task reveals one clue. The player places everyone on the plan and accuses the murderer.

## Sub-features

- `switch` Settings switch `Moss Mysteries`. Off: new clues stop but the open case stays. The section tab `Mysteries` shows only while it is on.
- `off-state` `/mysteries` while off says `Moss Mysteries is off, so completed tasks reveal no clues.` with `Turn it on in Settings`.
- `open-case` `Open a case` / `Open a new case` (after a solved one) draws a floor plan (`Drawing up the floor plan…`). The first case a player ever opens is a gift: every clue already shown, so it can be solved at once.
- `progress` `N of M clues revealed`, `N cases solved`, a notice `A new clue is waiting in Moss Mysteries.` after a task is completed.
- `people` palette `People`: a token per person (woman or man), the `victim` tag, `N of M placed`, `Placing <name>: tap a square, or pick <name> again to cancel.`
- `floor-plan` grid with `North` label: tap a square to place the picked person; with nobody picked tap to cross a square out; arrow keys move between squares. Squares announce room and furniture (`A1, Library, Bookcase (blocks the square)`); seats allow a person, other furniture blocks.
- `clear-crosses` `Clear crosses`.
- `board-rules` list `Board rules`: sentences true for the whole plan.
- `clues` list `Clues`: one clue per person, revealed ones as sentences, locked ones `Complete a task to reveal this clue.`, `N more clues are locked...`; `No clue yet. Complete a task to reveal the first one.`
- `accusation` `Accusation`: `Suspects`, `Accuse`, refused with `Place everyone on the plan first.` or `Choose who you accuse.`; a wrong accusation costs nothing.
- `verdict` `Case solved`, `<name> did it.` and the story sentence.
- `how-to-play` fold `How to play`: grid, murderer, furniture, directions, terms, counts, clues, board, marks, accusation.

## How to get to it (user POV)

- Settings, switch `Moss Mysteries`, then Garden, tab `Mysteries` (`/mysteries`). With the switch off the URL still opens the off-state.
- The clue notice appears after completing a task while a case is open.
- `Open a new case` appears only after a case is solved.

## Driving it with verify

Preconditions: `verify reset`.

```
.claude/skills/verify-mossydew/scripts/verify run .claude/skills/verify-mossydew/steps/mysteries.mjs
```

- **Journey drives.** The off state, switching on, opening a case (board, people, board rules against `/api/mystery`, clue count, accusation refusal, `How to play`), placing a person, crossing a square, an arrow key, `Clear crosses`, completing a task then seeing a clue, switching off.
- Handles: `getByTestId('open-case' | 'board' | 'person' | 'cell' | 'board-rule' | 'clue' | 'rules' | 'accuse' | 'suspect' | 'verdict' | 'board-status' | 'gender')`.
- **Not driven.** `Turn it on in Settings` is shown but not followed; the locked clues and the new-clue notice (the first case shows every clue); `N cases solved`, `Accuse`, `verdict` and `Open a new case` (solving needs a placement that satisfies every clue); the squares' spoken names.

## Gotchas

- With the gift case no clue is locked: it reads `8 of 8 clues revealed`, and the `Complete a task to reveal this clue.` text, `N more clues are locked...` and the clue notice only appear on a later case.
- Squares with blocking furniture are `aria-disabled`: the first cell may be one.
- Solving a case needs every clue and a valid placement.
- Marks and crosses are saved to the account (the notes endpoint) and survive a reload.
