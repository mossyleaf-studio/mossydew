# ADHD mode

A per-user switch in Settings, off by default. When on, Today becomes a calm screen with one task to do now, and touch-first helpers appear for sorting, starting and planning. When off, MossyDew is unchanged.

## Sub-features

- `switch` Settings switch `ADHD mode`, saved at once; `<html>` gets `data-adhd="on"`. Switching on opens the sheet `ADHD mode is on` (Next up, Focus, Brain dump, A lighter day, No guilt) with `Got it`; the button `What ADHD mode changes` reopens it.
- `next-up` the card on Today: project, title, a reason line, `Start`, `Done`, `Tomorrow`, `Swap`. While a timer runs it shows the bar, the time left and `Back to it`.
- `done-line` `N done today` under the card.
- `pick-one` card `Pick one for today` with `Today` and `Not now` when nothing is planned, then `Open the inbox` or `Sort the inbox`.
- `calm-list` the other tasks of today with the quick buttons `Do next` and `Tomorrow` on each row, and the fold `Everything else today (N)`.
- `day-budget` `About 2 h planned.`, `N tasks have no duration`, `A full day.`, `Move something?`, `Maybe “<title>” (<duration>)?`, `Move to tomorrow`, `No, keep my day`.
- `low-energy` chip `Low energy today` in the header (pressed state), line `Low-energy day: small steps count.`, favours small tasks.
- `wrap-up` `Wrap up the day` with the hint `N tasks move to tomorrow. Due tasks stay on today.`, toast `Day wrapped up: ...`.
- `fresh-start` `Waiting from earlier days` with `Fresh start`: sheet with `Bring them all to today`, `Spread them over the next days`, `Unplan them`, each with a toast and `Undo`.
- `brain-dump` button `Brain dump` (Today header, a floating pill on a phone, Inbox): dialog with `Your thoughts`, `Save N thoughts` (Cmd or Ctrl + Enter), then `Sort them now` or `Later`. Footer: `Cancel`, `Save N thoughts`; once saved `Later`, `Sort them now`. Closing never asks, the draft is kept.
- `sort-inbox` page `Sort the inbox`: `N of M`, the task card, `When will you do it?` (`Today`, `Tomorrow`, `Next week`, `Someday`), `Optional` (`Project`, `Important?`, `How long will it take?`), `Delete` with undo, `Stop here`; `Nothing to sort` and `All sorted` with `Back to the inbox` and `See today`.
- `select-mode` header button `Select`: rows get square checkboxes, the bar's `Complete` keeps rows in place with an `Undo` toast.
- `row-menu-extras` row menu `Focus`, `Make it smaller`, `Make it a subtask of…`.
- `step-sheet` `Make it smaller`: `What's the very first step?`, chips (`Open the file`, `Gather what I need`, `Write one rough sentence`, `Send one message`, `Put it on my desk`, `Get my things out`), `Or type your own`, `Add`, `Done`, `That's plenty. Start with the first one.` `Done` sits in the footer; closing with a step typed and not added asks `Leave without saving?`.
- `parent-sheet` `Make it a subtask of…` lists open tasks or `There's no other open task to put it under.`
- `focus` page `/focus/<id>`: project, title, `Due today` (never red), `Next step` with `N / M steps done`, after the last step `That was the last step. Is “<title>” done?` (`Not yet`, `Yes, it's done`), `Just 5 minutes` timer (`Start 5 minutes`, lengths 5, 15, 25 min, `Stop`, then `Keep going` / `Done` / `Stop here`), `Notes`, `I'm stuck`, `Make it smaller`, the duration chips or `Takes about 15 min` with `Change`, `Leave`, `Not now` (menu `Tomorrow`, `Next week`), `Done` (`Step done` for a subtask), and `“<title>” is done` with the next suggestion and `Back to Today`.
- `stuck-sheet` `What's in the way?`: `It's too big`, `I don't know where to start`, `It's boring`, `It feels scary or uncomfortable`, `Not today` (then `Tomorrow`, `Next week`, `Back`), with `Find the smallest step`, `Just 5 minutes`, `Stop for now`.
- `focus-errors` `This task isn't here any more`, `Couldn't load this task` with `Try again`.
- `calm-wording` late deadlines read `Was due yesterday, 5 Dec` (never red), `Past their deadline` on Statistics, `Fresh start today` for a zero streak.
- `touch-size` rows, buttons and toast close buttons are bigger.
- `widget-next` the home-screen widget starts with the suggested next task (apps, not driven).

## How to get to it (user POV)

- Switch: `/settings`, switch `ADHD mode`. Everything else needs it on.
- Next up, calm list, wrap up, fresh start, low energy, brain dump: Today. Brain dump and `Sort one at a time`: Inbox.
- `Start` on Next up, `Focus` in a row menu, or `Start` after finishing a task opens Focus.
- `Sort the inbox`: `Sort one at a time` on the Inbox (only when something can be sorted) or `Sort them now` after a brain dump.
- `Make it smaller`: the row menu or the Focus screen. The stuck sheet: `I'm stuck` on Focus.
- `/inbox/sort` and `/focus/<id>` redirect when the mode is off. `Pick one for today` appears only when nothing is planned.

## Driving it with verify

Preconditions: `verify reset`. Switch the mode on first.

- **Recipe `adhd-mode.mjs`.** Switch on, dialog, Next up card, switch off, `app_user.adhd_mode` `f`, `t`, `f`.
- **Tour.** Drives switch and both sheets, Next up and Swap, header buttons, low-energy pressed state, Fresh start sheet and undo, brain dump to Sort the inbox, the sort page and its Optional fold, the Inbox buttons, the row menu extras, the step sheet and parent sheet, an estimate and the budget line, select mode with `Undo`, Focus with timer, stuck sheet, `Not now` menu and `Done`, the missing-task page, then switches the mode off.
- Handles: `.next-up`, `.bulk-bar`, sheets are dialogs; `data-adhd` on `<html>`.

## Gotchas

- State changes make later steps fail: a run that stops halfway leaves the mode on. Run `verify reset`.
- The Next up reason line can be replaced by `Due today`.
- `Complete` on a task that has subtasks is refused: use a plain task.
- Not driven: the pick card, `Wrap up the day` to its end, `Spread them`, `Unplan them`, `Keep going` after the timer, the widget, the French wording.
- Starting a timer from the stuck sheet (`It's boring`) starts it at once.
