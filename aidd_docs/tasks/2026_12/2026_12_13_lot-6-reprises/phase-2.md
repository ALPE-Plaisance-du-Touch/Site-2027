---
status: pending
---

# Instruction: API openings for the migration

## Architecture projection

> Tree of the final files from the project root, each folder ending in `/`. ✅ create · ✏️ modify · ❌ delete

```txt
.
├── docker-compose.dev.yml ✏️
├── docker-compose.prod.yml ✏️
├── docs/
│   ├── architecture.md ✏️
│   ├── deploiement.md ✏️
│   ├── modele-donnees.md ✏️
│   └── objectifs-techniques.md ✏️
└── src/
    ├── backend/
    │   ├── .env.example ✏️
    │   └── src/
    │       ├── auth/
    │       │   ├── access.test.ts ✏️
    │       │   └── scopes.ts ✏️
    │       ├── config.ts ✏️
    │       ├── index.ts ✏️
    │       ├── content/events.ts ✏️
    │       ├── management/
    │       │   ├── duplicates.ts ✏️
    │       │   └── memberships.ts ✏️
    │       └── routes/
    │           ├── duplicates.ts ✏️
    │           ├── duplicates.test.ts ✏️
    │           ├── events.ts ✏️
    │           ├── events.test.ts ✏️
    │           ├── guardians.ts ✏️
    │           ├── guardians.test.ts ✏️
    │           ├── mandates.ts ✏️
    │           ├── mandates.test.ts ✏️
    │           ├── media.ts ✏️
    │           ├── media.test.ts ✏️
    │           ├── memberships.ts ✏️
    │           └── memberships.test.ts ✏️
    └── frontend/
        └── src/lib/labels.ts ✏️
```

## Test Scope

| Scenario | Action | Observable outcome | Actor |
| -------- | ------ | ------------------ | ----- |
| Setup | Tokens of an editor and of an administrator, with and without `media:write`, `reference:write`, `import:write` | Created | api |
| Happy path | Send a JPEG then a PDF with `media:write`, then set the image's alternative text | 201, cleaned and described as from the back-office; the token as author in the log | api |
| Happy path | Create a guardian without a family with `reference:write`, then a mandate of 2019 with `import:write` | 201 | api |
| Edge case | A mandate from a token with `reference:write` only | 403: a token never hands out rights, unless it migrates | api |
| Happy path | With `import:write`, create a HelloAsso membership of 2021 with its reference, a cancelled one, and a cheque received on a given date | Stored with that origin, reference, status and date; no mail to the administrators; the reconciliation finds it by reference | api |
| Happy path | With `import:write`, create an internal meeting, then record its attendance | 201; the event never shows to a token without `import:write` | api |
| Happy path | With `import:write`, record two guardians as not to merge, then run the detection | The pair is never proposed again, never merged | api |
| Happy path | Start the backend with `JOBS_ENABLED=false` | No job runs; the health route says nothing else | system |
| Edge case | The same historical fields, an internal event or a dismissed pair without `import:write`, from a token or from the back-office | 403 `import_only` | api |
| Edge case | A second membership with an existing HelloAsso reference | 409 | api |
| Edge case | A token of an editor with `import:write` | Refused at creation: the scope needs an administrator | api |
| Edge case | An upload by a token without `media:write` | 403, as today | api |
| Teardown | Each test starts on an empty database | Nothing kept | system |

## Tasks to do

### `1)` Two new scopes

> A token can send files, and a migration can write history.

1. `media:write` and `import:write` in `scopes.ts` and their labels; `import:write` only for an administrator's token.
2. `media:write` on the upload and the description of a file; `reference:write` on guardians without a family; `import:write` on mandates, whose rights an administrator's migration token alone may write.

### `2)` Historical memberships

> A membership keeps what NocoDB knew of it.

1. With `import:write`: `origin`, `helloAssoRef` (unique, 409 when taken), `status` (cancelled and refunded included), `paymentReceivedAt`; no double-membership mail for it, the double still shown on the dashboard.
2. Years from 1987, as school years.

### `3)` Internal events and dismissed pairs

> Meetings with their attendance, and the « Ne pas fusionner » decisions, come through.

1. With `import:write`, a token creates and reads internal events; every other token keeps never seeing them.
2. `POST /api/duplicates/dismissed` with two or more guardian ids, `import:write` only: a `DuplicateGroup` in state `DISMISSED`, its strength, criteria and families computed from the guardians as the detection would, `NAME_ONLY` when they share nothing else.

### `4)` Pause the jobs

> Nothing merges or deletes while a migration writes.

1. `JOBS_ENABLED` (default true) in `config.ts`, `.env.example` and both Compose files; `index.ts` starts no job when false.
2. `RATE_LIMIT_MAX` passed by both Compose files, so that a migration raises it for its duration.

### `5)` Check and document

> Each opening is locked by a test.

1. Route tests for every scenario above; rows in `access.test.ts`.
2. `architecture.md` (scopes, mandates by migration only), `objectifs-techniques.md` (the internal events' exception), `modele-donnees.md` (historical fields, dismissed pair), `deploiement.md` (`JOBS_ENABLED`, `RATE_LIMIT_MAX`).

## Test acceptance criteria

| Task | Acceptance criteria |
| ---- | ------------------- |
| 1 | A token with `media:write` sends and describes a file; without it, 403; `import:write` is refused to an editor's token |
| 2 | A membership created with `import:write` keeps its origin, reference, status and payment date, and mails nobody; the same fields without it give 403 |
| 3 | An internal event created by migration takes its attendance and stays hidden from other tokens; a dismissed pair is never merged by the detection |
| 4 | With `JOBS_ENABLED=false`, no run is recorded in `job_run`; both Compose files pass `JOBS_ENABLED` and `RATE_LIMIT_MAX` |
| 5 | `pnpm check` passes; the documents name both scopes and the variable |
