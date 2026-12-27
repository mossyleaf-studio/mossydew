# Matrix, Upcoming, All tasks, Done

Four views of the same tasks under the rail entry Tasks, with the section tabs Matrix, Upcoming, All tasks, Done.

## Sub-features

- `matrix` title `Matrix`: four boxes Water (urgent and important, do it now), Plant (important, plan it), Trim (urgent, hand it off), Compost (neither), axis labels Urgent, Not urgent, Important, Not important.
- `matrix-filter` project chips (each project and `Inbox`) and `Show all`.
- `matrix-unsorted` the `Unsorted` tray, only while tasks have no quadrant.
- `matrix-drag` dragging a task into a box classifies it and orders it.
- `upcoming` title `Upcoming`: seven day columns, `Previous week`, `Next week`, `This week` (only away from this week), `Nothing planned` on empty days, drag a task to another day to plan it. An arrow is disabled at the limits of the range (2000-01-01 to 2099-12-31).
- `upcoming-refused` `Week not available`, the reason and a `This week` button, for `/upcoming?from=abc` or a day out of range.
- `upcoming-drop-zones` the side section of quadrant and project zones also sits beside the day columns; dropping a task on a zone assigns it without replanning, with the mouse or a long-press touch drag (see Today and Inbox).
- `all-tasks` title `All tasks`: `N open: X tasks and Y subtasks.`, one block per project plus the inbox, `Show all N` / `Show fewer`, `Nothing left to do`.
- `done` title `Done`: the last 30 days grouped by day, `Show older`, `Nothing done yet`, `A quiet month`; the drop reopens a task.

## How to get to it (user POV)

- Rail or tab `Tasks` opens Matrix; the section tabs reach the others. URLs `/matrix`, `/upcoming`, `/all`, `/done`.
- A project name on All tasks links to its page. The Matrix project chips filter by project.
- `Show older` only appears when tasks older than 30 days exist.

## Driving it with verify

Preconditions: `verify reset` (the demo account has 3 Water, 8 Plant, 2 Trim and 3 Compost tasks).

- **Matrix.** `.matrix__zone--do_first | schedule | delegate | eliminate` contain the names and the rows. Filter chips are in the `Filter by project` group.
- **Unsorted.** Add a task from Today, then `/matrix`: the tray text `Unsorted`.
- **Upcoming.** `.upcoming__day` count is 7; `Next week` then `This week`.
- **All tasks.** `.task-group` blocks and the `N open` summary.
- **Done.** `Water the plants` is listed; clicking `Reopen “Water the plants”` removes it (the tour does this last).
- Recipe `matrix.mjs` drives classify then Matrix and reads `quadrant` from the database. The tour covers every view.

## Gotchas

- The tray and `Show older` are absent with demo data (no unsorted top-level task, nothing older than 30 days). The tour creates an unsorted task for the tray; `Show older` is not driven.
- Drag and drop between boxes and days is listed but not driven.
- Internal quadrant names: Water `do_first`, Plant `schedule`, Trim `delegate`, Compost `eliminate`.
