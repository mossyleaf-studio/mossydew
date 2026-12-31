# Business rules

| UI term | Code | Page |
|---|---|---|
| Task | `Domain\Planning\Task` | [tasks.md](tasks.md) |
| Project | `Domain\Planning\Project` | [tasks.md](tasks.md) |
| Subtask | `Domain\Planning\Task` (`parent`) | [tasks.md](tasks.md) |
| Today, Upcoming, Inbox | `Application\Planning\List*TasksHandler` | [tasks.md](tasks.md) |
| Sort one at a time | `assets/vue/presentation/pages/InboxSortPage.vue`, `assets/vue/application/useSorting.ts`, `assets/vue/domain/tasks/sortQueue.ts` | [tasks.md](tasks.md) |
| Brain dump | `assets/vue/presentation/components/tasks/BrainDumpButton.vue`, `assets/vue/application/useBrainDump.ts`, `Domain\Planning\BrainDump` | [tasks.md](tasks.md) |
| Wrap up the day | `assets/vue/presentation/components/tasks/WrapUpDay.vue`, `assets/vue/application/useWrapUp.ts`, `Application\Planning\WrapUpDay\*` | [tasks.md](tasks.md) |
| All tasks | `assets/vue/presentation/pages/AllTasksPage.vue`, `assets/vue/domain/tasks/overview.ts` | [tasks.md](tasks.md) |
| Matrix: Water / Plant / Trim / Compost | `Domain\Planning\Quadrant` (`DoFirst`, `Schedule`, `Delegate`, `Eliminate`) | [tasks.md](tasks.md) |
| XP, level, streak | `Domain\Gamification\{Player, LevelCurve, RewardPolicy, Streak}` | [gamification.md](gamification.md) |
| Herbarium, species, specimen | `Domain\Gamification\Herbarium\{SpeciesCatalog, SpeciesDraw, Specimen}` | [gamification.md](gamification.md) |
| Greenhouse, pot, dew, facility, expedition | `Domain\Gamification\Greenhouse\{Greenhouse, Pot, Facility, DewPolicy}` | [greenhouse.md](greenhouse.md) |
| Achievements | `Domain\Gamification\Achievement\*` | [gamification.md](gamification.md) |
| Moss Mysteries, case, clue, accusation | `Domain\Mystery\{Investigation, CaseGenerator, Solver}` | [mysteries.md](mysteries.md) |
| ADHD mode, Focus, Next up, Fresh start, Make it smaller, I'm stuck, Low energy today, Do next, intro sheet | `Domain\Identity\Settings`, `assets/vue/application/useAdhdMode.ts`, `assets/vue/presentation/components/settings/AdhdIntroSheet.vue` | [adhd.md](adhd.md) |
| Done, statistics | `Application\Planning\{ListDoneTasks, ShowStatistics}\*` | [history.md](history.md) |
| Account, sign-in, theme | `Domain\Identity\*` | [accounts.md](accounts.md) |
| Import from Super Productivity | `Application\Planning\ImportSuperProductivity\*` | [tasks.md](tasks.md) |
| Public API, personal token, changes since | `Domain\Identity\ApiToken`, `Domain\Planning\TaskTombstone`, `Presentation\Api\V1\*` | [integrations.md](integrations.md) |
| Friends, invitation link, shared goal | `Domain\Social\{FriendInvite, Friendship, SharedGoal}` | [social.md](social.md) |
| Android and iPad apps, home-screen widget, device token | `Domain\Identity\DeviceToken`, `Application\Planning\ListWidgetTasks\*` | [apps.md](apps.md) |
| Navigation: rail, Projects group, section tabs, phone tab bar | `assets/vue/presentation/components/nav/sections.ts`, `NavMenu.vue`, `SectionTabs.vue` | [navigation.md](navigation.md) |
| Content column, page width | `assets/vue/presentation/layouts/AppShell.vue` (`.page`, `.page--wide`) | [layout.md](layout.md) |
