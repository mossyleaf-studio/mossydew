# MossyDew — project guide for Claude

Gamified task manager from the MossyTrunk ecosystem, with a moss herbarium to fill. Tasks (with a planned day and an optional deadline) live in projects or in the inbox; **Today** is a work context that gathers tasks from every project; the **Eisenhower matrix** orders every list; completing tasks earns XP and streaks; every level (flat 150 XP) crossed adds a random moss species (iNaturalist photo, rarity-weighted) to the user's herbarium, alongside achievements; collected mosses grow in an upgradable **greenhouse** that never produces over time: completed tasks bring dew (Plant most), and the bigger the greenhouse, the more dew each task brings; dew is spent on instant facility upgrades and expeditions for new mosses. Optional **Moss Mysteries** (Settings toggle): a generated logic grid (`Mystery\Domain\CaseGenerator`, proven unique by `Solver`) whose clues are revealed one per completed task. Optional **ADHD mode** (Settings toggle, off by default, `docs/business/adhd.md`): one per-user switch under which touch-first helpers for prioritising and starting tasks are added; off leaves MossyDew unchanged.
UI languages: **English and French**. URLs, code, commits: **English**.

**Business rules live in [`docs/business/`](docs/business/README.md)** — read the relevant page before touching a domain concept, and update it in the same commit when a rule changes.

Architecture and conventions mirror `~/Sites/mossyleaf-studio/mossytrunk` (read its `CLAUDE.md` when in doubt); deliberate differences are listed under « Differences from MossyTrunk » below.

## Code style

- **Never write comments** — no docblocks, no inline `//`/`#`, no `<!-- -->`, no `{# #}`. Only type-only PHPDoc the type system needs (`@return list<Task>`, `@param iterable<AchievementRule>`) is allowed.
- **SOLID in every layer**: one use case per handler, one route per controller, one exception per file; extend by adding a class (an `AchievementRule`, a controller, an exception subclass), not by growing `switch`/`instanceof` branches; Domain and Application own their ports.

Generic Symfony conventions: see `AGENTS.md` (this file wins when they disagree).

## Stack

- Symfony, PHP (FrankenPHP), Doctrine ORM, PostgreSQL, ULIDs.
- Vue 3 SPA (vue-router) mounted in one Twig shell, bundled by **Vite** through `pentatrion/vite-bundle` (`vite_entry_script_tags('app')`). The sign-in error page is a second entry (`auth`).
- Tests: PHPUnit (unit + functional, DAMA rollback), Vitest (JS modules in `node`, components in `happy-dom`), Playwright (e2e).

## Running things (always in Docker)

```bash
make up              # php + database + node (Vite dev server, 127.0.0.1:5174 only) + mock mossyleaf accounts (:8091) → http://localhost:8090
make db              # create + migrate dev DB
make fixtures        # demo data (fixtures/Story)
make migration       # doctrine:migrations:diff after mapping changes
make test            # PHPUnit (serial, app_test); make test-unit / test-functional
make crap            # PHPUnit with pcov through paratest in PHPUNIT_PROCESSES processes (default 4), each on its own app_testN database (make db-test-lanes), then bin/crap
make mutation-changed # Infection on the changed lines of src (BASE, FILES), once MUTATION is set in the Makefile
make test-js         # Vitest: projects node (*.test.js|ts) and dom (*.dom.test.js|ts)
make lint-js         # ESLint on assets and e2e, 0 warnings, then vue-tsc (types)
make deptrac / make cs / make cs-fix / make phpstan   # keep all at 0
make e2e             # Playwright against php-e2e (APP_ENV=test), 4 lanes: one FrankenPHP worker and one database per lane (E2E_LANES=1 for one, 4 at most); every test starts from the fixtures
make audit           # composer audit + npm audit (high and above)
make gate            # before the pull request: checks what the branch changed, on a copy of the checkout in a stack of its own, after fixing its style; CI runs the rest (docs/guides/testing.md)
make check           # while coding: fixes the style of the changed files and runs their types and tests (needs `make up`; BASE=<commit>, TESTS=<paths>)
make journeys JOURNEYS="<steps files>" # replays scripts of verify-mossydew, each on fresh fixtures
make qa              # every check and e2e at the same time, whatever changed
```

`make gate` runs the house rules, then, for what changed only: Deptrac and PHPStan, `vue-tsc` and Vitest, PHPUnit on the tests concerned (changed, importing or namesake, the context's test folders and `gate.testedBy` of `rules.json`), CRAP and mutants on the changed classes (`git add` a new file first), the invariants, the journeys, the changed specs, the specs of the changed pages and `test-timing`. Every other test and spec is left to CI.

Shared make targets (`common.mk`, `android.mk`), the gate and its tools (`bin/`), CI and the PHPUnit config are synced from `~/Sites/mossyleaf-studio/toolchain`: change them there and run its `./sync`, never edit the copies here. `deptrac.yaml` belongs to MossyDew: `.toolchain-own` lists it so that `./sync` leaves it alone, edit it here.

## Backend architecture (Onion) — `src/`

`src/` holds one folder per bounded context, plus `Shared` (the technical code no context owns) and `Kernel.php`. `make rules` refuses a file anywhere else (`layout`).

| Layer | Contains | May depend on |
|---|---|---|
| `Domain/` | Entities (rich, **no setters**), value objects, domain services (`RewardPolicy`, `AchievementReferee`), repository **interfaces**, exceptions | nothing |
| `Application/` | Use cases `<UseCase>/{Command, Handler}`, views (`TaskView`, `PlayerView`), ports (`TaskQueries`, `PlayerStatsLedger`, `CurrentUser`, `Transaction`) | Domain |
| `Infrastructure/` | Doctrine repositories and read ports, security adapters (mossyleaf accounts OIDC client), console | Domain, Application |
| `Presentation/` | `Api/` JSON controllers + payload DTOs, `Web/` Twig shells and auth pages | Application, Domain |

Contexts: `Identity`, `Planning`, `Gamification`, `Social`, `Mystery`, and `Progress` (where a completed task meets the game: complete, reopen, statistics; no `Domain`). `make deptrac` enforces the Domain dependencies below and the Application ones of [backend.md](docs/guides/backend.md#application-dependencies); a new context folder must be declared in `deptrac.yaml` and `bin/rules_local.py`.

- **Allowed Domain dependencies** (each context also uses `Shared`, which uses no context): Identity none; Planning, Social, Mystery: Identity; Gamification: Identity, Planning.

## Rules for every change

- **Sign-in = mossyleaf accounts**: no password, sign-up or invitation code here ([security.md](docs/guides/security.md)).
- **Owner scoping**: every user-owned aggregate has an `owner` and every query on it filters on that owner ([security.md](docs/guides/security.md#owner-scoping)).
- **Never hardcode a user-visible string**: it is translated in every locale ([frontend.md](docs/guides/frontend.md)).

## Guides

Read the guide before touching its area (plain links, not imports: open one only when the ticket needs it).

| You touch | Read first |
|---|---|
| a handler, repository, controller, exception, date, lock or achievement (`src/`) | [`docs/guides/backend.md`](docs/guides/backend.md) |
| a user setting (a new one, or how one is saved) | [`docs/guides/backend.md`](docs/guides/backend.md#user-settings) |
| sign-in, sessions, users, tokens or owner scoping | [`docs/guides/security.md`](docs/guides/security.md) |
| a page, component, form, style, icon or asset (`assets/`, `templates/`) | [`docs/guides/frontend.md`](docs/guides/frontend.md) |
| a test, fixture, the gate, CRAP, mutation or house-rule checks | [`docs/guides/testing.md`](docs/guides/testing.md) |
| error reporting, profiling, the production image or deploy | [`docs/guides/operations.md`](docs/guides/operations.md) |
| the Android or iPad app, or `/widget/*` | [`docs/apps.md`](docs/apps.md) and [`docs/business/apps.md`](docs/business/apps.md) |
| a business rule of a domain concept | [`docs/business/`](docs/business/README.md) |

## Differences from MossyTrunk

- Vite + vue-router SPA instead of Encore + UX Vue + Turbo (the rail progress stays mounted between pages).
- Owner scoping instead of workspaces; every user has their own data.

## Git

One commit per feature, conventional messages. No co-author lines.

## Verification

The `verify-mossydew` skill ([SKILL.md](.claude/skills/verify-mossydew/SKILL.md)) drives the app the way a user does and captures proof.

- **Use**: before saying a change works, replay the journeys (`.claude/skills/verify-mossydew/steps/<feature>.mjs`) of the features it touches, each after a `verify reset`; `features/` says what each one drives.
- **Update**: `features/` lists every feature and every way to reach it. A change that adds, removes, renames or moves anything the user sees or clicks updates it in the same commit.
