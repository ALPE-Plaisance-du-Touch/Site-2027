---
status: in-progress
---

# Instruction: Handover

## Architecture projection

> Tree of the final files from the project root, each folder ending in `/`. ✅ create · ✏️ modify · ❌ delete

```txt
.
├── aidd_docs/memory/
│   ├── codebase-map.md ✏️
│   └── testing.md ✏️
├── docs/
│   ├── architecture.md ✏️
│   └── deploiement.md ✏️
├── reprises/
│   ├── package.json ✏️
│   └── RETRAIT.md ✅
└── src/
    ├── backend/package.json ✏️
    └── frontend/package.json ✏️
```

## Test Scope

| Scenario | Action | Observable outcome | Actor |
| -------- | ------ | ------------------ | ----- |
| Setup | Merge into `dev-j`, with Julien's agreement | `/api/health` gives version 0.6.0 and the merged commit | system |
| Happy path | Open sampled former addresses on dev-j | 301 to their page, which answers 200 | browser |
| Happy path | An administrator adds and deletes a redirect in « Redirections » | The address answers, then no longer | browser |
| Happy path | A token with `media:write` sends a file to dev-j | 201, then the file is deleted | api |
| Edge case | A token without `import:write` sends a historical field | 403 | api |
| Teardown | Revoke the tokens and delete what the checks made | dev-j as before the checks | api |

## Tasks to do

### `1)` Close the lot

> The documents describe what exists, and how the go-live replays it.

1. Every `package.json` at 0.6.0; « État actuel » in `architecture.md`.
2. A go-live runbook in `deploiement.md`: jobs paused and rate limit raised, tokens made for the run, WordPress then NocoDB, the checks of each, tokens revoked, jobs back on, settings typed by hand.
3. The memory brought up to date.
4. `reprises/RETRAIT.md`, in French: when the migration code may go (after the go-live, once NocoDB is switched off), then each step in order. First the folder `reprises/` and every file that names it (root `package.json`, `.github/workflows/ci.yml`, `.github/dependabot.yml`, `.claude/settings.json`, `.gitignore`, `aidd_docs/memory/`, `docs/`). Then the `import:write` scope: remove it from `src/backend/src/auth/scopes.ts` and follow what TypeScript reports, `isMigration` and every rule only a migration may cross, with their tests and route descriptions. Last, the gate to run. Every place it names is found by a search, listed in the sheet with the search that finds it.

### `2)` Run the contributor check

> The gate passes on the final state.

1. `pnpm check`, then `pnpm test:e2e` and `pnpm test:performance` from the root.

### `3)` Check dev-j

> The redirects and the openings hold outside this computer.

1. With Julien's agreement, merge, then run the scenarios above on the public address.
2. With Julien's agreement, tag `v0.6.0` on `dev-j`.

## Test acceptance criteria

| Task | Acceptance criteria |
| ---- | ------------------- |
| 1 | `/api/health` and the `package.json` files say 0.6.0; the runbook lists every step of the go-live run; a search for `reprises` and `import:write` outside `reprises/` and `aidd_docs/tasks/` finds no place `RETRAIT.md` does not list |
| 2 | The three commands exit with 0 |
| 3 | Every scenario passes on the public address, and the tag points to the deployed commit |
