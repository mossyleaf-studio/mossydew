# Backend

Read this before changing a handler, a repository, a controller, an exception, a date or an achievement in `src/`. The layers and the Domain dependencies are in [CLAUDE.md](../../CLAUDE.md#backend-architecture-onion--src).

## Application dependencies

- **Application dependencies**: a context's Application may use its own Domain, the Domain and Application of `Shared` (`Transaction`, `AtomicChange` in `src/Shared/Application/`, which use only `Shared`), and nothing else, except the edges below (`deptrac.yaml`: remove one when the code stops needing it, never add one).

| Application of | also uses the Application of | also uses the Domain of |
|---|---|---|
| Identity | none | Gamification |
| Planning | Gamification, Identity | Gamification, Identity |
| Gamification | Identity | Identity, Planning |
| Social | Gamification, Identity | Gamification, Identity |
| Mystery | Gamification, Identity | Identity |
| Progress | Gamification, Identity, Mystery, Planning, Social | Gamification, Planning, Social |

## Rules

- Doctrine mapping = attributes on Domain entities. Dates without time (`plannedOn`, `dueOn`, streak days) are `date_immutable` built through `Shared\Domain\Day` — never `new \DateTimeImmutable()` for a day.
- **"Today" depends on the user's time zone** (`User::today($now)`, `Identity\Application\Today`): never compare days with the server clock directly.
- Invariants throw `DomainException` subclasses (`<Context>/Domain/Exception/<Violation>.php`) → 422 `problem+json` (404 for `NotFound`) through `DomainExceptionListener`, message translated from `translations/exceptions+intl-icu.<locale>.yaml`.
- Handlers are invokable, end with `Transaction::commit()`. No bus, no domain events: `CompleteTaskHandler` calls one step per context: `CompleteAndRepeat` → `RewardTasks` → `AdvanceGoals` → `GatherTaskDew` → `RevealClues`, then `AchievementCheck` after the commit; `ReopenTaskHandler` calls `WithdrawFromGoals` → `TakeBackRewards`.
- **Writes and locks**, checked by `make rules`: only a handler calls `Transaction::commit()`, and only `DoctrineTransaction` flushes; several writes that must hold together go through `AtomicChange::apply()` (only `DoctrineAtomicChange` drives a transaction); no `executeStatement`, no bulk `UPDATE`/`DELETE`; database locks stay in the repositories and slots that take one. The exceptions and their reasons are in `rules.json` (`restricted`). A `GET` route reaches no class that writes (`bin/rules_local.py`).
- Achievements: one `AchievementRule` class per achievement (auto-tagged `app.achievement_rule`, listed by `#[AsTaggedItem(priority)]`, highest first), translations for its title/description in `assets/vue/i18n/<locale>/achievements.json`.

## User settings

A new setting is one constructor line with its default in `Identity\Domain\Settings`, with no migration: `User` keeps them together in one JSON column, `PATCH /api/me/settings` saves the ones it names under a row lock, and the SPA reads `settings.<name>` and calls `saveSettings({ <name>: value })` (`assets/vue/application/useSettings.ts`, which also types it). `make rules` rejects a new property on `User` or a new `/api/me/` endpoint. Low energy keeps its own endpoint (AD12).
