# Injust Release link

Injust Release (Louis's local app for releases, `~/Sites/injust-releases`) can share its tasks with MossyDew instead of Super Productivity. MossyDew speaks the exact contract Injust Release already writes for its Super Productivity plugin (its `docs/business/tasks.md`, T2–T8): the **task feed** comes in, a **journal** of what was ticked here goes back. Injust Release only swaps its file transport for HTTP.

```
Injust Release ─ PUT /integrations/injust/feed (TaskFeed v1) ─► MossyDew
Injust Release ◄ GET /integrations/injust/journal (TaskJournal v1) ─ MossyDew
```

- **I1** Settings › Injust Release › **Create a token** gives one personal token (`mdw_` + 48 hex), shown once; MossyDew keeps only its SHA-256. One token per user: creating another replaces it, **Disconnect** deletes it. — `AccessToken`, `CreateAccessTokenHandler`, `RevokeAccessTokenHandler`
- **I2** `/integrations/*` is a stateless firewall that accepts only `Authorization: Bearer <token>` (401 otherwise); the token opens nothing else (A3). The token's owner is the current user, so every rule below is owner-scoped like the rest of the app. — `IntegrationTokenHandler`, `security.yaml`
- **I3** A feed is refused (`task.unreadable_feed`, 422) unless it is a `injust-releases/task-feed` version 1 with valid items. Receiving it stores the instance, seq and time (shown in Settings) and drops the journal events Injust Release acknowledged (`journal.appliedThrough`, counted only when `journal.epoch` is this user's epoch). A paused feed changes no task. — `InjustFeed`, `ReceiveInjustFeedHandler`, `InjustLink`
- **I4** Only the **open** items that are **late, due within 14 days** (counted from the user's today, A4) **or undated** become tasks: Injust Release sends its whole plan (eight weeks of videos, every release step), and the rest waits there until its day nears. Each of them is a **plain task** of the project **Injust** (created when missing, berry), linked by `Task.externalId = injust:<item id>`: notes = the item's text, deadline = `due`, title = the item's title, followed by its release for a step or a needed-by stage (`kind` `step`, or `stage` with a `due`; the release is the item's first tag): “Tracklist revealed · We are fucked”. Posts, cuts, shoots and studio stages keep their bare title. The project lists them by deadline like every list (M3), and the subtask level stays free for my own splitting (S1). **There is no parent task per release, Studio or Posts any more**: a linked task still under one of those parents (`externalId = injust-group:…`) leaves it at the next feed and is rewritten once, whatever its `rev`; the open parents left without a subtask are deleted, the done ones stay in Done, and one that holds a subtask of mine stays. **The planned day is never set**: Injust Release dates are deadlines (its T10), so a task shows in Today once it is due (T3) and in Upcoming on its deadline until I plan it (T5). An item is rewritten only when its `rev` changed, so edits made here survive until Injust Release changes the item. A linked task done here whose done event was acknowledged but that Injust Release still lists open (it refused or reopened it) is reopened.
- **I5** An open linked task whose item is **closed done** is completed through the normal completion (`CompleteTaskHandler`), so it earns XP, dew and streak like any task (G1); **closed skipped**, **due later than the 14 days** (I4) or **missing from both lists**: the open task is deleted, and one that is only due later comes back when its day nears. Done tasks are never deleted.
- **I6** Ticking (`done`), reopening (`reopened`) or deleting an open linked task (`skipped`) here appends an event to the journal (seq per user, never reused). While an item has an event not yet acknowledged, feeds leave its task alone: the change made here wins until Injust Release has applied it. A completion caused by a feed also writes its `done` event; Injust Release ignores it (already in that state, its T7). — `InjustJournal`, `InjustEvent`
- **I7** `GET /integrations/injust/journal` answers `format: injust-releases/sp-journal`, version 1, `plugin: mossydew`, the user's fixed **epoch** (first 8 hex of a SHA-256 of their id), `feedSeen` (instance, seq, time of the last feed) and the unacknowledged events, all tagged with the last feed's instance. — `ShowInjustJournalHandler`
- **I8** Settings shows whether a token exists, when Injust Release last sent its tasks and how many changes wait for it. — `ShowInjustLinkHandler`, `InjustSettings.vue`

# Public API

Any other app (MossyTrunk first) can manage a user's tasks on their behalf: `/api/v1`, JSON in and out, versioned so the app's own `/api` can keep changing.

## Token

- **P1** Settings › API access › **Add a token** takes the app's name (1 to 60 characters, unique per user, case ignored) and gives a personal token (`mdp_` + 48 hex), shown once; MossyDew keeps only its SHA-256. A user can have several; each is revoked on its own. Each token remembers when it was last used, written at most once every 5 minutes, and Settings shows it (“Never used” before the first call). — `ApiToken`, `CreateApiTokenHandler`, `RevokeApiTokenHandler`
- **P2** `/api/v1/*` is a stateless firewall that accepts only `Authorization: Bearer <token>`; a missing, unknown or revoked token answers 401, as do the Injust and device tokens. The token opens nothing else, and the Injust `mdw_` tokens still open only `/integrations/*`. The token's owner is the current user: another user's task or project answers 404 (A3). — `ApiTokenHandler`, `security.yaml`
- **P3** Errors are `application/problem+json`: 404, or 422 with a `detail` or `violations` in the user's language.

## Endpoints

| Method and path | Does | Answers |
|---|---|---|
| `GET /api/v1/projects` | list projects | `[{id, name, color}]` |
| `POST /api/v1/projects` | create `{name, color?}` (`moss` when left out); a name the user already has (case ignored) answers that project, unchanged | 201 `{id, name, color}` |
| `GET /api/v1/tasks` | list tasks; optional `project=<id>`, `state=open\|done`, `externalId=<yours>` | `[Task]` |
| `POST /api/v1/tasks` | create | 201 `Task` |
| `GET /api/v1/tasks/{id}` | read | `Task` |
| `PUT /api/v1/tasks/{id}` | edit: **replaces** title, notes, project, planned day and deadline; what is left out is cleared | `Task` |
| `PATCH /api/v1/tasks/{id}` | change only the fields sent among title, notes, projectId, plannedOn, dueOn, externalRevision; `null` clears one; everything else stays, an empty body changes nothing | `Task` |
| `POST /api/v1/tasks/{id}/complete` | complete | `Task` |
| `POST /api/v1/tasks/{id}/reopen` | reopen | `Task` |
| `DELETE /api/v1/tasks/{id}` | delete, with its subtasks | 204 |
| `POST /api/v1/tasks/batch` | up to 200 of the operations above in one request (P7) | `{results}` |
| `GET /api/v1/tasks/changes` | what changed since `since` | `{changed, deleted, cursor}` |

**Task**: `{id, title, notes, projectId, parentId, plannedOn, dueOn, done, completedAt, createdAt, updatedAt, externalId, externalRevision}`. Days are `YYYY-MM-DD`, moments ISO 8601 with offset. **Create** takes `{title, notes?, projectId?, plannedOn?, dueOn?, externalId?, externalRevision?}`; **edit** (`PUT`) takes the same without `externalId` and `externalRevision`, which it leaves alone. Subtasks are listed like any task (`parentId`); they are not created here.

- **P4** These are the app's own use cases: completing and reopening give and take back XP, streak and dew (G1), a repeating task continues (R2) and keeps its recurrence on edit (the API does not set one), completing a done task answers 422.
- **P5** `externalId` is the caller's own id (up to 99 characters), unique per user and app. Creating it again answers with the existing task, unchanged. The app is known by its token's **name**, so a new token with the same name finds the same tasks. Another app's ids read as `null`. `externalRevision` is the caller's own opaque string (1 to 16 characters), accepted on create (only with `externalId`) and on `PATCH`; on a task without the caller's own external id it reads `null` and setting it answers 422. Creating an existing id again answers its stored revision. Temporary, until the old API is removed: a token named “Injust Release” (case ignored) uses the prefix `injust:`, so it finds the tasks the Injust feed made, with their revisions, and creates no duplicates. — `ApiToken::externalIdPrefix`, `CreateTaskHandler`, `PatchTaskHandler`
- **P6** Changes are asked for by the caller (no webhook). Without `since`, `changed` holds every task and `deleted` is empty. Then pass the last answer's `cursor` as `since` (URL-encoded: it contains `+`). `changed` holds the tasks created, edited, completed or reopened since, whoever did it (app, widget, Injust, import, a project deletion); `deleted` holds `{id, externalId, deletedAt, completedAt}` (`completedAt` is `null` when the task was open when deleted, and for deletions recorded before it was kept). The bound is inclusive and the cursor overlaps by 10 seconds, so the same change can come back: apply them idempotently. — `TaskChangeTracker`, `TaskTombstone`, `ListTaskChangesHandler`
- **P7** A batch is `{"operations": [...]}` with 1 to 200 operations, run in the order sent. Each has an `op`: `create` (the fields of create), `edit` (`id` and only the fields to change, as `PATCH`), `complete`, `reopen` or `delete` (`id`), with the rules of the single endpoint. The answer is 200 `{results}`, one per operation in the same order: `{status, task}` when it worked (200, 201 or 204; `task` is `null` for a delete), else `{status, problem}` (404, also for a missing or malformed `id`, or 422, also for an unknown `op`, with the problem body of the single endpoint). Each operation is saved on its own: a refused one saves nothing and does not stop the others. An unexpected error answers 500 for that operation, without details, and it is not saved. A missing, empty or non-list `operations`, or more than 200, refuses the whole batch (422, nothing applied). — `BatchTasksController`, `RunBatchOperation`
