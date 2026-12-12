---
status: in-progress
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
| Setup      | Merge into `dev-j`, with Julien's agreement | `/api/health` gives version 0.4.0 and the merged commit | system |
| Happy path | Browse the public site of dev-j on a phone and a computer, without signing in | Every page of the menu and the footer opens, with the demonstration content | browser |
| Happy path | Send a contact message about an action | It reaches Mailpit of dev-j at the action's addresses, and the inbox | browser |
| Happy path | Change a news item in the back-office, then reload its public page | The change shows at once | browser |
| Happy path | Subscribe to `/api/public/agenda.ics` | The public upcoming events | api |
| Edge case  | `robots.txt` of dev-j | Everything blocked | api |
| Teardown   | Delete the message and restore the news item | dev-j as before | browser |

## Tasks to do

### `1)` Close the lot

> The documents describe what exists.

1. Set both apps to 0.4.0.
2. « État actuel » in `docs/architecture.md`; the cache time limit in `docs/deploiement.md`; the memory: the public routes, `components/site/`, the public reads.

### `2)` Run the contributor check

> The gate passes on the final state.

1. `pnpm check` from the root, required by `CLAUDE.md` before any commit, then `pnpm test:e2e` and `pnpm test:performance`, since public pages change.

### `3)` Check dev-j

> The public site holds outside this computer.

1. With Julien's agreement, merge, then run the scenarios above on the public address.
2. With Julien's agreement, tag `v0.4.0` on `dev-j`.

## Test acceptance criteria

| Task | Acceptance criteria |
| ---- | ------------------- |
| 1 | `/api/health` and both `package.json` files say 0.4.0; the documents describe lot 4 |
| 2 | The three commands exit with 0 |
| 3 | Every scenario passes on the public address, and the tag points to the deployed commit |
