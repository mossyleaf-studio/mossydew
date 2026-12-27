---
name: verify-mossydew
description: Drive the MossyDew task manager (Symfony + Vue SPA) in a real headless browser on an isolated local Docker stack, to prove a UI change works. Use when a task touches MossyDew screens (Today, matrix, projects, greenhouse, settings) and you must show it working, not only that tests pass.
---

# Verify MossyDew

Surface: the Vue SPA in a browser. One helper, `.claude/skills/verify-mossydew/scripts/verify` (Node, no new dependency), runs an isolated stack and drives it with the project's Playwright from `e2e/node_modules`. Run it from anywhere in the worktree. Never use `make up` or `make e2e` for verification: they use Louis's compose project, ports and database.

## Isolation

On a ticket, give its number to every command: `VERIFY_TICKET=<N> .claude/skills/verify-mossydew/scripts/verify up`. The ticket's worktree then verifies its own code on a stack of its own, at the same time as other tickets and as its `make gate`.

| | Without a number | `VERIFY_TICKET=<N>` (1 to 1099) |
|---|---|---|
| Compose project | `verify-mossydew` | `verify-mossydew-ticket-<N>` |
| App | 21000 | `10000 + 10 × N + 4` |
| Vite dev server (container side stays 5174) | 21001 | `+ 5` |
| OIDC mock | 21002 | `+ 6` |
| PostgreSQL | 21003 | `+ 7` |

- Each project has its own database volume; all share the image `verify-mossydew-dev`.
- `compose.verify.yaml` points `ACCOUNTS_URL` and `DEFAULT_URI` at those ports, so the sign-in redirect and `redirect_uri` follow them. `doctor` checks both. It also sets `ASSETS_DIR=build-verify`, so `make assets` does not replace the dev server's assets.
- Refused, with nothing changed: `up`, `run`, `reset` or `down` while one of these four is going on the same stack; any command on a ticket stack that runs from another folder; without a number, `run`, `reset`, `sql`, `doctor` and `down` when the stack serves another folder (`up` takes it over). `sql` and `doctor` work during a run.
- A stack whose folder is gone: `docker compose -p verify-mossydew-ticket-<N> down -v`.
- Several agents on one ticket share its stack and database: they go one after the other.

## Launch

```
.claude/skills/verify-mossydew/scripts/verify up
```

A second `up` in the same worktree reuses the stack and reloads the fixtures. First run builds the image if missing, runs `composer install` in a container, `npm ci` in `e2e/`, then starts php, database, node (Vite) and oidc, runs migrations and loads the demo fixtures. A first run takes several minutes, later runs under one. Ready means the last line reads `ready: <app address> ...` (`http://localhost:21000` without a number). `verify reset` reloads the fixtures (do it before a feature that expects the demo state).

## Doctor

```
.claude/skills/verify-mossydew/scripts/verify doctor
```

Read-only. Names the stack and its address, and exits 1 if a service is down or not published on the stack's port, `/login` does not redirect to its OIDC mock with `redirect_uri=<app address>/login/check`, the dev assets do not point at its Vite port, or the `demo` user is missing. Run it before driving and whenever something looks off.

## Drive

```
.claude/skills/verify-mossydew/scripts/verify run <steps.mjs> [account]
```

The helper starts headless Chromium (1440x900, en-GB, Europe/Paris), signs in through the real OIDC mock (user `demo`, button `Sign-in`) and calls the default export of your file:

```js
export default async ({ page, expect, shot, sql, base, session, rail, main, go, row, heading, nav, setSwitch, step }) => {
    await page.getByLabel('New task').fill('Take out the bins');
    await page.getByLabel('New task').press('Enter');
    await shot('my-proof');
    console.log(sql(`select title from task order by created_at desc limit 1`));
};
```

- `base` is the app's address (`http://localhost:21000` without a number), for URL assertions.
- `page` and `expect` are Playwright's. `getByTestId` uses `data-test`. Prefer roles and accessible names: a task checkbox is `Complete “<title>”` then `Reopen “<title>”`, a row menu is `More actions for “<title>”`, the composer is labelled `New task`, the rail is `.shell__rail`, the page is `.shell__main`.
- `session(name, claims)` opens a second signed-in browser, for another account: `claims` is the JSON for the mock sign-in, e.g. `{ email, name }`.
- `shot(name, tab = page)` writes `.verify/<name>.png`.
- `rail` and `main` are `.shell__rail` and `.shell__main`; `row(title)` is a task row of the page; `nav(name)` is a rail link; `heading(name)` asserts the page title; `go(path)` presses Escape, opens the path and waits for the network; `setSwitch(name, on)` sets a switch of Settings and waits for the save (it closes no dialog).
- `step(id, fn)` runs `fn`, writes `.verify/<file>-<id>.png` and prints `ok <file> / <id>`; a failure is raised as `FAIL <file> / <id>: <expectation>`.
- A failed run exits 1 and writes `.verify/<file>-failure.png`, plus `<file>-failure-<account>.png` for each browser opened with `session`.
- `sql(query)` runs psql in the database container and returns the result row (`a|b` columns). Also `verify sql "<query>"`. Tables: `app_user`, `task`, `project`, `player`, `greenhouse`, `greenhouse_pot`.
- Page errors and console errors are printed. Do not use `POST /login/e2e`: it exists only in APP_ENV=test.
- The Playwright specs in `e2e/tests` target the test stack and cannot run here, but they are good sources for selectors.

To replay steps files, each on fresh fixtures: `.claude/skills/verify-mossydew/scripts/verify journeys <steps.mjs>...`. It starts the stack (in a `ticket-<N>` worktree, that ticket's), waits up to 30 minutes while it is busy, replays every file even after a failure, and **takes down the stack it used, with its data**. `make gate` runs it for the steps files a branch changes.

## Evidence

Everything goes to `.verify/` at the worktree root (gitignored, never deleted by `down`). A proof has: a screenshot before and after the action, the visible result (rail XP, row state, heading), and the stored value read with `sql`. Exercise the path through the UI, not `/api` calls, and look at the screenshots. The helper hides the Symfony debug toolbar so it neither covers the phone tab bar nor shows in screenshots. Nothing here reaches a real service: sign-in, accounts and email are local mocks.

## Cleanup

```
.claude/skills/verify-mossydew/scripts/verify down
```

Runs `down -v` on the stack of this command (with `VERIFY_TICKET=<N>`, that ticket's): removes its containers, network and database volume only, and exits 0 when there is none. `vendor/`, `node_modules/`, `e2e/node_modules/` and `.verify/` stay. Run it after a failed attempt too.

## Features

Map of every feature and how to reach it: [features/README.md](features/README.md). One file per feature area, and one journey per feature in `steps/<feature>.mjs` (none for `outside-the-window`). Replay the journeys of the features a change touches, each after a `verify reset`.
