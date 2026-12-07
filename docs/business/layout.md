# Layout

The shell is the rail plus the main column (`#main`); this page sets how wide a page's content gets inside it.

## Content column

- **L1** List pages (Today, Inbox, Upcoming, a project, Projects, Done, Friends, Credits, Settings and the other plain `.page` pages) fill the main column up to **60rem** (960px), left-aligned against the gutter. It is the same rule at every width, with ADHD mode on or off, in the classic and cozy designs: the phone (48rem and below) and iPad portrait still fill their column, and iPad landscape (1180px) now fills its 836px column. Blocks inside keep their own narrower caps: Focus 36rem, Inbox sort (progress, card, options, When heading) 40rem, the Settings form 28rem and its intro 36rem. Wide pages (`page--wide`: All tasks, Matrix, Greenhouse, Herbarium, Achievements, Stats, Mysteries) fill the whole column. The section tab strip (`SectionTabs.vue`, `.section-tabs`, above Upcoming and Done) is not capped: it stays full width like the wide pages and the left-aligned page title. — `AppShell.vue` (`.shell__main :deep(.page)`), `SectionTabs.vue`, `e2e/tests/desktop-width.spec.js`

## Decisions taken while the product owner was unavailable

- 60rem: at 960px a row's title gets about 100 characters before wrapping. Wider than that, a short title sits too far from its Do next / Tomorrow / ⋯ buttons.
- One fixed cap, no breakpoint and no `clamp()`: one value to change and test. Below about 1080px the cap is never reached, so iPad landscape gains the 100px that sat empty, on purpose.
- Left-aligned, not centred: the page title and header actions stay at the same x when moving between Today and the wide pages (Matrix, All tasks, Stats).
