# Projects

Tasks live in the inbox or in a project. A project has a name and one of eight colours, a page listing its open tasks, and a place in the rail.

## Sub-features

- `projects-list` title `Projects`: every project in the user's order, an `Inbox` row at the end, open-task counts, `New project`, `No projects yet` when empty.
- `project-reorder` drag a project, or `Alt` + up or down on a focused one. The rail follows.
- `project-create` dialog `New project`: `Name`, `Colour` swatches Moss, Lichen, Fjord, Heather, Blossom, Berry, Rust, Honey, `Create project`. Opens the new project.
- `project-page` title in the project colour, `N open tasks` (no count while the tasks load), the composer `Add a task to <name>`, open tasks, `Done recently`, `No tasks yet`.
- `project-missing` `Project not found` and an `All projects` button, for the address of an unknown, deleted or someone else's project; `Project not available` with the reason, `Try again` (reloads everything that failed) and a secondary `All projects` button when a project not yet listed cannot be loaded. A missing project has no retry.
- `project-edit` button `Edit project` (pencil and text, secondary, last in the header), same dialog, the project name in the header; footer `Cancel`, `Save`. A changed form asks before closing (see `popin` in tasks.md).
- `project-delete` button `Delete project` (red text and bin, no border, before `Edit project`), confirm `Delete “<name>”?`, `N open tasks move to the inbox` (none at 0), `The project is removed for good; its completed tasks stay in Done.`, button `Delete project`; then `“<name>” deleted.`, followed by `Its tasks moved to the inbox.` only when open tasks moved.
- `project-drop-zones` the side section of quadrant and project zones also sits beside a project page (see Today and Inbox); dropping a task on a project zone moves it there with its subtasks, a subtask is refused.
- `project-select` the `Select` button on the page (select mode, see tasks.md).

## How to get to it (user POV)

- Rail `+` (`New project`), the phone drawer, `New project` on `/projects`.
- Rail project links, `All projects`, a row on `/projects`, a project name on All tasks.
- Task editor `Project` select moves a task; the Move menu of the selection bar too.

## Driving it with verify

Preconditions: `verify reset`.

```
.claude/skills/verify-mossydew/scripts/verify run .claude/skills/verify-mossydew/steps/projects.mjs
```

- **Journey drives.** The 5 rows of the list, `Alt` + up on Work, the Health page, its edit dialog (cancelled) and delete confirmation (cancelled), an empty new project, then a project created with a task, read back from `project` joined with `task`.
- Handles: `.projects__link`, `.projects__name`, `.projects__link--inbox`, dialog `New project`.
- **Not driven.** drag reordering and `Alt` + down; the list's counts and `No projects yet`; choosing a colour; `Done recently`; `project-missing`; saving `project-edit`; confirming `project-delete`; `project-drop-zones` (real drag and drop); `project-select`.

## Gotchas

- Runs add projects until `verify reset`.
- A new project gets a random colour unless one is chosen.
