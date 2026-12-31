# Business rules

| UI term | Code | Page |
|---|---|---|
| Task | `Planning\Domain\Task` | [tasks.md](tasks.md) |
| Project | `Planning\Domain\Project` | [tasks.md](tasks.md) |
| Subtask | `Planning\Domain\Task` (`parent`) | [tasks.md](tasks.md) |
| Today, Upcoming, Inbox | `Planning\Application\List*TasksHandler` | [tasks.md](tasks.md) |
| Sort one at a time | `assets/vue/presentation/pages/InboxSortPage.vue`, `assets/vue/application/useSorting.ts`, `assets/vue/domain/tasks/sortQueue.ts` | [tasks.md](tasks.md) |
| Brain dump | `assets/vue/presentation/components/tasks/BrainDumpButton.vue`, `assets/vue/application/useBrainDump.ts`, `Planning\Domain\BrainDump` | [tasks.md](tasks.md) |
| Wrap up the day | `assets/vue/presentation/components/tasks/WrapUpDay.vue`, `assets/vue/application/useWrapUp.ts`, `Planning\Application\WrapUpDay\*` | [tasks.md](tasks.md) |
| All tasks | `assets/vue/presentation/pages/AllTasksPage.vue`, `assets/vue/domain/tasks/overview.ts` | [tasks.md](tasks.md) |
| Matrix: Water / Plant / Trim / Compost | `Planning\Domain\Quadrant` (`DoFirst`, `Schedule`, `Delegate`, `Eliminate`) | [tasks.md](tasks.md) |
| XP, level, streak | `Gamification\Domain\{Player, LevelCurve, RewardPolicy, Streak}` | [gamification.md](gamification.md) |
| Herbarium, species, specimen | `Gamification\Domain\Herbarium\{SpeciesCatalog, SpeciesDraw, Specimen}` | [gamification.md](gamification.md) |
| Greenhouse, pot, dew, facility, expedition | `Gamification\Domain\Greenhouse\{Greenhouse, Pot, Facility, DewPolicy}` | [greenhouse.md](greenhouse.md) |
| Achievements | `Gamification\Domain\Achievement\*` | [gamification.md](gamification.md) |
| Moss Mysteries, case, clue, accusation | `Mystery\Domain\{Investigation, CaseGenerator, Solver}` | [mysteries.md](mysteries.md) |
| ADHD mode, Focus, Next up, Fresh start, Make it smaller, I'm stuck, Low energy today, Do next, intro sheet | `Identity\Domain\Settings`, `assets/vue/application/useAdhdMode.ts`, `assets/vue/presentation/components/settings/AdhdIntroSheet.vue` | [adhd.md](adhd.md) |
| Done, statistics | `Planning\Application\ListDoneTasks\*`, `Progress\Application\ShowStatistics\*` | [history.md](history.md) |
| Account, sign-in, theme | `Identity\Domain\*` | [accounts.md](accounts.md) |
| Import from Super Productivity | `Planning\Application\ImportSuperProductivity\*` | [tasks.md](tasks.md) |
| Public API, personal token, changes since | `Identity\Domain\ApiToken`, `Planning\Domain\TaskTombstone`, `Planning\Presentation\Api\V1\*`, `Progress\Presentation\Api\V1\*` | [integrations.md](integrations.md) |
| Friends, invitation link, shared goal | `Social\Domain\{FriendInvite, Friendship, SharedGoal}` | [social.md](social.md) |
| Android and iPad apps, home-screen widget, device token | `Identity\Domain\DeviceToken`, `Planning\Application\ListWidgetTasks\*` | [apps.md](apps.md) |
| Navigation: rail, Projects group, section tabs, phone tab bar | `assets/vue/presentation/components/nav/sections.ts`, `NavMenu.vue`, `SectionTabs.vue` | [navigation.md](navigation.md) |
| What's new, release, patch notes | `Shared\Application\{Changelog, ListChangelog}`, `assets/vue/presentation/pages/ChangelogPage.vue` | [changelog.md](changelog.md) |
| Content column, page width | `assets/vue/presentation/layouts/AppShell.vue` (`.page`, `.page--wide`) | [layout.md](layout.md) |
