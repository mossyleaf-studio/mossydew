# MossyDew — project guide for Claude

Gamified task manager from the MossyTrunk ecosystem, with a moss herbarium to fill. Tasks (with a planned day and an optional deadline) live in projects or in the inbox; **Today** is a work context that gathers tasks from every project; the **Eisenhower matrix** orders every list; completing tasks earns XP and streaks; every level (flat 150 XP) crossed adds a random moss species (iNaturalist photo, rarity-weighted) to the user's herbarium, alongside achievements; collected mosses grow in an upgradable **greenhouse** that never produces over time: completed tasks bring dew (Plant most), and the bigger the greenhouse, the more dew each task brings; dew is spent on instant facility upgrades and expeditions for new mosses. Optional **Moss Mysteries** (Settings toggle): a generated logic grid (`Domain\Mystery\CaseGenerator`, proven unique by `Solver`) whose clues are revealed one per completed task. Optional **ADHD mode** (Settings toggle, off by default, `docs/business/adhd.md`): one per-user switch under which touch-first helpers for prioritising and starting tasks are added; off leaves MossyDew unchanged.
UI languages: **English and French**. URLs, code, commits: **English**.

**Business rules live in [`docs/business/`](docs/business/README.md)** — read the relevant page before touching a domain concept, and update it in the same commit when a rule changes.

Architecture and conventions mirror `~/Sites/mossyleaf-studio/mossytrunk` (read its `CLAUDE.md` when in doubt); deliberate differences are listed at the end of this file.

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
make gate            # before the pull request: the checks its CI runs for what the branch changed, the invariants when src, config or migrations changed, and only the browser specs the branch touched (CI runs the rest); a step that passed on the same files is not run again
make check           # while coding: fixes the style of the changed files and runs their types and tests (needs `make up`; BASE=<commit>, TESTS=<paths>)
make journeys JOURNEYS="<steps files>" # replays scripts of verify-mossydew, each on fresh fixtures
make qa              # every check and e2e at the same time, whatever changed
```

A test never measures a duration with `hrtime` or `microtime` (`make rules` refuses it): count the queries, or measure the processor time in the `timing` group (`MeasuresProcessorTime`).

Shared make targets (`common.mk`, `android.mk`), CI and the PHPUnit config are synced from `~/Sites/mossyleaf-studio/toolchain`: change them there and run its `./sync`, never edit the copies here. `deptrac.yaml` belongs to MossyDew: `.toolchain-own` lists it so that `./sync` leaves it alone, edit it here.

## Backend architecture (Onion) — `src/`

| Layer | Contains | May depend on |
|---|---|---|
| `Domain/` | Entities (rich, **no setters**), value objects, domain services (`RewardPolicy`, `AchievementReferee`), repository **interfaces**, exceptions | nothing |
| `Application/` | Use cases `<Context>/<UseCase>/{Command, Handler}`, views (`TaskView`, `PlayerView`), ports (`TaskQueries`, `PlayerStatsLedger`, `CurrentUser`, `Transaction`) | Domain |
| `Infrastructure/` | Doctrine repositories and read ports, security adapters (mossyleaf accounts OIDC client), console | Domain, Application |
| `Presentation/` | `Api/` JSON controllers + payload DTOs, `Web/` Twig shells and auth pages | Application, Domain |

Contexts: `Identity`, `Planning`, `Gamification`, `Social`, `Mystery`. `make deptrac` enforces both rules below; a new context folder must be declared in `deptrac.yaml`.

- **Allowed Domain dependencies** (each context also uses `Shared`, which uses no context): Identity none; Planning, Social, Mystery: Identity; Gamification: Identity, Planning.
- **Application dependencies**: a context's Application may use its own Domain, `Domain\Shared`, the files directly in `src/Application/` (`Transaction`, `AtomicChange`, which use only `Domain\Shared`), and nothing else, except the edges below (frozen at today's: remove one when the code stops needing it, never add one).

| Application of | also uses the Application of | also uses the Domain of |
|---|---|---|
| Identity | none | Gamification |
| Planning | Gamification, Identity, Mystery, Social | Gamification, Identity, Social |
| Gamification | Identity, Planning | Identity, Planning |
| Social | Gamification, Identity, Planning | Gamification, Identity |
| Mystery | Gamification, Identity | Identity, Planning |

- Doctrine mapping = attributes on Domain entities. Dates without time (`plannedOn`, `dueOn`, streak days) are `date_immutable` built through `Domain\Shared\Day` — never `new \DateTimeImmutable()` for a day.
- **"Today" depends on the user's time zone** (`User::today($now)`, `Application\Planning\Today`): never compare days with the server clock directly.
- Invariants throw `DomainException` subclasses (`<Context>/Exception/<Violation>.php`) → 422 `problem+json` (404 for `NotFound`) through `DomainExceptionListener`, message translated from `translations/exceptions+intl-icu.<locale>.yaml`.
- Handlers are invokable, end with `Transaction::commit()`. No bus, no domain events: `CompleteTaskHandler` orchestrates task → reward → player → greenhouse dew → `AchievementCheck`.
- **Writes and locks**, checked by `make rules`: only a handler calls `Transaction::commit()`, and only `DoctrineTransaction` flushes; several writes that must hold together go through `AtomicChange::apply()` (only `DoctrineAtomicChange` drives a transaction); no `executeStatement`, no bulk `UPDATE`/`DELETE`; database locks stay in the repositories and slots that take one. The exceptions and their reasons are in `rules.json` (`restricted`). A `GET` route reaches no class that writes (`bin/rules_local.py`).
- **Owner scoping**: every user-owned aggregate (`Task`, `Project`, …) has an `owner`; Doctrine repositories/read ports filter through `Infrastructure\Persistence\Doctrine\OwnerScope` (a new query must too). Another user's id answers 404. Two checks hold it: `make rules` (`restricted` in `rules.json`: a Doctrine query outside `OwnerScope::restrict()`, or SQL on a table without `owner_id = :owner`; a deliberate exception is listed there, in `allow` with its reason in `allowReasons`) and `tests/Functional/Infrastructure/Persistence/OwnerFiltersTest.php`, which calls every public reader as another user: a new reader needs its row there.
- Achievements: one `AchievementRule` class per achievement (auto-tagged `app.achievement_rule`, listed by `#[AsTaggedItem(priority)]`, highest first), translations for its title/description in `assets/vue/i18n/<locale>/achievements.json`.

## Accounts & security

- **Sign-in = mossyleaf accounts** (Authentik at `accounts.mossyleaf.studio`, project `~/Sites/mossyleaf-studio/accounts`, shared with MossyTrunk): no password, sign-up or invitation code here. `/login` redirects there (OIDC code flow + PKCE, `OidcSingleSignOn` of the bundle below), `/login/check` (`AccountsAuthenticator`) exchanges the code, reads userinfo and runs `SignInHandler` (rules: `docs/business/accounts.md` A1, A1b). Config: `ACCOUNTS_URL`, `OIDC_*` env vars.
- Dev and e2e use a mock OIDC server (`oidc` service, http://localhost:8091): type `demo` (fixture account) or any name plus claims `{"email": "…", "name": "…"}` for a new account. PHPUnit uses `Tests\Support\FakeAccounts` (`https://accounts.test`).
- The code shared with the other mossyleaf apps is the Composer package `mossyleaf-studio/sign-in-bundle` (namespace `Mossyleaf\SignIn`, repository https://github.com/mossyleaf-studio/sign-in-bundle, whose README says what an app must provide): change it there, release a version, then run `docker compose exec php composer update mossyleaf-studio/sign-in-bundle` here. `AccountsAuthenticator`, `UserProvider`, `SignInHandler`, `LoginController` and `AuthenticationEntryPoint` stay in `src`.
- Session firewall with the `AccountsAuthenticator`, sessions in PostgreSQL (`PdoSessionHandler`), remember-me always on (so phones stay signed in), CSRF logout that also ends the mossyleaf session. The JSON API uses the session cookie; `SameOriginGuard` rejects cross-site writes.
- Playwright signs in through the test-only `POST /login/e2e` (`Tests\Support\EndToEndSignInController`, routed under `when@test` only, so 404 in dev and prod); `auth.spec.js` keeps the real OIDC flow.
- **Every browser test starts from the fixtures**: in `php-e2e` only (`E2E_ROLLBACK=1`, `FRANKENPHP_LOOP_MAX=0`), each lane's worker keeps one database transaction open across requests (DAMA static connection, sessions included), and an automatic fixture of `test.js` rolls it back before each test through the test-only `POST /login/e2e/rollback` (`Tests\Support\EndToEnd\`).
- Sync between devices = same account; the server is the source of truth, the SPA refetches on focus and every minute while visible.

## Frontend — `assets/`

- `app.js` mounts the SPA in `templates/app.html.twig` (`#app-session`, `#app-preload` filled by `AppShellController` through `ApiPreload`). A new page that loads data on mount adds its URL to `AppShellController::pageUrls()`.
- **Page header actions** (`PageHeader`): visible text, at most one primary button and it is the rightmost, delete first among the edit actions and set apart (`danger-text`); the Upcoming arrows are the exception.
- `vue/layouts/AppShell.vue` keeps the rail (with **PlayerProgress**: level, XP bar, herbarium link, streak) or the phone strip and tab bar mounted across routes. Pages are thin orchestrators.
- **A new front-end file is TypeScript** (a component: `<script setup lang="ts">`; a test: `.test.ts`, `.dom.test.ts`). `untypedFront` in `rules.json` lists the files of `assets/` not converted yet: it only shrinks (`make rules`), and only the typed files are type-checked (`tsconfig.json`). A task from the API is `Task` (`vue/tasks/task.ts`), changed by hand with `TaskView.php`.
- Data goes through `composables/useApi.ts` (`load` = stale-while-revalidate, writes send `X-Refresh`, see MossyTrunk). Task ordering on the client uses `vue/tasks/compareTasks.ts`, which must match `DoctrineTaskQueries::ordered()` (Vitest covers it).
- **Keyboard focus is never lost**: `composables/useKeptFocus.ts` (called once in `AppShell`) gives it to the control that replaces a removed one, to the opener of a closed dialog, or to `main` on a new page. A button that saves stays focusable: `aria-disabled` and `ignoreWhenUnavailable`, as in `BaseButton` and `IconButton`, never `disabled`; a composer whose button hides when empty puts the focus back in its field.
- Interactive widgets on **Reka UI**; icons imported from `assets/vue/icons.js`, never from `@lucide/vue` directly: each name renders Lucide or Phosphor (duotone for navigation/decoration, bold for actions) depending on the user's icon set (`size` in rem); a new icon is added there with both. No native select/checkbox/date inputs.
- CSS: BEM, `<style scoped>`, tokens in `assets/styles/tokens.css`, **rem only** (except inside SVG drawings, whose transforms and font sizes are in viewBox user units). Same look as MossyTrunk: tokens derived from the user's theme (`--theme-background`, `--theme-accent` on `<html>`, chosen in Settings › Appearance, same five presets as MossyTrunk, default mossy green on light grey): never hardcode a colour outside SVG drawings. White surfaces, thin borders, `--radius` 0.5rem. Fonts: Patua One (display, lowercase `mossydew` wordmark), Inter (text), self-hosted via `@fontsource`. The optional **cozy design** (`data-design="cozy"` on `<html>`, muhmeal's look with the user's colours) only overrides tokens at the end of `tokens.css` (Fredoka/Nunito, `--radius`, `--border-width`, `--lip`, `--font-display-weight`): use those tokens instead of hardcoding border widths or display weights.
- **ESLint rules** (`eslint.config.js`, on top of the synced `eslint.base.js`, tested by `eslint.rules.test.js`): requests only through `useApi`; storage only through `withStorage` (`device/storage.ts`); the current day or time only from `useDates` (`today`, `now`); an awaited read goes through `api.load`; a `v-for` row holding inputs has a stable `:key`; no `v-html`. Exemptions are listed there with their reason.
- **Never hardcode a user-visible string**: vue-i18n keys from `assets/vue/i18n/<locale>/<namespace>.json` (same keys in every locale).
- Motion: one bold moment — the level-up reveal (`LevelUpReveal.vue`: level rolls over, the card flips and develops amid a spore burst). `prefers-reduced-motion` disables it.
- Assets: hand-built SVG for drawings, CC0/CC BY iNaturalist photos for the herbarium (`bin/console app:herbarium:import` after changing `SpeciesCatalog`, self-hosted in `public/herbarium/`), no AI-generated images; every third-party asset is listed with its licence in `docs/assets.md` and on `/credits`.

## Android and iPad apps — `android/`, `ios/`

- WebView shells of the production site plus a home-screen **Today** widget that calls `/widget/*` with a per-device bearer token (rules: `docs/business/apps.md`, build and install: `docs/apps.md`). A change to `GET /widget/today` updates both clients.
- Built on the Mac, not in Docker. Android: Kotlin + Jetpack Glance; `make android-sdk` once, then `make apk`, `make apk-install`, `make android-test`; strings in `android/app/src/main/res/values{,-fr}/strings.xml`; `android/keystore.*` is never committed (updates need the same key).
- iOS: XcodeGen, `ios/project.yml` is the source (generated project, plists and entitlements are git-ignored), Swift 6, strings in `ios/Shared/Localizable.xcstrings` (en + fr); `make ios` generates and opens the project (needs Xcode), `make ios-typecheck` checks both targets with the Command Line Tools only.

## Error reporting

`sentry/sentry-symfony` (bundle in `prod` and `test` only, `config/packages/sentry.yaml`) sends unhandled exceptions, console failures and, in `prod`, Monolog `error`+ records to the error tracker of `SENTRY_DSN` (empty = off, so not a required variable), with `SENTRY_RELEASE` (the image `TAG`) and the environment `prod`. `Infrastructure\Monitoring\ErrorEventFilter` (`before_send`) drops what the app answers itself (`DomainException`, sign-in and access refusals, unique violations, HTTP under 500) and keeps of an event no user, breadcrumb, transaction name (it is the path, which can hold an invite token), request part but the method, or extra but the log channel, level and message; `ExceptionMessageScrubber` replaces the messages of database and HTTP client chains. Frame variables and tracing (which adds headers to outgoing calls) are off. A new `kernel.exception` listener must be listed in `ErrorEventFilterGuardTest`. Tests use `Tests\Support\FakeErrorTransport`.

## Testing expectations

- Every `src` method keeps a CRAP score ≤ 10, checked by `make crap` (paratest in `PHPUNIT_PROCESSES` processes, default 4, each on its own `app_testN` database, with pcov coverage, then `bin/crap` on the Crap4J report; part of `make qa` and the CI checks job): a method above complexity 10 is split, a lower one gets tests. Wall-clock budgets carry `#[Group('timing')]` and run outside coverage (`make test-timing`), like the statistics and large boards of `CaseGeneratorTest` and the exhaustive check in `DeductionTest`, too slow to run with coverage. The CRAP scores of a class's methods add up to 40 at most (`classCrap` in `rules.json`).
- **Mutants on changed lines**, once the `Makefile` sets `MUTATION = mutation-changed` (with `MUTATION_BEFORE = db-test-lanes`; until then there is no such target and no gate step): Infection changes the lines of `src` the branch adds or changes (`Exception` folders excluded) and runs the unit and functional tests of each line, `timing` excepted (`infection.changed.json5`); PHPStan then reads the mutants the tests let through, and catches those that break a type. It refuses a changed line no test runs, a mutant that escapes and a mutant that times out twice. `make mutation-changed` runs it (PHPUnit with coverage first), against `BASE=<commit>` (default `origin/main`), on `FILES="src/Domain/Planning"` only when given; a new file must be known to git (`git add`); CI runs it on every pull request that changes `src`. A red run names each mutant (`file:line: mutator`) with its diff, then the rule broken: add the assertion that would fail on that diff, or write the line more simply. An exception is only for a mutant whose difference no test could see (`mutationEscapes` in `rules.json`) or one that cannot but hang, such as an infinite loop (`mutationTimeouts`): file, then the key (or mutator) the log prints, with its reason; an empty reason is refused.
- **Size limits**, checked by `make rules`: 300 lines for PHP in `src` and `tests` and Python in `tests`, 250 for `.vue`, 150 for `.js` and `.ts` in `assets`, 120 for a `*Handler.php` in `src/Application`; 7 parameters per function and 7 injected services per constructor in `src`; 5 public methods per class of `src/Application` other than a handler. What is above is listed in `rules.json` (`fileLimits`, `paramLimits`, `publicMethodLimits`, and `classCrap.ratchet` for the class scores) at its exact number, rounded up for CRAP: an entry is lowered or removed when the number falls, never raised.
- PHPStan level 10 on `src`, `tests`, `fixtures`, with the dead methods of `src` (a call from a test does not count); ignores only in `phpstan.dist.neon`.
- Unit test every business rule; functional test every handler (KernelTestCase, real DB) and endpoint (WebTestCase); Playwright for user journeys.
- Every domain refusal is named by a test of `tests/Unit`, or listed in `unprovenRefusals` of `rules.json` with its reason and the functional test that names it (a refusal thrown by a handler or a controller); a test never expects an abstract exception (`make rules`).
- **Vitest fails a test on `console.warn` or `console.error`** (`vitest.setup.js`), in both projects. A test that expects one spies on it (`const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})`), asserts the call, then restores it (`warn.mockRestore()`).
- **Component or browser test**: the behaviour of one component (props, states, events, its own keyboard handling) is tested once, in a `*.dom.test.js` or `*.dom.test.ts` next to it, mounted with `components/ui/mountComponent.js`. Playwright is for a journey through pages and the server, or for what only a browser shows (layout, sizes, scrolling, touch, real focus order). The same behaviour is not tested in both.
- In test, a migration that runs no SQL going up fails `migrate` (`tests/Support/RefuseEmptyMigrations.php`): give it a statement that also holds on an empty database.
- A browser test creates the data it needs: it finds only what the fixtures loaded, never what another test left, and tests of one file run on several lanes (`fullyParallel`), so nothing is shared in a module variable.
- Every Playwright spec imports `test` and `expect` from `e2e/tests/support/test.js`, whose `context` fails the test when the keyboard focus is lost to the page. A new page or dialog joins `layout.spec.js` with its long names.
- **Profile a request**: the dev image holds the [Turbofire](https://github.com/InjustFr/turbofire) extension, off without a token. `TURBOFIRE_TOKEN=scan make up`, then send the header `X-Turbofire: scan` with a request: its profile (exact calls, time and memory per function) lands in `var/turbofire/`. A command or a test run is traced with `TURBOFIRE_TRACE=1` instead. To judge the app's own code rather than Symfony's dev checks, serve it with `APP_ENV=prod` and `APP_DEBUG=0`. A new version of the extension is a new commit hash in the `turbofire-source` stage of the `Dockerfile`.
- **`make gate`** (`bin/gate.py`, shared by the toolchain and tested there; this app's settings are the `gate` key of `rules.json`, checked by `tests/test_gate.py`) picks its steps with the map of CI (`READS` in `bin/ci_plan.py`, plus `ci` in `rules.json`); a `journeys` step replays the `verify-mossydew` steps files the branch added or changed (skipped from the next one on once another step failed); once `MUTATION` is set it adds a `mutants` step when a PHP file of `src` changed (`make mutation-changed COVERED=1` since the gate's base, after `crap`, whose coverage it reads and which therefore runs again with it, and after `phpstan`); a file no tool is known to read runs them all, except that the tools themselves (`bin/*.py`, `rules.json`, `.toolchain-own`, `Makefile`, `*.mk`, `.github/`) leave `e2e` and the invariants to CI. `e2e` is narrower than in CI: it runs the specs the branch added or changed, `layout.spec.js` when `assets/` or `templates/` changed (a front unit test alone does not count), and the specs that use a changed `e2e/tests/support/` file, directly or not. It runs all of them when `fixtures/`, `.env.test`, the test-only PHP they load (`tests/Support/EndToEnd*.php`, `FakeAccounts.php`), any other file of `e2e/` no spec uses, or a file no tool is known to read changed, or nothing at all. Other files (`src/`, `config/`, `translations/`…) start no browser, and CI runs every spec before the merge. The gate prints which specs it runs. `var/check/passed.json` keeps, for each step that passed, a hash of the files it reads, the Docker image and the day: the next gate runs only the steps whose hash changed, and starts no container when none did. Nothing is kept from a failed step or from a gate during which a file changed. Delete that file to run everything. When `e2e` ends with 1 to 5 failed tests, the gate runs those again alone, one at a time, right away (`make e2e-run E2E_LANES=1 PLAYWRIGHT_ARGS=--last-failed`): if all pass, the step is green and the gate prints `needed a second run: <test>` for each; a test that fails twice fails the gate. There is no second run for 6 failures or more, for a run that was interrupted or left tests unrun, or for an error outside the tests; CI and `make e2e` never run a test twice. Each step has its whole output in `var/check/<step>.log`. Playwright records traces in CI only: replay a failure with `make e2e PLAYWRIGHT_ARGS="tests/<spec>.spec.js:<line> --trace on"`.

## Differences from MossyTrunk

- Vite + vue-router SPA instead of Encore + UX Vue + Turbo (the rail progress stays mounted between pages).
- Owner scoping instead of workspaces; every user has their own data.

## Git

One commit per feature, conventional messages. No co-author lines.

## Verification

The `verify-mossydew` skill ([SKILL.md](.claude/skills/verify-mossydew/SKILL.md)) drives the app the way a user does and captures proof.

- **Use**: before saying a change works, replay the journeys (`.claude/skills/verify-mossydew/steps/<feature>.mjs`) of the features it touches, each after a `verify reset`; `features/` says what each one drives.
- **Update**: `features/` lists every feature and every way to reach it. A change that adds, removes, renames or moves anything the user sees or clicks updates it in the same commit.
