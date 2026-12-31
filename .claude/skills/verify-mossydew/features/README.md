# MossyDew verification map

The maintained list of what a MossyDew user can see and do, and how to reach it. Find the word for a part of the UI in the lines below, then open that file. Every file has the four sections Sub-features, How to get to it (user POV), Driving it with verify, Gotchas.

## Baseline preconditions

- Stack up and `verify doctor` green (see SKILL.md). The app is `http://localhost:21000`, or on a ticket (`VERIFY_TICKET=<N>`) port `10004 + 10 × N` (SKILL.md, Isolation).
- Fresh demo fixtures: `verify reset`. Account `demo`: level 2, 74 dew, 1 moss planted in pot 1, ADHD mode off, Moss Mysteries off, projects Health, Home, Music, Work, 6 tasks on Today, 2 planned for earlier days, 1 done today, a 4 day streak.
- Steps sign in as `demo` through the OIDC mock. `session(name, claims)` opens a second signed-in browser for another account.

## Driving conventions

- Roles and accessible names first, then `data-test` through `getByTestId`, then `.shell__rail` and `.shell__main`.
- A change is proved by reading the stored value with `sql`. A visible change alone is not proof.
- One journey per feature in `../steps/`. Replay the journeys of the features a change touches, each after a `verify reset`: `scripts/verify run .claude/skills/verify-mossydew/steps/<feature>.mjs`. A journey prints one line per step, stops at the first failure and exits 1.

## Features

- [Shell and navigation](./shell-and-navigation.md): journey `shell-and-navigation.mjs`. rail, project list, player progress (level, XP bar, moss count, dew, streak), XP and dew burst, section tabs, phone tab bar and Menu drawer, skip link, toasts and Undo, page not found, redirects, key `n`, sign-in, sign-out, sign-in error page, language and theme.
- [Today and Inbox](./today-and-inbox.md): journey `today-and-inbox.mjs`. Today, add a task, task composer, complete a task (XP, dew), Planned for earlier days, Move all to today, Wrap up the day, Done today, Nothing planned today, Inbox, empty inbox, Brain dump, Sort the inbox one task at a time, side section of quadrant and project drop zones (also on project pages and Upcoming).
- [Tasks](./tasks.md): journey `tasks.mjs`. task row, drop check, quadrant tag, deadline, repeat, notes, plan menu, sun button, three-dot menu, task editor, subtasks, Move the subtasks too, drag onto a task, recurrence, selection, the Select button and bulk bar, delete, row keyboard shortcuts.
- [Matrix, Upcoming, All tasks, Done](./task-views.md): journey `task-views.mjs`. Eisenhower matrix (Water, Plant, Trim, Compost), project filter, Unsorted tray, week view, All tasks blocks, Done list and reopen.
- [Projects](./projects.md): journey `projects.mjs`. project list, New project, colours, reorder, project page, edit, delete, project composer.
- [ADHD mode](./adhd-mode.md): journey `adhd-mode.mjs`. the switch and its intro sheet, Next up, Swap, Pick one for today, calm list, day budget, Low energy today, Fresh start, Focus screen, timer, I'm stuck, Make it smaller, Make it a subtask of, no-guilt wording.
- [Garden](./garden.md): journey `garden.mjs`. Greenhouse (dew, yield, pots, Plant a moss, Change, Unplant, facilities Glasshouse, Misters, Rain barrel, Upgrade, Field trip, Where dew comes from), Herbarium, rarity, level-up reveal, new moss.
- [Moss Mysteries](./mysteries.md): journey `mysteries.mjs`. switch, Open a case, People, floor plan, crosses, Board rules, Clues, Accusation, verdict, How to play.
- [Statistics and Achievements](./progress.md): journey `progress.mjs`. stat tiles, Completed per day, By quadrant, Deadlines met, By project, Achievements, New achievement dialog.
- [Friends](./friends.md): journey `friends.mjs`. Invite a friend, invitation link, Friend invitation, Accept, Your friends, Remove, Shared goals, New goal, Leave, goal reached.
- [Settings and Credits](./settings.md): journey `settings.mjs`. Time zone, Language, dewdrop sound, Drop zones switch, Moss Mysteries switch, ADHD mode switch, Appearance (Theme, Design, Icons), Import from Super Productivity, API access, Install MossyDew, Manage my mossyleaf account, Sign out, Credits and licences, What's new.
- [Outside the browser window](./outside-the-window.md): no journey. Android and iPad or iPhone apps, Today widget, widget token, installable app, herbarium photo import command, sync between devices (listed, not driven).

Not driven anywhere: real drag and drop (the drop zones are covered by e2e), the Super Productivity file import, sign out, install, `Show older` on Done, solving a Mystery, a reached shared goal, `Set out` on a field trip, the French UI beyond the title, native apps.
