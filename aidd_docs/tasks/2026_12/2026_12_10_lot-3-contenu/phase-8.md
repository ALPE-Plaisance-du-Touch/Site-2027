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
| Setup      | Merge into `dev-j`, with Julien's agreement | `/api/health` gives version 0.3.0 and the merged commit | system |
| Happy path | Sign in as `editeur@example.org` on dev-j, upload a phone photo, write and publish a news item that shows it | The stored file has no EXIF; the news item is listed as published | browser |
| Happy path | Read pages and public events over MCP with a `content:read` token | The demonstration pages and public events | api |
| Edge case  | The same token asks for an internal event, then writes a page | Not found, then refused | api |
| Edge case  | `bureau@example.org` opens the content screens | « Accès refusé » | browser |
| Teardown   | Delete the news item and the file, revoke the token | dev-j as before; the token no longer works | browser |

## Tasks to do

### `1)` Close the lot

> The documents describe what exists.

1. Set both apps to 0.3.0.
2. « État actuel » in `docs/architecture.md`; in `docs/deploiement.md`, that backups now hold the media library, with the size of a dump measured on dev-j and the disk to plan for 14 nightly copies on the beta and production host; the memory: the `content/` area, the editor and renderer folders, the upload fixtures of the browser tests.

### `2)` Run the contributor check

> The gate passes on the final state.

1. `pnpm check` from the root, required by `CLAUDE.md` before any commit, then `pnpm test:e2e` and `pnpm test:performance`, since the frontend gains dependencies.

### `3)` Check dev-j

> The migrations, the image library and the editor hold outside this computer.

1. With Julien's agreement, merge, then run the scenarios above on the public address.
2. With Julien's agreement, tag `v0.3.0` on `dev-j`.

## Test acceptance criteria

| Task | Acceptance criteria |
| ---- | ------------------- |
| 1 | `/api/health` and both `package.json` files say 0.3.0; the documents describe lot 3 |
| 2 | The three commands exit with 0 |
| 3 | Every scenario passes on the public address, and the tag points to the deployed commit |
