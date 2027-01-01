# ADHD mode

A per-user switch in Settings, off by default. When on, Today becomes a calm screen with one task to do now, and touch-first helpers appear for sorting, starting and planning. When off, MossyDew is unchanged.

## Sub-features

- `switch` Settings switch `ADHD mode`, saved at once; `<html>` gets `data-adhd="on"`. Switching on opens the sheet `ADHD mode is on` (Next up, Focus, A lighter day, No guilt) with `Got it`; the button `What ADHD mode changes` reopens it.
- `next-up` the card on Today: project, title, a reason line, `Start`, `Done`, `Tomorrow`, `Swap`. While a timer runs it shows the bar, the time left and `Back to it`.
- `done-line` `N done today` under the card.
- `pick-one` card `Pick one for today` with `Today` and `Not now` when nothing is planned, then `Open the inbox` or `Sort the inbox`.
- `calm-list` the other tasks of today with the quick buttons `Do next` and `Tomorrow` on each row, and the fold `Everything else today (N)`.
- `day-budget` `About 2 h planned.`, `N tasks have no duration`, `A full day.`, `Move something?`, `Maybe “<title>” (<duration>)?`, `Move to tomorrow`, `No, keep my day`.
- `low-energy` chip `Low energy today` in the header (pressed state), line `Low-energy day: small steps count.`, favours small tasks.
- `fresh-start` `Waiting from earlier days` with `Fresh start`: sheet with `Bring them all to today`, `Spread them over the next days`, `Unplan them`, each with a toast and `Undo`.
- `sort-duration` the `How long will it take?` row on the sorting page (see Today and Inbox).
- `select-undo` in select mode (header button `Select`, see tasks.md), the bar's `Complete` keeps rows in place with an `Undo` toast.
- `row-menu-extras` row menu `Focus`, `Make it smaller`, `Make it a subtask of…`.
- `step-sheet` `Make it smaller`: `What's the very first step?`, chips (`Open the file`, `Gather what I need`, `Write one rough sentence`, `Send one message`, `Put it on my desk`, `Get my things out`), `Or type your own`, `Add`, `Done`, `That's plenty. Start with the first one.` `Done` sits in the footer; closing with a step typed and not added asks `Leave without saving?`.
- `parent-sheet` `Make it a subtask of…` lists open tasks or `There's no other open task to put it under.`
- `focus` page `/focus/<id>`: project, title with its ⋯ `More actions for “<title>”` (`Edit`, `Make it smaller`, `Make it a subtask of…` or `Make it a standalone task`, the matrix choices, `Delete task`), `Due today` (never red), `Next step` with `N / M steps done`, after the last step `That was the last step. Is “<title>” done?` (`Not yet`, `Yes, it's done`), `Just 5 minutes` timer (`Start 5 minutes`, lengths 5, 15, 25 min, `Stop`, then `Keep going` / `Done` / `Stop here`), `Notes`, `I'm stuck`, `Make it smaller`, the duration chips or `Takes about 15 min` with `Change`, `Leave`, `Not now` (menu `Tomorrow`, `Next week`), `Done` (`Step done` for a subtask; it takes a second line when the three do not fit, as in French at 320px), and `“<title>” is done` with the next suggestion and `Back to Today`.
- `stuck-sheet` `What's in the way?`: `It's too big`, `I don't know where to start`, `It's boring`, `It feels scary or uncomfortable`, `Not today` (then `Tomorrow`, `Next week`, `Back`), with `Find the smallest step`, `Just 5 minutes`, `Stop for now`.
- `focus-errors` `This task isn't here any more`, `Couldn't load this task` with `Try again`.
- `calm-wording` late deadlines read `Was due yesterday, 5 Dec` (never red), `Past their deadline` on Statistics, `Fresh start today` for a zero streak.
- `touch-size` rows, buttons and toast close buttons are bigger (under 48 rem the toast close button and action are big with ADHD mode off too).
- `widget-next` the home-screen widget starts with the suggested next task (apps, not driven).

## How to get to it (user POV)

- Switch: `/settings`, switch `ADHD mode`. Everything else needs it on.
- Next up, calm list, fresh start, low energy: Today.
- The ⋯ `More actions for “title”` at the end of the Next up title (also while a timer runs): `Edit`, `Make it smaller`, `Make it a standalone task`, `Make it a subtask of…`, Quadrant, `Delete task`; no `Focus`, `Select` or `Add a subtask`.
- `Start` on Next up, `Focus` in a row menu, or `Start` after finishing a task opens Focus.
- `Make it smaller`: the row menu or the Focus screen. The stuck sheet: `I'm stuck` on Focus.
- `/focus/<id>` redirects when the mode is off. `Pick one for today` appears only when nothing is planned.

## Driving it with verify

Preconditions: `verify reset`.

```
.claude/skills/verify-mossydew/scripts/verify run .claude/skills/verify-mossydew/steps/adhd-mode.mjs
```

- **Journey drives.** Switch on with both sheets and `app_user.settings->>'adhdMode'`, Next up, its ⋯ menu and `Swap`, the done line and header buttons, the calm list, `Low energy today`, `Fresh start` with `Bring them all to today` and `Undo`, a brain dump and the sorting page with its duration row, the row menu extras, parent and step sheets, a duration and the budget line, `Complete` in select mode with `Undo`, Focus with its timer, stuck sheet, `Not now` menu and `Done`, the missing task page, then switch off.
- Handles: `.next-up`, `.bulk-bar`, sheets are dialogs, `data-adhd` on `<html>`.
- **Not driven.** the card's `Done` and `Tomorrow` and its running timer; `pick-one` (the demo day is planned); pressing `Do next` or `Tomorrow`; the other `day-budget` messages; `Spread them over the next days` and `Unplan them`; adding a typed step, and choosing in `parent-sheet`; on `focus`, `Next step`, `Keep going`, other lengths, `Notes`, duration chips, `Leave`, a `Not now` choice; `It's too big` and `I don't know where to start`; `Couldn't load this task`; `calm-wording`; `touch-size`; `widget-next` (native apps); the French wording.

## Gotchas

- A run that stops halfway leaves the mode on. Run `verify reset`.
- The Next up reason line can be replaced by `Due today`.
- `Complete` on a task that has subtasks is refused: use a plain task.
- Starting a timer from the stuck sheet (`It's boring`) starts it at once.
