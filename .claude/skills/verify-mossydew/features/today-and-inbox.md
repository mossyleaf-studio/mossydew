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

```
.claude/skills/verify-mossydew/scripts/verify run .claude/skills/verify-mossydew/steps/today-and-inbox.mjs
```

- **Journey drives.** Today's header, composer, earlier days, `Wrap up the day` (shown) and `Done today`; key `n`; adds and completes a task, checking the rail burst and `task` and `player` in the database; adds a task to the Inbox; sorts with ADHD mode off (`Someday`, stop); a brain dump of two thoughts sorted to `All sorted`; `Move all to today` last.
- Handles: `.shell__main .task-row` filtered by title, `getByTestId('sort-progress' | 'sort-card' | 'brain-dump')`.
- **Not driven.** the order of `today-list`; the `Add` button (Enter is used); pressing `Wrap up the day` and its `Undo`; reopening from `today-done`; `today-empty` and `inbox-empty` (the demo lists are not empty); `drop-zones` (real drag and drop, e2e `drop-zones.spec.js`); `adhd-today` (in `adhd-mode`); in `sort-inbox`, `Today`, `Next week`, `Delete`, `Optional` and `Nothing to sort`; in `brain-dump`, `Later`, Cmd + Enter and the phone pill.

## Gotchas

- Completing a task with open subtasks is refused (422): the row's checkbox is locked until its subtasks are done.
- `Move all to today` changes the demo data for the rest of a run: do it last.
- Crossing a level opens a dialog that blocks later clicks (see Garden). Run `verify reset` between runs.
