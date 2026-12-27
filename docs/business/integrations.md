# Public API

Any other app (MossyTrunk, and Injust Release, Louis's local app for releases) can manage a user's tasks on their behalf: `/api/v1`, JSON in and out, versioned so the app's own `/api` can keep changing.

## Token

- **P1** Settings › API access › **Add a token** takes the app's name (1 to 60 characters, unique per user whatever their case, even for requests sent together; of the tokens that already differed only by case, the earliest kept its name and its external ids and the others became `name (2)`, `name (3)`…, with the same secret and ids of their own) and gives a personal token (`mdp_` + 48 hex), shown once; MossyDew keeps only its SHA-256. A user can have several; each is revoked on its own. Each token remembers when it was last used, written at most once every 5 minutes, and Settings shows it (“Never used” before the first call). — `ApiToken`, `CreateApiTokenHandler`, `RevokeApiTokenHandler`
- **P2** `/api/v1/*` is a stateless firewall that accepts only `Authorization: Bearer <token>`; a missing, unknown or revoked token answers 401, as does a device token. The token opens nothing else. The token's owner is the current user: another user's task or project answers 404 (A3). — `ApiTokenHandler`, `security.yaml`
- **P3** Errors are `application/problem+json`: 404, or 422 with a `detail` or `violations` in the user's language. 409 with a `detail` when another request saved the same thing at the same moment (two creations of one project name, token name, external id or open case): nothing of the refused request is saved, and the app's own `/api` answers the same way. After a 409 on an external id, sending the request again answers with the existing task (P5). — `UniqueViolationListener`, `UniqueConstraints`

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
- **P5** `externalId` is the caller's own id (up to 99 characters), unique per user and app. Creating it again answers with the existing task, unchanged. The app is known by its token's **name**, so a new token with the same name finds the same tasks. Another app's ids read as `null`. `externalRevision` is the caller's own opaque string (1 to 16 characters), accepted on create (only with `externalId`) and on `PATCH`; on a task without the caller's own external id it reads `null` and setting it answers 422. Creating an existing id again answers its stored revision. An `externalId` or `externalRevision` holding a control character (T1) is refused with 422, not cleaned, so that one id never turns into another; this includes `GET /api/v1/tasks?externalId=`. — `ApiToken::externalIdPrefix`, `CreateTaskHandler`, `PatchTaskHandler`
- **P6** Changes are asked for by the caller (no webhook). Without `since`, `changed` holds every task and `deleted` is empty. Then pass the last answer's `cursor` as `since` (URL-encoded: it contains `+`). `changed` holds the tasks created, edited, completed or reopened since, whoever did it (app, widget, API, import, a project deletion); `deleted` holds `{id, externalId, deletedAt, completedAt}` (`completedAt` is `null` when the task was open when deleted, and for deletions recorded before it was kept). The bound is inclusive and the cursor overlaps by 10 seconds, so the same change can come back: apply them idempotently. — `TaskChangeTracker`, `TaskTombstone`, `ListTaskChangesHandler`
- **P7** A batch is `{"operations": [...]}` with 1 to 200 operations, run in the order sent. Each has an `op`: `create` (the fields of create), `edit` (`id` and only the fields to change, as `PATCH`), `complete`, `reopen` or `delete` (`id`), with the rules of the single endpoint. The answer is 200 `{results}`, one per operation in the same order: `{status, task}` when it worked (200, 201 or 204; `task` is `null` for a delete), else `{status, problem}` (404, also for a missing or malformed `id`, 409 as in P3, or 422, also for an unknown `op`, with the problem body of the single endpoint). Each operation is saved on its own: a refused one saves nothing and does not stop the others. An unexpected error answers 500 for that operation, without details, and it is not saved. A missing, empty or non-list `operations`, or more than 200, refuses the whole batch (422, nothing applied). A batch body over 16 MiB, or any other request body over 1 MiB, is refused with 413 and nothing runs. — `BatchTasksController`, `RunBatchOperation`
