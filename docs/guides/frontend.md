# Frontend

Read this before changing a page, component, form, style, icon, asset or composable (`assets/`, `templates/`).

## Layers

`assets/vue/` has four layers and `i18n/`; ESLint (`eslint.config.js`, tested by `eslint.rules.test`) refuses an import in the wrong direction, `import type` and `export … from` included:

| Folder | Holds | May import |
|---|---|---|
| `presentation/` | pages, components, layouts, icons, interface composables (`presentation/composables/`) | `presentation/`, `application/`, `domain/`, `i18n/`, never infrastructure |
| `application/` | state and use cases, Vue reactivity | `application/`, `infrastructure/`, `domain/`, `i18n/`, never presentation |
| `infrastructure/` | requests (`useApi.ts`, endpoint functions in `api/`), session, browser storage (`device/`), pending deletes | `domain/`, its own folder, packages |
| `domain/` | types and rules, one folder per subject | `domain/` only, no package (its tests also `vitest`, `vue-i18n`, the JSON files of `i18n/` and `tests/Support/`) |
| `i18n/` | translations and the formatters that follow the language | `domain/`, its own folder, packages |

A new composable goes to `presentation/composables/` when it only serves the interface (DOM, focus, pointer, what a label says), to `application/` when it holds state or a use case. No interface between layers and no wrapper that only forwards a call. A `use*` composable returns at most 10 members.

The import directions have no exception. `wideComposables` of `eslint.config.js` lists the composables that return more than 10 members, each with its reason: a line no longer needed fails the rule tests.

## The app

- `app.ts` mounts the SPA in `templates/app.html.twig` (`#app-session`, `#app-preload` filled by `AppShellController` through `ApiPreload`). A new page that loads data on mount adds its URL to `AppShellController::pageUrls()`, except What's new: the preload runs inside the page request, which would then wait on GitHub.
- **Page header actions** (`PageHeader`): visible text, at most one primary button and it is the rightmost, delete first among the edit actions and set apart (`danger-text`); the Upcoming arrows are the exception.
- `vue/presentation/layouts/AppShell.vue` keeps the rail (with **PlayerProgress**: level, XP bar, herbarium link, streak) or the phone strip and tab bar mounted across routes. Pages are thin orchestrators.
- **Every file of `assets/` is TypeScript** (a component: `<script setup lang="ts">`; a test: `.test.ts`, `.dom.test.ts`): `make rules` refuses an untyped one, and they are all type-checked (`tsconfig.json`). Outside tests ESLint refuses `value!`: check for null, keep the value in a variable or give it a better type. A task from the API is `Task` (`vue/domain/tasks/task.ts`), changed by hand with `TaskView.php`.
- Data goes through `infrastructure/useApi.ts` (`load` = stale-while-revalidate, writes send `X-Refresh`, see MossyTrunk). Task ordering on the client uses `vue/domain/tasks/compareTasks.ts`, which must match `DoctrineTaskQueries::ordered()` (Vitest covers it).
- A page loads through `useLoad(loadThings, target)` (`application/useLoad.ts`, `useRequest` for another call): a failure with nothing to show is said under the `PageHeader` with a retry; a part of a page passes `sectionLoads` and renders `SectionFailure`. `useLoad` and `sharedLoad` take an endpoint function of `infrastructure/api/` only, never a URL, or an arrow that fixes its parameters. A direct `api.load`, and a use of an endpoint function that loads outside `useLoad` and `sharedLoad` (rule `api-load`), are counted with their reason in `rules.json` (`apiLoads`).
- An `ApiError` carries the server's text (`detail`, else `title`) or, when the front has to write it, a `code` (`common.unreachable`, `common.error`) and an empty message. Show a caught error with `describeError(error)` and read refused fields with `fieldErrors(error)` (`application/describeError.ts`), never `error.message`.
- **Keyboard focus is never lost**: `presentation/composables/useKeptFocus.ts` (called once in `AppShell`) gives it to the control that replaces a removed one, to the opener of a closed dialog, or to `main` on a new page. A button that saves stays focusable: `aria-disabled` and `ignoreWhenUnavailable`, as in `BaseButton` and `IconButton`, never `disabled`; a composer whose button hides when empty puts the focus back in its field.
- **Pages loaded on opening**: Mysteries, Greenhouse, Herbarium, Achievements, Statistics, Settings, Friends, Credits, What's new and Focus, plus the Phosphor icons (`assets/vue/presentation/phosphor.ts`); every other page is in the main file. A page of the first kind is added with `onOpening(() => import(…))` in `assets/router.ts`, which also fetches it in advance once the app is idle, and listed in `assets/main-file.test.ts`; never import it statically. A page that cannot be had shows `LoadFailedPage.vue`.
- Interactive widgets on **Reka UI**; icons imported from `assets/vue/presentation/icons.ts`, never from `@lucide/vue` directly: each name renders Lucide or Phosphor (duotone for navigation/decoration, bold for actions) depending on the user's icon set (`size` in rem); a new icon is added there with both (and its Phosphor component to `presentation/phosphor.ts`, which nothing else imports). No native select/checkbox/date inputs.
- CSS: BEM, `<style scoped>`, tokens in `assets/styles/tokens.css`, **rem only** (except inside SVG drawings, whose transforms and font sizes are in viewBox user units). Same look as MossyTrunk: tokens derived from the user's theme (`--theme-background`, `--theme-accent` on `<html>`, chosen in Settings › Appearance, same five presets as MossyTrunk, default mossy green on light grey): never hardcode a colour outside SVG drawings. White surfaces, thin borders, `--radius` 0.5rem. Fonts: Patua One (display, lowercase `mossydew` wordmark), Inter (text), self-hosted via `@fontsource`. The optional **cozy design** (`data-design="cozy"` on `<html>`, muhmeal's look with the user's colours) only overrides tokens at the end of `tokens.css` (Fredoka/Nunito, `--radius`, `--border-width`, `--lip`, `--font-display-weight`): use those tokens instead of hardcoding border widths or display weights.
- **ESLint rules** (`eslint.config.js`, on top of the synced `eslint.base.js`, its rules tested at the root by `eslint.rules.test`): requests only through `useApi`; storage only through `withStorage` (`infrastructure/device/storage.ts`); the current day or time only from `useDates` (`today`, `now`); an awaited read goes through `api.load` (the awaited answer of a write, `api.post` or an endpoint function that writes, may be assigned); a `v-for` row holding inputs has a stable `:key`; no `v-html`. Exemptions are listed there with their reason.
- **Never hardcode a user-visible string**: vue-i18n keys from `assets/vue/i18n/<locale>/<namespace>.json` (same keys in every locale).
- Motion: one bold moment — the level-up reveal (`LevelUpReveal.vue`: level rolls over, the card flips and develops amid a spore burst). `prefers-reduced-motion` disables it.
- Assets: hand-built SVG for drawings, CC0/CC BY iNaturalist photos for the herbarium (`bin/console app:herbarium:import` after changing `SpeciesCatalog`, self-hosted in `public/herbarium/`), no AI-generated images; every third-party asset is listed with its licence in `docs/assets.md` and on `/credits`.
- Sync between devices = same account; the server is the source of truth, the SPA refetches on focus and every minute while visible.
