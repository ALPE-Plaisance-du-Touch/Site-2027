---
status: in-progress
---

# Instruction: Continuous integration of the existing code

## Architecture projection

> Tree of the final files from the project root, each folder ending in `/`. ✅ create · ✏️ modify · ❌ delete

```txt
.
├── package.json ✏️
├── scripts/
│   └── check-versions.mjs ✅
├── .github/
│   ├── dependabot.yml ✅
│   └── workflows/
│       └── ci.yml ✅
├── src/
│   ├── backend/
│   │   └── package.json ✏️
│   └── frontend/
│       └── package.json ✏️
├── docs/
│   └── architecture.md ✏️
└── aidd_docs/
    └── memory/
        ├── coding-assertions.md ✏️
        └── vcs.md ✏️
```

## Test Scope

| Scenario   | Action | Observable outcome | Actor |
| ---------- | ------ | ------------------ | ----- |
| Setup      | Push a feature branch and open a pull request to `dev-j`, once Julien agrees | The CI workflow starts | cli |
| Happy path | Let the workflow run on the unchanged code | Backend, frontend and audit jobs are green | system |
| Edge case  | Push a commit that breaks a backend test | The backend job is red, the others still report | system |
| Teardown   | Revert that commit | The workflow is green again | cli |

## Tasks to do

### `1)` Record the scope of lot 1

> The reference document says what this lot delivers.

1. In « Lots », add to item 1: API tokens, MCP server, sign-in page, « Technique » screens, deployment on dev-j.
2. State that beta waits for its hosting decision.

### `2)` Pin the toolchain

> Local, CI and image builds use the same versions.

1. Add `packageManager` (pnpm 12.23.0) and `engines.node` (24) to the three `package.json` files.

### `3)` Run the gate in CI

> Every check of `pnpm check` runs on each push and pull request.

1. Trigger on pushes to `main`, `dev` and `dev-j`, and on pull requests to them.
2. Backend job: frozen install, typecheck, tests.
3. Frontend job: frozen install, lint, build, then typecheck, since `next-env.d.ts` comes from the build.
4. Audit job: `pnpm audit --prod --audit-level=high` in both apps.
5. Read-only token, `persist-credentials: false`, actions pinned by commit.

### `4)` Automate dependency updates

> Updates arrive as grouped pull requests.

1. Dependabot on both apps and GitHub Actions, weekly, 7-day cooldown, target `dev-j` until `dev` exists.
2. Ignore major versions of `prisma`, `@prisma/*`, `typescript` and `eslint`.
3. Note in the file that Dependabot reads it from `main` only; phase 10 brings it there.

### `5)` Update the memory

> Contributors know CI runs the gate.

1. In `coding-assertions.md`, replace « no CI runs the gate » with what CI covers.

### `6)` Write and check the version policy

> The branch, version and tag policy approved on 7 December 2026 is recorded and enforced.

1. Add « Promotions, versions et tags » to `docs/architecture.md` and point to it from `vcs.md`.
2. Fail `pnpm check` and CI when the two apps carry different versions.

## Test acceptance criteria

| Task | Acceptance criteria |
| ---- | ------------------- |
| 1 | `docs/architecture.md` lists tokens, MCP, screens and dev-j under lot 1 |
| 2 | `pnpm -v` gives 12.23.0 in each app folder, locally and in CI |
| 3 | A failing test turns the pull request red; the unchanged code is green |
| 4 | `dependabot.yml` matches GitHub's published schema |
| 5 | `coding-assertions.md` no longer says that no CI runs the gate |
| 6 | Different versions in the two apps fail `pnpm check` and name both |
