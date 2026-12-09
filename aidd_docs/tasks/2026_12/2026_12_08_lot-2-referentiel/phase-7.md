---
status: in-progress
---

# Instruction: Handover on dev-j

## Architecture projection

> Tree of the final files from the project root, each folder ending in `/`. ✅ create · ✏️ modify · ❌ delete

```txt
.
├── docs/
│   └── architecture.md ✏️
├── aidd_docs/
│   └── memory/
│       ├── codebase-map.md ✏️
│       └── testing.md ✏️
└── src/
    ├── backend/
    │   └── package.json ✏️
    └── frontend/
        └── package.json ✏️
```

## Test Scope

| Scenario   | Action | Observable outcome | Actor |
| ---------- | ------ | ------------------ | ----- |
| Setup      | Merge into `dev-j`, with Julien's agreement | `/api/health` gives version 0.2.0 and the merged commit | system |
| Happy path | Sign in as `bureau@example.org` on dev-j | The screens of the bureau, and only them | browser |
| Happy path | Read schools over MCP with a `reference:read` token | The demonstration schools | api |
| Edge case  | Ask the same token for the mandates | Refused | api |
| Teardown   | Revoke the token | It no longer works | browser |

## Tasks to do

### `1)` Close the lot

> The documents describe what exists.

1. Set both apps to 0.2.0, as the version policy asks at the end of a lot.
2. Update « État actuel » in `docs/architecture.md`, and the memory: the new `reference/` area and the bureau session of the browser tests.

### `2)` Run the contributor check

> The gate passes on the final state.

1. Run `pnpm check` from the root, required by `CLAUDE.md` before any commit, then `pnpm test:e2e`.

### `3)` Check dev-j

> The migrations and the derived right hold outside this computer.

1. With Julien's agreement, merge, then run the scenarios above on the public address.
2. With Julien's agreement, tag `v0.2.0` on `dev-j`.

## Test acceptance criteria

| Task | Acceptance criteria |
| ---- | ------------------- |
| 1 | `/api/health` and both `package.json` files say 0.2.0 |
| 2 | Both commands exit with 0 |
| 3 | Every scenario passes on the public address, and the tag points to the deployed commit |
