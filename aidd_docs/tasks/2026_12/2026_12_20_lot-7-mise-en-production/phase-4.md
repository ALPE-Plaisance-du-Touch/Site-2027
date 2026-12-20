---
status: pending
---

# Instruction: Hosting and beta

## Architecture projection

> Tree of the final files from the project root, each folder ending in `/`. ✅ create · ✏️ modify · ❌ delete

```txt
.
├── CHANGELOG.md ✅
├── aidd_docs/memory/
│   ├── ecosystem.md ✏️
│   └── vcs.md ✏️
├── docs/
│   ├── architecture.md ✏️
│   ├── deploiement.md ✏️
│   ├── objectifs-techniques.md ✏️
│   └── pages-legales/mentions-legales.md ✏️
├── reprises/package.json ✏️
└── src/
    ├── backend/package.json ✏️
    └── frontend/package.json ✏️
```

## Test Scope

| Scenario | Action | Observable outcome | Actor |
| -------- | ------ | ------------------ | ----- |
| Setup | Julien has chosen the hosting, the SMTP provider and the place backups are copied to, and gives their access | Ready, or the phase stays blocked | system |
| Happy path | Promote `dev-j` to `dev` by squash, with Julien's agreement | The beta deploys from `dev`; `/api/health` gives 1.0.0 and the commit; `robots.txt` refuses everything | system |
| Happy path | Sign in on the beta | The link arrives at a real mailbox | browser |
| Happy path | The nightly backup | An encrypted file on the server and its copy off it; a restore into a scratch database succeeds | system |
| Happy path | Run the migrations on the beta by the runbook | The checks of « Reprises à la mise en ligne » pass; the reports print counts only | cli |
| Happy path | Type the legal pages and the settings in the beta's back-office | The pages show the validated texts | browser |
| Edge case | A pull request to `dev` with a red check | Refused by the ruleset | system |
| Teardown | Revoke the migration tokens; jobs back on | The beta as the production will be | api |

## Tasks to do

### `1)` Decide and record the hosting

> The beta and the production have a home.

1. Julien decides; « Questions ouvertes » of `architecture.md` becomes a decision, and the environments table names the host.
2. The host's details complete `mentions-legales.md`; `ecosystem.md` names the new server.

### `2)` Prepare the release

> The code carries the version it goes live with.

1. Every `package.json` at 1.0.0; `CHANGELOG.md` in French, its 1.0.0 section summing up lots 1 to 7.

### `3)` Open the beta

> The production's twin runs and is checked.

1. With Julien's agreement: branch `dev` from `dev-j`, ruleset « Protect dev » like `main`; DNS `beta.site.alpe-plaisance.org`; Coolify application from `docker-compose.prod.yml` and branch `dev`, its variables per `deploiement.md`, real SMTP, Umami.
2. Backups every night and their copy off the server; one restore tried.
3. `deploiement.md` describes the beta, the backups and their copy; `vcs.md` says `dev` exists.

### `4)` Rehearse the go-live on the beta

> The runbook has run once on the real data.

1. The migrations by « Reprises à la mise en ligne », `reprises/state/` first emptied of the dev-j journal: WordPress, then NocoDB with a read-only token of the real base, reports read as counts only.
2. The legal pages, the settings and the commissions typed by hand; the name-display consents asked of the mandate holders; the WordPress drafts reviewed.
3. Julien and the bureau check the screens; what they find is fixed on `dev-j` and promoted again.

## Test acceptance criteria

| Task | Acceptance criteria |
| ---- | ------------------- |
| 1 | `architecture.md` names the host; the legal notice has no « à compléter » left |
| 2 | `/api/health` and the `package.json` files say 1.0.0; `CHANGELOG.md` has its 1.0.0 section |
| 3 | The beta answers on its address from `dev`; a red pull request to `dev` cannot merge; a backup is copied off the server and restores |
| 4 | Every check of the runbook passes on the beta, and Julien agrees to go live |
