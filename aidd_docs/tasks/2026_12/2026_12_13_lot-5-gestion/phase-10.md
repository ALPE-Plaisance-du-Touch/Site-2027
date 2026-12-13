---
status: done
---

# Instruction: Handover on dev-j

## Architecture projection

> Tree of the final files from the project root, each folder ending in `/`. ✅ create · ✏️ modify · ❌ delete

```txt
.
├── aidd_docs/
│   └── memory/
│       ├── codebase-map.md ✏️
│       └── testing.md ✏️
├── docs/
│   ├── architecture.md ✏️
│   └── deploiement.md ✏️
└── src/
    ├── backend/
    │   └── package.json ✏️
    └── frontend/
        └── package.json ✏️
```

## Test Scope

| Scenario   | Action | Observable outcome | Actor |
| ---------- | ------ | ------------------ | ----- |
| Setup      | Merge into `dev-j`, with Julien's agreement | `/api/health` gives version 0.5.0 and the merged commit | system |
| Happy path | Send a recorded HelloAsso Order then its Payment to the dev-j address | A family and a validated membership in the back-office, the notification archived | api |
| Happy path | The treasurer marks a cheque received; the bureau merges a duplicate and enters a list | Each shows at once, and in the log | browser |
| Happy path | A parent signs in to « Ma famille » through Mailpit of dev-j | The family's page | browser |
| Happy path | A token with `channels:read` reads the channels | The demonstration channels | api |
| Happy path | With Julien's agreement, one n8n messaging workflow pointed at the dev-j API, run once by hand | It reads its channels and writes its counters through its token | system |
| Edge case  | The notification address with a wrong secret | 401 | api |
| Teardown   | Delete what the checks created | dev-j as before | browser |

## Tasks to do

### `1)` Close the lot

> The documents describe what exists.

1. Set both apps to 0.5.0; « État actuel » in `architecture.md`; HelloAsso variables, notification address and the n8n switch in `deploiement.md`; the memory.

### `2)` Run the contributor check

> The gate passes on the final state.

1. `pnpm check`, then `pnpm test:e2e` and `pnpm test:performance` from the root.

### `3)` Check dev-j

> Management holds outside this computer.

1. With Julien's agreement, merge, then run the scenarios above on the public address.
2. With Julien's agreement, tag `v0.5.0` on `dev-j`.

## Test acceptance criteria

| Task | Acceptance criteria |
| ---- | ------------------- |
| 1 | `/api/health` and both `package.json` files say 0.5.0; the documents describe lot 5 |
| 2 | The three commands exit with 0 |
| 3 | Every scenario passes on the public address, and the tag points to the deployed commit |

- Checked on dev-j on 13 December 2026, version 0.5.0 at `aeefd8d`: every scenario passed, a wrong secret answered 401, and the log holds the bureau's writes. The n8n workflow was not switched: it waits for Julien.
- What the API cannot delete stays on dev-j by design: the year 2095-2096, an invented family with its HelloAsso membership, the archived notifications and the merged duplicate group. The notification address used was replaced by one given to nobody.
- Tagged `v0.5.0` on `aeefd8d`.
