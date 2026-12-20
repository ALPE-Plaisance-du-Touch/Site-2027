---
status: pending
---

# Instruction: NocoDB switch-off and removal of the migration code

## Architecture projection

> Tree of the final files from the project root, each folder ending in `/`. ✅ create · ✏️ modify · ❌ delete

```txt
.
├── CHANGELOG.md ✏️
├── reprises/ ❌
└── src/ ✏️
```

Every other file to change is listed, with the search that finds it, in `reprises/RETRAIT.md`.

## Test Scope

| Scenario | Action | Observable outcome | Actor |
| -------- | ------ | ------------------ | ----- |
| Setup | A week without a write to NocoDB; Julien and the bureau agree the migration is checked | Ready | system |
| Happy path | Julien switches NocoDB off, keeping an export of the base | NocoDB no longer answers; its export is stored where the association keeps its archives | system |
| Happy path | Follow `reprises/RETRAIT.md` step by step | Its two searches find nothing left; `pnpm check` and `pnpm test:e2e` pass | cli |
| Edge case | A token holding `import:write` still active | Revoked before the scope is removed | api |
| Edge case | A token sends a historical field after the removal | Refused, never written | api |
| Happy path | Julien switches the read-only WordPress off, keeping a full backup | Its address no longer answers | system |
| Teardown | Release 1.1.0 by the usual promotion | The production runs without the migration code | system |

## Tasks to do

### `1)` Switch NocoDB off

> The site is the association's only tool.

1. With Julien, once the week without writes is observed: export the base, switch NocoDB off, revoke its tokens.

### `2)` Remove the migration code

> The repository and the API lose what served only once.

1. Follow `reprises/RETRAIT.md`, its searches as the checks, in a pull request to `dev-j`.
2. `CHANGELOG.md` 1.1.0; promotion to `dev`, then `main`, with Julien's agreement; tag `v1.1.0`.

### `3)` Switch the WordPress off

> Nothing of the former site stays online.

1. When Julien has checked the migration against it, a full backup, then the read-only WordPress off.

## Test acceptance criteria

| Task | Acceptance criteria |
| ---- | ------------------- |
| 1 | NocoDB answers nothing; an export of it exists |
| 2 | The searches of `RETRAIT.md` find nothing outside `aidd_docs/tasks/`; the production gives 1.1.0 and refuses a token asked with `import:write` |
| 3 | The WordPress answers on no address; its backup exists |
