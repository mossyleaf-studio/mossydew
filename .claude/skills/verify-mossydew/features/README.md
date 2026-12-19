# MossyDew verification map

The maintained list of what a MossyDew user can see and do, and how to reach it. Find the word for a part of the UI in the lines below, then open that file. Every file has the four sections Sub-features, How to get to it (user POV), Driving it with verify, Gotchas.

## Baseline preconditions

- Stack up and `verify doctor` green (see SKILL.md). The app is `http://localhost:21000`.
- Fresh demo fixtures: `verify reset`. Account `demo`: level 2, 74 dew, 1 moss planted in pot 1, ADHD mode off, Moss Mysteries off, projects Health, Home, Music, Work, 6 tasks on Today, 2 planned for earlier days, 1 done today, a 4 day streak.
- Steps sign in as `demo` through the OIDC mock. `session(name, claims)` opens a second signed-in browser for another account.

## Driving conventions

- Roles and accessible names first, then `data-test` through `getByTestId`, then `.shell__rail` and `.shell__main`.
- Each recipe ends by reading the stored value with `sql`. A visible change alone is not proof.
- `tour.mjs` visits every screen and opens every dialog it can reach: `scripts/verify run .claude/skills/verify-mossydew/features/tour.mjs`. It prints one line per step and takes a screenshot of each in `.verify/tour-*.png`. It changes demo data and ends with Mysteries off, ADHD mode off: run `verify reset` after.
- Recipe steps (`complete-task.mjs`, `matrix.mjs`, `projects.mjs`, `greenhouse.mjs`, `adhd-mode.mjs`) go to the end of one mutation and prove it in the database.

## Features

- [Shell and navigation](./shell-and-navigation.md): rail, project list, player progress (level, XP bar, moss count, dew, streak), XP and dew burst, section tabs, phone tab bar and Menu drawer, skip link, toasts and Undo, page not found, redirects, key `n`, sign-in, sign-out, sign-in error page, language and theme.
- [Today and Inbox](./today-and-inbox.md): Today, add a task, task composer, complete a task (XP, dew), Planned for earlier days, Move all to today, Done today, Nothing planned today, Inbox, empty inbox, side section of quadrant and project drop zones (also on project pages and Upcoming).
- [Tasks](./tasks.md): task row, drop check, quadrant tag, deadline, repeat, notes, plan menu, sun button, three-dot menu, task editor, subtasks, Move the subtasks too, drag onto a task, recurrence, selection and bulk bar, delete, row keyboard shortcuts.
- [Matrix, Upcoming, All tasks, Done](./task-views.md): Eisenhower matrix (Water, Plant, Trim, Compost), project filter, Unsorted tray, week view, All tasks blocks, Done list and reopen.
- [Projects](./projects.md): project list, New project, colours, reorder, project page, edit, delete, project composer.
- [ADHD mode](./adhd-mode.md): the switch and its intro sheet, Next up, Swap, Pick one for today, calm list, day budget, Low energy today, Wrap up the day, Fresh start, Brain dump, Sort the inbox, Select, Focus screen, timer, I'm stuck, Make it smaller, Make it a subtask of, no-guilt wording.
- [Garden](./garden.md): Greenhouse (dew, yield, pots, Plant a moss, Change, Unplant, facilities Glasshouse, Misters, Rain barrel, Upgrade, Field trip, Where dew comes from), Herbarium, rarity, level-up reveal, new moss.
- [Moss Mysteries](./mysteries.md): switch, Open a case, People, floor plan, crosses, Board rules, Clues, Accusation, verdict, How to play.
- [Statistics and Achievements](./progress.md): stat tiles, Completed per day, By quadrant, Deadlines met, By project, Achievements, New achievement dialog.
- [Friends](./friends.md): Invite a friend, invitation link, Friend invitation, Accept, Your friends, Remove, Shared goals, New goal, Leave, goal reached.
- [Settings and Credits](./settings.md): Time zone, Language, dewdrop sound, Drop zones switch, Moss Mysteries switch, ADHD mode switch, Appearance (Theme, Design, Icons), Import from Super Productivity, Injust Release token, Install MossyDew, Manage my mossyleaf account, Sign out, Credits and licences.
- [Outside the browser window](./outside-the-window.md): Android and iPad or iPhone apps, Today widget, widget token, installable app, herbarium photo import command, Injust Release feed, sync between devices (listed, not driven).

Not driven anywhere: real drag and drop (the drop zones are covered by e2e), the Super Productivity file import, sign out, install, `Show older` on Done, solving a Mystery, a reached shared goal, `Set out` on a field trip, the French UI beyond the title, native apps.
