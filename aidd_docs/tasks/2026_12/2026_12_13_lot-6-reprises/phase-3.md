---
status: pending
---

# Instruction: Migration toolkit

## Architecture projection

> Tree of the final files from the project root, each folder ending in `/`. ✅ create · ✏️ modify · ❌ delete

```txt
.
├── .claude/settings.json ✅
├── .github/
│   ├── dependabot.yml ✏️
│   └── workflows/ci.yml ✏️
├── .gitignore ✏️
├── aidd_docs/memory/
│   ├── codebase-map.md ✏️
│   ├── coding-assertions.md ✏️
│   └── testing.md ✏️
├── package.json ✏️
└── reprises/ ✅
    ├── .env.example ✅
    ├── rehearsal.ts ✅
    ├── package.json ✅
    ├── pnpm-lock.yaml ✅
    ├── tsconfig.json ✅
    └── src/
        ├── config.ts ✅
        ├── config.test.ts ✅
        ├── journal.ts ✅
        ├── journal.test.ts ✅
        ├── report.ts ✅
        ├── report.test.ts ✅
        ├── site.ts ✅
        └── site.test.ts ✅
```

## Test Scope

| Scenario | Action | Observable outcome | Actor |
| -------- | ------ | ------------------ | ----- |
| Setup | A fake site API on a local port, and a `reprises/.env` with invented values | Ready | cli |
| Happy path | Write 300 rows through the client while the fake API answers 429 now and then | Every row written once, in order, after waiting what `Retry-After` says | cli |
| Happy path | Stop a run halfway, start it again | The journal skips what is written; the second run writes nothing new | cli |
| Happy path | A run ends | The report gives counts per kind (read, created, updated, skipped, refused with their codes) and source ids, never a value | cli |
| Edge case | An agent asks its Read tool for `reprises/.env` | Refused by Claude Code's settings |
| Edge case | A missing or malformed variable | The run stops before any call, naming the variable, never its value | cli |
| Edge case | A target that is not the expected site (health version or address differs from the one asked) | The run stops before writing | cli |
| Edge case | The API refuses a row (400, 409) | The row is reported with its source id and the error code; the run goes on | cli |
| Teardown | Remove the journal and the fake API | Nothing left | cli |

## Tasks to do

### `1)` A package beside the two apps

> Scripts that are reviewed, tested, and never deployed.

1. `reprises/` with its own `package.json`, lockfile and `tsconfig.json`, TypeScript run by Node 24 directly, tested with `node:test`.
2. `reprises/.env.example` (site address, site token, WordPress user and application password, NocoDB address, token and base); `reprises/.env` and `reprises/state/` ignored by git.
3. `.claude/settings.json`, versioned: `permissions.deny` on `Read(reprises/.env)` and `Read(./reprises/.env)`, so that no agent's tool reads the secrets; the scripts still load them.
4. `pnpm check` runs its type check and tests; a « Migrations » job in `ci.yml`; Dependabot watches it.

### `2)` What every run shares

> One way to read the settings, write to the site and report.

1. `config.ts`: settings checked before any call; tokens never printed.
2. `site.ts`: calls with the token, waits on 429 and retries a network failure; checks `/api/health` against the site asked for before writing; upsert helpers by natural key.
3. `journal.ts`: source id → site id per kind, written after each row, so that a run resumes.
4. `report.ts`: counts and source ids only; a value that looks like an address or a phone is refused by the reporter itself.

### `3)` A rehearsal database

> Real data is rehearsed apart from the working database.

1. `rehearsal.ts`: creates `alpe_reprise` in the local PostgreSQL, migrates it without demonstration data, prints how to start the backend on it with `JOBS_ENABLED=false`, a raised `RATE_LIMIT_MAX` and the first administrator; `drop` removes that database only, and refuses any other name.

### `4)` Document it

> The next agent knows how to run it.

1. `codebase-map.md`, `testing.md` and `coding-assertions.md`: the package, its command and its tests.

## Test acceptance criteria

| Task | Acceptance criteria |
| ---- | ------------------- |
| 1 | `pnpm check` runs the toolkit's type check and tests; the CI job passes; nothing of `reprises/` enters an image; a Read of `reprises/.env` is refused |
| 2 | A run resumes after a stop without duplicates, survives 429 answers, refuses the wrong site, and its report holds no name, address or phone |
| 3 | `alpe_reprise` is created empty but for the first administrator, and dropped; `alpe` is never touched |
| 4 | The memory names the package, its command and its tests |
