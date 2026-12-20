---
status: pending
---

# Instruction: Go-live

## Architecture projection

> Tree of the final files from the project root, each folder ending in `/`. ✅ create · ✏️ modify · ❌ delete

```txt
.
└── docs/
    ├── architecture.md ✏️
    └── deploiement.md ✏️
```

## Test Scope

| Scenario | Action | Observable outcome | Actor |
| -------- | ------ | ------------------ | ----- |
| Setup | The beta passed phase 4; Julien sets the date and tells the bureau; the zone `alpe-plaisance.org` and the WordPress host are reachable to him | Ready | system |
| Happy path | Promote `dev` to `main` by squash, back up, deploy, `/api/health`, then tag `v1.0.0` with its GitHub release | The production answers 1.0.0 on its own address, the tag on the deployed commit | system |
| Happy path | Run both migrations on the production by the runbook | Every check passes; tokens revoked; jobs back on | cli |
| Happy path | Move the WordPress to its read-only address, then point `alpe-plaisance.org` and `www` at the production | The site answers on `alpe-plaisance.org` with `ALLOW_INDEXING=true`; `www` redirects to it; the former addresses answer 301 | browser |
| Happy path | Give the production's notification address to HelloAsso, its API credentials to the backend, and switch workflows 5 to 8 to the production's API | A test order reaches « HelloAsso »; each workflow writes once to the audit log | system |
| Edge case | The read-only WordPress | Answers on its own address with `noindex` and no form open; search engines are not sent there | browser |
| Edge case | A check fails during the night of the switch | The DNS stays on the WordPress, the rollback of `deploiement.md` applies | system |
| Teardown | Empty the beta of the real data | The beta keeps a minimal set only | system |

## Tasks to do

### `1)` Release 1.0.0

> The production runs the version the beta checked.

1. With Julien's agreement, merge `dev` into `main`, backup, deploy the production, `/api/health`, tag `v1.0.0` and its release from `CHANGELOG.md`; then the merge back into `dev` and `dev-j`.

### `2)` Bring the data and switch the domain

> Visitors and volunteers reach the new site with every former content.

1. The migrations on the production by the runbook, `reprises/state/` emptied of the beta's journals, the WordPress still on `alpe-plaisance.org` for its last read; then the settings, commissions and consents typed by hand.
2. Julien moves the WordPress to its read-only address, without indexing, then switches the DNS; the production takes `alpe-plaisance.org` and indexing.
3. The checks after a deployment and a sample of former addresses.

### `3)` Hand the automations over

> Nothing writes to NocoDB any more.

1. HelloAsso notification address and API credentials; workflows 5 to 8 on the production's API, as `deploiement.md` describes.
2. The beta emptied of the real data; `architecture.md` « État actuel » says what is live.

## Test acceptance criteria

| Task | Acceptance criteria |
| ---- | ------------------- |
| 1 | `v1.0.0` points to the commit the production runs, with its release |
| 2 | `alpe-plaisance.org` serves the site and allows indexing; a sample of every kind of former address answers 301 to a page that answers 200; the WordPress answers only on its read-only address, not indexed |
| 3 | HelloAsso notifies the production; the workflows write to it; NocoDB receives no write for a week |
