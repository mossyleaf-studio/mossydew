# Shell and navigation

The frame around every page: the left rail on wide screens, the strip and tab bar on a phone, section tabs, the player progress, toasts, the not-found page, and the sign-in and sign-out edges.

## Sub-features

- `rail` shows the logo `mossydew`, links Today, Inbox, Tasks, the project list, `All projects`, and below them Garden, Progress, Friends, Settings.
- `rail-projects` lists each project with a colour dot and its open-task count. The `Projects` fold toggle hides all but the open project. `+` (`New project`) opens the New project dialog.
- `no-projects-hint` reads `Group tasks by theme with a project.` when there are no projects.
- `player-progress` shows the level, the XP bar and `N XP to level N+1`, `N of 48 mosses` (link to Herbarium), the dew count (link to Greenhouse) and the streak. In the phone strip the moss count reads `N/48` (same link name), a zero streak in ADHD mode reads `Fresh start` (screen readers get `Fresh start today`), and the XP and dew message opens under the bar from its left edge.
- `xp-burst` shows `+10 XP` and `+N dew` on the rail after a task is completed.
- `section-tabs` under the page title: Matrix, Upcoming, All tasks, Done (Tasks); Greenhouse, Herbarium, Mysteries (Garden, Mysteries only while it is on); Statistics, Achievements (Progress).
- `phone-tab-bar` at the bottom under 48 rem: Today, Inbox, Tasks, Garden, Menu. `phone-strip` shows the player progress on top.
- `drawer` opened by `Menu`: the same links as the rail, a close button, closes on every route change.
- `skip-link` `Skip to content`, reachable with Tab.
- `toasts` at the bottom (top centre on Focus): an icon of the type (circled check for success, warning triangle for an error, information icon for the rest; hidden from screen readers), the message in full (cut at three lines on Focus when it has an action), an underlined action such as `Undo`, a close button at the top right.
- `unreachable` a request with no answer shows `The server could not be reached. Check your connection and try again.` (French in the French app): a toast, or in place under the field or in the dialog (Brain dump, project name, move-into sheet); a friend invitation shows a toast on `Accept` and keeps the button; Focus keeps its own screen with `Try again`; a background refresh of content already shown says nothing.
- `load-failed` a page whose first load fails (no answer or server error) shows `This page could not be loaded` with `Try again` under its title; when only the projects or the player failed it reads `Some of your data could not be loaded`, once, and retrying reloads everything that failed. The API token list (Settings), the Today suggestion and an unavailable project say it in their own place. A cut invitation link reads `This invitation link is incomplete or mistyped…` with `Back to friends`.
- `lazy-page-load-failed` a rarely opened page whose file cannot be fetched (opened by its address) reads `This page could not be loaded` with the unreachable message, `Try again` and `Back to today`, also on Focus; from inside the app offline the page stays and a toast says the unreachable message.
- `not-found` `Page not found` with `Back to today`.
- `redirects` `/today` goes to `/`; `/focus/<id>` goes back while ADHD mode is off.
- `shortcut-n` `n` outside a field focuses the add-a-task field of the page. `Esc` outside a field clears a selection.
- `kept-focus` with the keyboard: closing a dialog returns to its opener, deleting a row goes to the next one, a link goes to `main`, and a button that saves keeps the focus and ignores a second press (`aria-disabled`).
- `focus-in-view` Tab and Shift+Tab always move on and scroll the focused control above the tab bar, the selection bar and the Brain dump pill; button tooltips open for keyboard focus only (hover aside).
- `sign-in` a signed-out visit goes to mossyleaf accounts; the first sign-in of an unknown account creates an empty account.
- `sign-out` `Sign out` in Settings ends the session and the mossyleaf session.
- `auth-error-page` `Sign in` / `Sign in with mossyleaf`, with a message above the button, shown when sign-in fails.
- `language` the whole UI is English or French (Settings).
- `theme` colours, design and icons follow the Settings choices.

## How to get to it (user POV)

- Rail on screens 48 rem and wider; tab bar and `Menu` drawer below that. The strip replaces the rail's player progress on a phone.
- Rail entries stay lit by section: Tasks stays lit on Matrix, Upcoming, All tasks, Done; Garden on Greenhouse, Herbarium, Mysteries; Progress on Statistics, Achievements; Settings on Credits and What's new.
- Section tabs appear under the title of those pages only.
- `n`: any page with an add-a-task field. Tab from the top of any page for the skip link.
- Any unknown URL gives `not-found`. `/login` starts sign-in; the sign-in error page is the same address when sign-in failed.
- Focus (`/focus/<id>`) is bare: no rail, strip, tab bar or section tabs.

## Driving it with verify

Preconditions: `verify reset`.

```
.claude/skills/verify-mossydew/scripts/verify run .claude/skills/verify-mossydew/steps/shell-and-navigation.mjs
```

- **Journey drives.** At 1440x900: the rail links, moss count, dew, streak and 4 project links, the `Projects` fold, the skip link taking focus, the three sets of section tabs (no `Mysteries` while off), page not found, the `/today` and `/focus/<id>` redirects, the New project dialog from the rail with its eight colours. At 390x800: tab bar, strip, `Menu` drawer and its close button.
- Handles: `.shell__rail`, `[data-test=species|dew|streak]`, `.nav-menu__link--project`, navigations `Task views`, `Garden`, `Progress`, `.shell__tabs`. A second account is opened with `session(name, claims)`; `page.route('**/api/**', (route) => route.abort())` fakes an unreachable server.
- **Not driven.** `no-projects-hint` (the demo account has projects); the level, XP bar and links of `player-progress` (the moss link is in `garden`); project counts in `rail-projects`; closing the drawer on a route change; `xp-burst` and `shortcut-n` (in `today-and-inbox`); `toasts` (in `tasks` and `adhd-mode`); `unreachable` (needs the network cut); `kept-focus` and `focus-in-view` (keyboard focus rules, not checked here); `sign-in` (the helper signs in, nothing is asserted); `sign-out` (ends the mock session); `auth-error-page` (needs a failed sign-in); `language` and `theme` (in `settings`).

## Gotchas

- The Symfony debug toolbar is hidden by the helper. Without that it covers the phone tab bar.
- `Sign out` ends the mock session: do it last.
