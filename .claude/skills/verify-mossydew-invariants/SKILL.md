---
name: verify-mossydew-invariants
description: Checks MossyDew's hardest promises - rewards are earned once when two requests arrive together, nobody reaches another user's data, repeating tasks land on the right day. Run it before finishing any change to completing, reopening, deleting or repeating a task, XP, dew, the greenhouse, shared goals, friend invites, Moss Mysteries, the Injust feed, a database lock or transaction, an owner filter, or a route under /api or /widget.
---

# Verify MossyDew's invariants

```sh
.claude/skills/verify-mossydew-invariants/run
```

About 40 seconds. It needs Docker, and Java 11 or later for the model. It starts its own Postgres with no published port, and removes it at the end. One part only: `run races`, `run races "part of a scenario name"`, `run isolation`, `run recurrence`, `run model`. On a fresh checkout, the first run also installs `vendor/`.

- `ok`: the promise held in every case tried.
- `KNOWN`: broken today by a bug listed below. The run still passes.
- `FAIL`: something changed. Either a promise broke, or a known bug no longer happens.

## What is checked

| Part | Promise | Harm if it breaks | How far it looks |
| --- | --- | --- | --- |
| `races` | Two requests at the same moment end as if one had come after the other. | Dew and XP paid twice or lost, a task that stays open, an error page. | 17 pairs of requests on the real handlers and a real Postgres. One request is stopped before each of its SQL statements in turn while the other runs. About 620 orders. |
| `isolation` | No request shows or changes another user's data. | Somebody reads or edits a stranger's tasks. | 71 requests over every route of the app's own router. It searches each answer for the other user's data and compares the whole database before and after. |
| `recurrence` | The next occurrence of a repeating task is after today, on the right step, with its deadline gap. | Rent or medicine shows up on the wrong day. | 119,280 cases: start days from 25 December to 4 March of a leap year, all units, six intervals, done early or late. |
| `model` | Rewards stay right and nothing deadlocks, with four requests at once. | Same as `races`. | Every order of two completions of one task, one Undo and one friend reaching the shared goal. `today.cfg` is the code as it is, `fixed.cfg` the fix proposed below. |

What it does not cover: three or more real requests at once, a request stopped twice, MossyDew's own sign-in, and the browser side. In `races`, a promise already marked known in a scenario can hide a second bug in the same promise of that scenario.

## Does a change touch it?

| Changed code | Part |
| --- | --- |
| `CompleteTaskHandler`, `ReopenTaskHandler`, `DeleteTaskHandler`, `ContinueSeries`, `GatherTaskDew`, `AdvanceGoals`, `RevealClues`, `CollectSpecies`, `AchievementCheck`, `Player`, `Task::claimReward()` and `forfeitReward()` | `races`, `model` |
| `lockedOf()` of `DoctrineGreenhouseRepository`, `lockedOpenOf()` of `DoctrineSharedGoalRepository`, `openLockedOf()` of `DoctrineInvestigationRepository`, `DoctrineAtomicChange` | `races`, `model` |
| `UpgradeFacilityHandler`, `LaunchExpeditionHandler`, `PlantMossHandler`, `TakeNotesHandler`, `AccuseHandler`, `AcceptInviteHandler`, `ReceiveInjustFeedHandler` | `races` |
| any controller or route, `OwnerScope`, any Doctrine repository or `*Queries` | `isolation` |
| `Recurrence`, `Task::nextOccurrence()` | `recurrence` |

Last confirmed against commit `c4c01fc`. To see what moved since:

```sh
git diff --stat c4c01fc -- src config migrations
```

Move that commit only after you have read that diff and checked that the scenarios, the route lists and the model still describe the code. A green run alone is not enough: a new handler that takes part in a reward is not covered until it has a scenario.

## Known bugs

All of them happen on the real code. The fix for R1 to R4: lock the player's row before reading the task and the player, and lock goals before the greenhouse in `ReopenTaskHandler`. It was tried on the real handlers: R1 to R4 stopped, and R5 for completions.

- **R1** The same request twice at once (a double tap, two devices) pays dew twice, or takes it back twice, sometimes XP too. A repeating task gets two next occurrences. `CompleteTaskHandler` and `ReopenTaskHandler` read the task before any lock, so both see it open.
- **R2** Two different tasks completed at once: the XP of one is lost. `Player` is read before any lock and its XP is saved as a total.
- **R3** The last two subtasks completed at once: each sees the other still open, so the parent stays open and unrewarded.
- **R4** Undo in `ReopenTaskHandler` locks the greenhouse, then the goals; everything else does the opposite. With a shared goal open, Postgres stops one of the two requests: error page, nothing saved. Breaks SG5 of `docs/business/social.md`.
- **R5** A unique index turns the second request into an error page: the same achievement unlocked twice (the completion is saved), the same last moss drawn twice (the completion is lost), an Injust event with the same number (the feed is lost until the next one).
- **R6** The Injust feed deletes a task that was completed a moment before, because it decided on an older read. Breaks I5 of `docs/business/integrations.md`.
- **R7** Two people accept the same invite link at once: both become friends. Breaks F2 of `docs/business/social.md`. `AcceptInviteHandler` reads the invite without a lock.
- **R8** A task repeating on the 29th, 30th or 31st moves to an earlier day for good after a short month: 31 January, 28 February, 28 March. `Recurrence::next()` starts from the last occurrence. R3 of `docs/business/tasks.md` says months keep the day.

When you fix one, the run says FAIL with "right in every order now". Take it off: the `known` line of the scenario in `checks/races.php`, `KNOWN` in `checks/recurrence.php`, and `known_in_model` in `run` with the two constants of `model/today.cfg`. Then delete it here.

## Reading a FAIL

- **races**: "complete is stopped before its statement 8 (SELECT …), complete runs, then the first goes on: dew is 6, one after the other gives 12". Tell it as a story: what had the first request already read, and what did the second change before it went on? A real bug means a value read before the lock was used after it. It is a mistake in the check if the two answers differ only by something the user never sees (an id, a time, a random draw): make the fixture fixed, or leave that field out of `$look`. A `FAIL` on a lock you removed on purpose is a real bug.
- **isolation, "shows" or "changed"**: always a real leak, unless the data was the visitor's own. "New route": add it to `$targeted` (it takes an id), `$plain` (it does not) or `$notOwnerScoped` (it has no owner), in `checks/isolation.php`. "The owner's own request answers 422": the request in the list is wrong, so it proved nothing.
- **recurrence**: the line gives the start, the rule and the day it was completed. Work the date out by hand and compare with R3 of `docs/business/tasks.md`.
- **model**: TLC prints numbered states. Read only what changed between two states: `pc` says who moved, `sawXp` what that request remembers, `xp`, `dew` and `goal` what is saved. `/statechart` tells the same path in plain words. Then look for the same story in `races`. If the real code cannot do it, the model is wrong, not the code.

Never drop a scenario or a route, add a bug id to `known`, or loosen a promise to get a pass, unless `docs/business/` says the new behaviour is right.

## When a change is intended

- A new action that pays or takes XP, dew, mosses or goal points: one line in `checks/operations.php`, one scenario in `checks/races.php`.
- A new value the user would miss: add it to `$look` in `checks/races.php`.
- A change in the order of reads, locks or saves: change the same step in `model/Rewards.tla`. `ReadTask` is `tasks->get()` and the first lines of the handlers, `ReadPlayer` is `players->of()`, `TakeLock` the two locking queries, `CommitComplete` and `CommitReopen` the `transaction->commit()`, `friend` is `AdvanceGoals` paying a friend's bonus.
- A new rule for repeating: rewrite `$stepsAfter` in `checks/recurrence.php`. It works the date out on its own, so never call `Recurrence` from it.

Before you trust a change to a check, break the real code once, see FAIL, and put it back. These breaks were seen to fail:

| Break | Scenario that fails |
| --- | --- |
| no lock in `lockedOf()` | facility upgraded twice, expeditions, and more |
| no lock in `lockedOpenOf()` | two friends complete the last task of a shared goal |
| no lock in `openLockedOf()` | case notes saved while the case is solved |
| `OwnerScope::findOneBy()` without the owner, `DoctrineTaskQueries` without `restrict()` | `isolation` |
| `<` for `<=`, a fixed gap, weeks of eight days in the recurrence code | `recurrence` |

## Left out, and why

- **Moss Mysteries solver**: `SolverTest` already compares it with an exhaustive count.
- **Dew amounts and streak rest days**: plain arithmetic, held by unit tests.
- **Injust task sharing as a protocol**: the other half lives in Injust Release, whose own verify skill checks it.
- **Super Productivity import**: runs once per user.
- **Screens showing an older answer**: the next refresh, a minute at most, puts them right.
