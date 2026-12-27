# Statistics and Achievements

The rail entry Progress shows how the user is doing: statistics of the last 30 days, and the achievements unlocked.

## Sub-features

- `stats-tiles` `Completed` (all time), `Last 30 days`, `This month`, `This week`, `Open`, `Overdue`, `Streak`, `Best streak`.
- `stats-daily` chart `Completed per day` with a hidden table for screen readers.
- `stats-quadrant` `By quadrant`: a bar and a list with counts and percentages.
- `stats-ontime` `Deadlines met`: `N% on time`, `N on time · N late`, or `No task with a deadline was completed...`.
- `stats-project` `By project`: bars, each a link to the project.
- `achievements` title `Achievements`: `N of M unlocked`, `Best streak: N days`, a line per achievement (trophy or lock, title, description, `Unlocked <date>`).
- `new-achievement` dialog `New achievement(s)` after the task that unlocks one, with `Continue`.
- `calm-stats` with ADHD mode `Overdue` reads `Past their deadline`, a zero streak `Fresh start`, late reads `after the deadline`.

## How to get to it (user POV)

- Rail or tab: Progress (`/stats`), section tab `Achievements` (`/achievements`).
- The achievement dialog opens over any list after completing a task.

## Driving it with verify

Preconditions: `verify reset`.

```
.claude/skills/verify-mossydew/scripts/verify run .claude/skills/verify-mossydew/steps/progress.mjs
```

- **Journey drives.** Every tile label, the chart title, the quadrant, deadline and project blocks, then `N of M unlocked`, `Best streak` and an `Unlocked` line.
- **Not driven.** the figures themselves; the chart's hidden table; the project bar links; the empty deadline text; `new-achievement` (`garden` photographs it when it shows); `calm-stats`.

## Gotchas

- Figures depend on the fixtures and on what earlier steps completed today.
- Tile labels also exist as hidden text in the phone strip; filter on visible elements.
- The achievement dialog is not guaranteed in every run, so `garden` records it only if it shows.
