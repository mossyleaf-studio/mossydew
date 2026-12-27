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
- `unreachable` a request with no answer shows `The server could not be reached. Check your connection and try again.` (French in the French app): a toast, or in place under the field or in the dialog (Brain dump, project name, move-into sheet); a friend invitation shows a toast on `Accept` and keeps the button; Focus keeps its own screen with `Try again`; a background refresh shows nothing.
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
- Rail entries stay lit by section: Tasks stays lit on Matrix, Upcoming, All tasks, Done; Garden on Greenhouse, Herbarium, Mysteries; Progress on Statistics, Achievements; Settings on Credits.
- Section tabs appear under the title of those pages only.
- `n`: any page with an add-a-task field. Tab from the top of any page for the skip link.
- Any unknown URL gives `not-found`. `/login` starts sign-in; the sign-in error page is the same address when sign-in failed.
- Focus (`/focus/<id>`) is bare: no rail, strip, tab bar or section tabs.

## Driving it with verify

Preconditions: stack up, `verify reset`. The tour (`tour.mjs`) drives all of this at 1440x900 and 390x800.

- **Rail.** Links by role and exact name inside `.shell__rail`; `[data-test=species]`, `[data-test=dew]`, `[data-test=streak]` for the progress; project links `.nav-menu__link--project` (4 on the demo account).
- **Section tabs.** `getByRole('navigation', { name: 'Task views' | 'Garden' | 'Progress' })`.
- **Phone.** `page.setViewportSize({ width: 390, height: 800 })`, tabs in `.shell__tabs`, drawer is a dialog with a `Close` button.
- **Not found and redirects.** Visit `/no-such-page`, `/today`, `/focus/<id>`: assert the text, the URL.
- **Toasts.** `getByTestId('toast')`.
- **Unreachable.** `page.route('**/api/**', (route) => route.abort())` or `page.context().setOffline(true)`, then make a change.
- **Sign-in.** The helper's own sign-in goes through the OIDC mock and proves the redirect follows the port. A second account is opened with `session(name, claims)`.

## Gotchas

- The Symfony debug toolbar is hidden by the helper. Without that it covers the phone tab bar.
- `Sign out` ends the mock session: do it last. Not driven in the tour.
- The auth error page and the French UI shell were only reached through the Language switch, not by forcing a failed sign-in.
