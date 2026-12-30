# Tasks: rows, menus, editor, subtasks, selection

One task row is drawn the same way on every list. It carries the drop check, the title, tags, and the buttons to plan it, add it to today and open its menu. Subtasks, the editor and the selection bar work from any list.

## Sub-features

- `row-check` the round drop `Complete “<title>”` / `Reopen “<title>”`. A task with open subtasks is locked: `“<title>” completes once its subtasks are done`.
- `row-title` click or Enter opens the editor.
- `row-tags` quadrant tag (Water, Plant, Trim, Compost), project name in its colour, planned day, `Due <day>` (red when late), repeat label (`Every week`), duration (ADHD mode), notes icon `Has notes`, `Subtask of “<parent>”`, the subtask chip `2/5`.
- `row-sun` `Add to today` / `Remove from today`.
- `row-plan` button `Plan`: `Today`, `Tomorrow`, `Next week`, `Pick a date` (calendar), `Not planned`.
- `row-layout` a row too narrow to give its title 9 rem beside its buttons (matrix quadrants, Upcoming, ADHD mode on tablets) puts them on their own line below, aligned right. At 30 rem screens and below, they always sit under the title. With a mouse, the dense rows of All tasks keep room for their buttons and show them on hover or focus; Tab and Shift+Tab both reach them.
- `row-menu` button `More actions for “<title>”`: `Edit`, `Add a subtask`, `Make it a standalone task` (subtasks), `Select` / `Deselect`, and the Matrix radios Water, Plant, Trim, Compost, Unsorted. In ADHD mode also `Focus`, `Make it smaller`, `Make it a subtask of…`. Last, after a separator, `Delete task` (same confirmation and toast as the editor). A right click on an open row (or the menu key / Shift+F10 on a focused row) opens the same menu there.
- `menus` the dropdown menus (`row-menu`, the selection bar's `Plan`, `Matrix` and `Move`, Focus `Not now`) stay inside the screen, close on Escape, Tab or Shift+Tab with the focus back on their button, wrap long project names (as does the task editor's `Project` list) and scroll when taller than it; `Plan` on a row always opens with its calendar folded. Choosing a day in a calendar (`Plan` menu, `Deadline`, shared goal end date) closes it, the day already set included, which stays as it is.
- `popin` every pop-in: fixed header (close button, the saved task or project name after `Edit task`, `Edit project`, `Make it smaller`) and fixed footer, only the body scrolls; a bottom sheet on a phone. Closing a changed form asks `Leave without saving?` with `Keep editing` and `Discard changes`. Editor footer: `Delete task` (`Delete` on a phone), `Cancel`, `Save changes`.
- `editor` dialog `Edit task`: `Title`, `Notes`, `Project`, `Deadline` (date picker with `Clear the date`), `Subtasks` checklist with `New subtask`, `Repeat` (number and unit day, week, month, year, or `Never`), `Matrix quadrant`, `Duration` chips (ADHD mode), `Delete task` (confirm `Delete “<title>”?`, `N subtasks deleted too · no more repeats` when either applies), `Cancel`, `Save changes`.
- `subtasks` inline `Add a subtask` under a row, folding with the chip (`Hide/Show the subtasks of “<title>”, <done>/<total>`), left and right arrows. Each subtask earns its own reward; the parent completes when the last one is done.
- `subtask-move` dialog `Move the subtasks too?` with `Move them too` / `Leave them` when moving a task that has open subtasks.
- `nest-by-drag` dragging a row onto another makes it a subtask.
- `recurrence` completing a repeating task creates the next occurrence.
- `selection` `Select` in the row menu, key `x`, the header `Select` button (Today, Inbox, a project), or holding a row with a finger or pen for half a second and letting go (hold, then move = drag): checkboxes `Select “<title>”` and the selection bar `N selected` with `Complete`, `Plan`, `Matrix`, `Move`, delete (confirm `Delete N tasks?`, `N subtasks deleted too` for unselected subtasks, button `Delete N tasks`; then `2 tasks deleted.` with `Undo`: the rows leave at once, the delete is sent when the message closes) and `Deselect all`. While it shows, the page leaves room under the list so the last row scrolls above it.
- `select-mode` header button `Select` on Today, the Inbox and a project, ADHD mode or not, while an open task is listed: it reads `Cancel`, open rows get a square checkbox `Select “<title>”` instead of the check and lose their actions, a tap anywhere on a row toggles it. `Cancel`, the bar's ✕, Escape, a bulk action or a page change ends it.
- `delete` from the editor or the row menu (toast `“<title>” deleted.`) or the bar (toast `N tasks deleted.` with `Undo`), XP already earned kept.
- `row-keys` on a focused row: `t` today, `m` tomorrow, `n` next week, `d` pick a date, `e` or Enter edit, `s` add subtask, `x` select, Space complete, left and right arrows fold.

## How to get to it (user POV)

- Every list: Today, Inbox, a project page, Matrix, Upcoming, All tasks, Done (read-only apart from reopen).
- Keyboard: Tab to a row (rows have tabindex 0), then the keys above.
- Row menu items `Focus`, `Make it smaller` and `Make it a subtask of…` and the `Duration` chips appear only with ADHD mode on.
- The sun button hides on done rows.

## Driving it with verify

Preconditions: `verify reset`.

```
.claude/skills/verify-mossydew/scripts/verify run .claude/skills/verify-mossydew/steps/tasks.mjs
```

- **Journey drives.** The row's parts, the `Plan` popover entries, the row menu and `Make it a standalone task`, the editor's fields and buttons, keys `e` and `s`, unfolding subtasks on All tasks, selection from the menu with the bar and `Esc`, the header `Select` button, that rows are draggable, deleting from the editor with its toast.
- Handles: `.task-row`, `.bulk-bar`, dialog `Edit task`; `Plan` is a popover, not a menu: assert `Plan it for…` and buttons.
- **Not driven.** pressing `row-check` (in `today-and-inbox`) and `row-sun`; opening by `row-title`; choosing a day in `row-plan`; `row-layout` (visual); `menus` placement and calendars; `popin` closing with changes; saving the `editor` (a duration is saved in `adhd-mode`); adding a subtask to the end; `subtask-move`; `nest-by-drag` (real drag and drop); `recurrence` (the next occurrence is not checked); in `selection`, key `x`, hold (e2e `hold-select.spec.js`), and the bar's `Plan`, `Matrix`, `Move` and delete (`Complete` is in `adhd-mode`); the `row-keys` `t`, `m`, `n`, `d`, `x`, Space and arrows.

## Gotchas

- Rows in the Today calm list use drop checks too, but the quick buttons `Do next` and `Tomorrow` replace some actions (ADHD mode).
- A done row loses the sun, plan and menu buttons.
- Holding to select needs real touch events (e2e `hold-select.spec.js`).
