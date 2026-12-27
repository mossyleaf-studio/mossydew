# Today and Inbox

Today gathers the tasks planned for the day from every project. The Inbox holds tasks without a project. Both have the add-a-task field, and finishing a task earns XP and dew.

## Sub-features

- `today-header` title `Today`, the date and `N tasks left` (in ADHD mode the date only), and `Select` while a task is open (see tasks.md).
- `today-composer` field `New task` (placeholder `Add a task for today`) and button `Add` (Enter works).
- `today-list` today's tasks ordered by quadrant, Water first, then Plant, Trim, Compost, unsorted.
- `today-earlier` `Planned for earlier days` with the button `Move all to today`.
- `wrap-up` `Wrap up the day` with the hint `N tasks move to tomorrow. Due tasks stay on today.`, with ADHD mode on or off: after today's list (after the calm list and its fold in ADHD mode), only while a task can move; toast `Day wrapped up: ...` with `Undo`.
- `today-done` `Done today`, tasks done today, still reopenable.
- `today-empty` `Nothing planned today` with a hint about the sun button.
- `complete` ticking the drop completes the task, shows the `+10 XP` burst and stores XP and dew once. Ticking again reopens it.
- `inbox-page` title `Inbox`, `Tasks without a project.`, the composer, the list, and `Select` while a task is open (see tasks.md).
- `drop-zones` the side section `Drop zones` (landmark), only on windows at least 80rem wide: lists `Quadrants` (Water, Plant, Trim, Compost, `No quadrant`) and `Projects` (every project, `No project`); drag a task onto a zone to classify or move it; dragging a selected task carries the whole selection (the selection bar reads `Moving N tasks`). Same on the Inbox, project pages and Upcoming; hidden elsewhere and below 80rem.
- `inbox-empty` `Your inbox is empty`.
- `adhd-today` the calm Today: see ADHD mode.
- `sort-inbox` header button `Sort one at a time` (only when an inbox task has no day) opens `Sort the inbox`: `N of M`, the task card, `Optional` (`Project`, `Important?`, and `How long will it take?` in ADHD mode only), `When will you do it?` (`Today`, `Tomorrow`, `Next week`, `Someday`), `Delete` with undo, `Stop here`; `Nothing to sort` and `All sorted` with `Back to the inbox` and `See today`.
- `brain-dump` button `Brain dump` on Today and the Inbox, with ADHD mode on or off (last header action above 48rem, a floating pill on a phone, hidden there during a selection): dialog with `Your thoughts`, `Save N thoughts` (Cmd or Ctrl + Enter), then `Sort them now` or `Later`. Footer: `Cancel`, `Save N thoughts`; once saved `Later`, `Sort them now`. Closing never asks, the draft is kept.

## How to get to it (user POV)

- Today: rail link `Today`, tab `Today`, the logo, `/`, `/today`, `Back to today` on the not-found page, `Back to Today` after Focus.
- Inbox: rail link or tab `Inbox`, the `Open the inbox` button on an empty Today.
- `Wrap up the day`: Today, while it holds an open task planned today with no deadline or a later one.
- `Move all to today`: only while earlier days hold planned tasks (ADHD mode off).
- Sorting: `Sort one at a time` on the Inbox, `Sort them now` after a brain dump, or the address `/inbox/sort`.
- Brain dump: the button `Brain dump` on Today or the Inbox.
- A task without a project is created in the Inbox when added from there.

## Driving it with verify

Preconditions: `verify reset`.

- **Recipe `complete-task.mjs`.** Adds a task with `New task`, ticks `Complete “<title>”`, checks the rail burst, the row now reading `Reopen “<title>”`, and `task` plus `player` in the database (`t|10|1`, XP 235 to 245).
- **Lists.** `.shell__main .task-row` filtered by title. Section titles `Planned for earlier days`, `Done today` are text.
- **Wrap up.** `/`, `Wrap up the day`, then read `planned_on` in `task`; `Undo` in the toast brings the tasks back.
- **Move all.** Click `Move all to today`: the section disappears.
- **Inbox.** `/inbox`, add a task, the row shows with no project name.
- **Sort.** `/inbox`, `Sort one at a time`, press a day, read `planned_on` in `task`. The card is `getByTestId('sort-card')`, the count `sort-progress`.
- **Brain dump.** ADHD mode off, `/`, `Brain dump`, fill `Your thoughts` with one line each, `Save N thoughts`, `Sort them now`; read `task` in the database. A phone pill is `getByTestId('brain-dump')`.
- **Drop zones.** Open `/` at 1440 px wide: `.drop-zone` items inside the `Drop zones` aside, `.drop-zone--drop` under the pointer while dragging. Needs real drag and drop (`dragTo`), which the tour does not drive; e2e `drop-zones.spec.js` does.
- The tour covers the header, the composer, the earlier section, `Wrap up the day` (shown, not pressed), `Move all`, the Inbox, and the brain dump and sorting with ADHD mode off.

## Gotchas

- Completing a task with open subtasks is refused (422): the row's checkbox is locked until its subtasks are done.
- `Move all to today` changes the demo data for the rest of a run; the tour does it last.
- Crossing a level opens a dialog that blocks later clicks (see Garden). Run `verify reset` between recipes.
