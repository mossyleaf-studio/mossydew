# Navigation

The rail, the phone drawer and the phone tab bar share one map of the app: seven top-level entries, a foldable Projects group and a strip of sibling tabs on the pages that belong to a section.

- **N1** Calmer navigation, for everyone (not behind the ADHD switch). Nobody loses a page or a URL and every page stays within 2 taps, so there is nothing to switch off, and one menu is simpler to maintain than two; AD1's "off means unchanged" covers the features behind the switch only (see AD15). — `assets/vue/presentation/components/nav/sections.ts`, `NavMenu.vue`, `SectionTabs.vue`, `assets/vue/presentation/layouts/AppShell.vue`, `assets/vue/application/useProjectsFolded.ts`
  - **Entries**, in order: Today, Inbox, Tasks, the Projects group, then two groups pushed to the bottom of the rail: Garden and Progress (the game), then Friends and Settings, apart by the gap the rail puts between its other blocks (no divider, no label). Each is at least 2.75 rem tall, like project rows, the group toggle and the New project button.
  - **Map**: the entry is highlighted by section membership, and the strip shows the section's tabs (bare paths, no query carried over).

    | Entry | Opens | Highlighted on | Section strip |
    |---|---|---|---|
    | Today | `/` | `/` | none |
    | Inbox | `/inbox` | `/inbox`, `/inbox/sort` | none |
    | Tasks | `/matrix` | `/matrix`, `/upcoming`, `/all`, `/done` | Matrix, Upcoming, All tasks, Done ("Task views") |
    | Projects (group) | toggles the list | never; the current project row is | none |
    | Garden | `/greenhouse` | `/greenhouse`, `/herbarium`, `/mysteries` | Greenhouse, Herbarium, Mysteries (only when enabled) ("Garden") |
    | Progress | `/stats` | `/stats`, `/achievements` | Statistics, Achievements ("Progress") |
    | Friends | `/friends` | `/friends`, `/friends/join/*` | none |
    | Settings | `/settings` | `/settings`, `/settings/changelog`, `/credits` | none |

  - `/projects`, `/projects/:id`, `/focus/:id` and the 404 page belong to no section: no entry is highlighted (apart from the current project row) and no strip shows. Credits and What's new stay links on Settings.
  - **Taps from Today**: Today, Inbox, Matrix (Tasks), Greenhouse (Garden), Statistics (Progress), Friends, Settings, All projects: 1; Upcoming, All tasks, Done, Herbarium (also 1 through the species count), Mysteries, Achievements, Credits, What's new: 2; a project: 1 when the group is open, 2 when folded.
  - **Phone**: the tab bar is Today, Inbox, Tasks, Garden, Menu; Tasks and Garden are active on their section's pages, Menu on every other page (Progress pages, Friends, Settings and the pages of no section). The drawer holds the same menu as the rail. Greenhouse is 1 tap (Garden tab), Herbarium and Statistics (Menu, Progress) 2, Achievements 3, accepted like Credits because the 2-tap rule is measured on the rail, which the product owner uses on the iPad.
  - **Keyboard**: a control reached with Tab or Shift+Tab is shown entirely above the tab bar, the selection bar and the Brain dump pill; a click or a tap never moves the page. A button's tooltip opens on keyboard focus, never after a click or a tap that moves the focus. — `assets/vue/presentation/composables/useTabInView.ts`, `assets/vue/presentation/layouts/AppShell.vue`
  - **Tasks entry**: the entry for the four task views is named Tasks and opens the Matrix, the page the product owner sorts with, so it is 1 tap and Upcoming becomes 2; a neutral label because All tasks and Done are not upcoming. A 7th entry for the Matrix was rejected, because it would add a rail entry and a 6th phone tab.
  - **Garden and Progress entries**: Garden opens the Greenhouse, the game loop played every day (dew, upgrades, expeditions); the Herbarium is the collection, one tab away and still 1 tap through the species count in PlayerProgress. A Progress entry (Trophy) after Garden opens Statistics, which changes every day, with Achievements as its second tab. Friends and Settings form their own group so Friends no longer reads as part of the garden; no Garden page links to Friends, and PlayerProgress links only the herbarium and the greenhouse. Rejected: Achievements and Statistics only behind PlayerProgress (no highlighted entry, a new user would not find them); under Settings (Settings configures the app, it does not show results); Friends as a Progress tab (shared goals are not personal progress, and Friends would go from 1 tap to 2); a 6th phone tab (same reason as the Tasks entry).
  - **Projects group**: a disclosure button (chevron, `aria-expanded`) next to the New project button. Open by default, in the user's own order, followed by an **All projects** row (`/projects`). Folded, the list and All projects are hidden except the current project's row on `/projects/:id`. The state is per device, in `localStorage` key `mossydew.projectsFolded` (`on` = folded); without storage it stays open and works in memory.
  - **Strip**: scrolls sideways on its own when the labels do not fit, current tab scrolled into view, Mysteries tab appears and disappears with the setting without a reload. No motion.
