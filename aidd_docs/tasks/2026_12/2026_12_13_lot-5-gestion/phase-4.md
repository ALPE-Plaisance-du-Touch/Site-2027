---
status: done
---

# Instruction: Scheduled jobs and HelloAsso reconciliation

## Architecture projection

> Tree of the final files from the project root, each folder ending in `/`. ✅ create · ✏️ modify · ❌ delete

```txt
.
├── docs/
│   ├── deploiement.md ✏️
│   └── modele-donnees.md ✏️
├── docker-compose.dev.yml ✏️
├── docker-compose.prod.yml ✏️
└── src/
    ├── backend/
    │   ├── .env.example ✏️
    │   ├── prisma/
    │   │   ├── schema.prisma ✏️
    │   │   └── migrations/<date>_jobs_reconciliation/ ✅
    │   └── src/
    │       ├── index.ts ✏️
    │       ├── config.ts ✏️
    │       ├── jobs/ ✅
    │       │   ├── jobs.ts ✅
    │       │   └── jobs.test.ts ✅
    │       ├── helloasso/
    │       │   ├── api-client.ts ✅
    │       │   ├── reconciliation.ts ✅
    │       │   └── reconciliation.test.ts ✅
    │       ├── retention/retention.ts ✏️
    │       └── routes/helloasso.ts ✏️
    └── frontend/
        └── src/app/admin/helloasso/page.tsx ✏️
```

## Test Scope

| Scenario   | Action | Observable outcome | Actor |
| ---------- | ------ | ------------------ | ----- |
| Setup      | A fake HelloAsso API answering a token and two pages of orders | Ready | api |
| Happy path | The weekly job runs | Missing orders recorded as memberships, different statuses corrected, the run and its differences stored | api |
| Happy path | The backend restarts twice within the week | The job ran once | api |
| Edge case  | No credentials set | The job is skipped and the screen says the reconciliation is not set | browser |
| Edge case  | The API answers 500 or refuses the token | The run is recorded as failed, without the credentials nor the answer body in the log | api |
| Happy path | The existing retention | Runs once a day through the job runner, as before | api |
| Teardown   | None: tests run on their own database | — | — |

## Tasks to do

### `1)` Job runner

> One run per period, whatever the restarts.

1. `jobs.ts`: each job has a period; a run takes a database lock and records its start, end and result; the retention moves onto it.

### `2)` Reconciliation

> Weekly, from the HelloAsso API.

1. An API client by OAuth2 client credentials (`HELLOASSO_CLIENT_ID`, `HELLOASSO_CLIENT_SECRET`, `HELLOASSO_API_URL` defaulting to the real API and pointed at the fake one in tests, the organisation from the settings), run weekly on Monday night in Paris, paged orders of the year's form, processed by the rules of phase 3; differences recorded and shown on « Notifications HelloAsso ».

## Test acceptance criteria

| Task | Acceptance criteria |
| ---- | ------------------- |
| 1 | A job never runs twice in its period, and a run that failed is retried at the next tick |
| 2 | Against the fake API, a missing order and a refunded one are fixed, and nothing changes on a second run |

- The runner ticks every ten minutes; a run is claimed under a database lock and recorded in `job_run`. A run left « running » for an hour is taken for dead and run again.
- A skipped run (no credentials, no organisation, no campaign) counts as done for its week: credentials set mid-week apply from the next Monday.
- Reconciliation reads the campaigns of the year in progress and of the year families join, and applies an order through the same code as its notification (`applyOrder`). Its differences hold the kind, the HelloAsso item and the membership: no name.
- The real API's address and shapes are those of the HelloAsso documentation; they were not tried against HelloAsso, whose credentials do not exist yet.
