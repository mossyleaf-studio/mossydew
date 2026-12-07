# Navigation

The rail, the phone drawer and the phone tab bar share one map of the app: six top-level entries, a foldable Projects group and a strip of sibling tabs on the pages that belong to a section.

- **N1** Calmer navigation, for everyone (not behind the ADHD switch). Nobody loses a page or a URL and every page stays within 2 taps, so there is nothing to switch off, and one menu is simpler to maintain than two; AD1's "off means unchanged" covers the features behind the switch only (see AD15). — `assets/vue/components/nav/sections.js`, `NavMenu.vue`, `SectionTabs.vue`, `assets/vue/layouts/AppShell.vue`, `assets/vue/composables/useProjectsFolded.js`
  - **Entries**, in order: Today, Inbox, Tasks, the Projects group, then Garden, Friends and Settings pushed to the bottom of the rail. Each is at least 2.75 rem tall, like project rows, the group toggle and the New project button.
  - **Map**: the entry is highlighted by section membership, and the strip shows the section's tabs (bare paths, no query carried over).

    | Entry | Opens | Highlighted on | Section strip |
    |---|---|---|---|
    | Today | `/` | `/` | none |
    | Inbox | `/inbox` | `/inbox`, `/inbox/sort` | none |
    | Tasks | `/matrix` | `/matrix`, `/upcoming`, `/all`, `/done` | Matrix, Upcoming, All tasks, Done ("Task views") |
    | Projects (group) | toggles the list | never; the current project row is | none |
    | Garden | `/herbarium` | `/herbarium`, `/greenhouse`, `/mysteries`, `/achievements`, `/stats` | Herbarium, Greenhouse, Mysteries (only when enabled), Achievements, Statistics ("Garden") |
    | Friends | `/friends` | `/friends`, `/friends/join/*` | none |
    | Settings | `/settings` | `/settings`, `/credits` | none |

  - `/projects`, `/projects/:id`, `/focus/:id` and the 404 page belong to no section: no entry is highlighted (apart from the current project row) and no strip shows. Credits stays a link on Settings.
  - **Taps from Today**: Today, Inbox, Matrix (Tasks), Herbarium, Friends, Settings, All projects: 1; Upcoming, All tasks, Done, Greenhouse, Mysteries, Achievements, Statistics, Credits: 2; a project: 1 when the group is open, 2 when folded.
  - **Phone**: the tab bar is Today, Inbox, Tasks, Garden, Menu; Tasks and Garden are active on their section's pages, Menu on every other page. The drawer holds the same menu as the rail.
  - **Tasks entry** (#62): the entry for the four task views is named Tasks and opens the Matrix, the page the product owner sorts with, so it is 1 tap and Upcoming becomes 2; a neutral label because All tasks and Done are not upcoming. A 7th entry for the Matrix was rejected, because it would add a rail entry and a 6th phone tab.
  - **Projects group**: a disclosure button (chevron, `aria-expanded`) next to the New project button. Open by default, in the user's own order, followed by an **All projects** row (`/projects`). Folded, the list and All projects are hidden except the current project's row on `/projects/:id`. The state is per device, in `localStorage` key `mossydew.projectsFolded` (`on` = folded); without storage it stays open and works in memory.
  - **Strip**: scrolls sideways on its own when the labels do not fit, current tab scrolled into view, Mysteries tab appears and disappears with the setting without a reload. No motion.
  - Every route keeps working unchanged; the router, the API, the widget and the native apps are not touched.
