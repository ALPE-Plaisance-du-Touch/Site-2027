---
status: in-progress
---

# Instruction: NocoDB data

## Architecture projection

> Tree of the final files from the project root, each folder ending in `/`. ✅ create · ✏️ modify · ❌ delete

```txt
.
├── docs/
│   └── modele-donnees-existant.md ✏️
└── reprises/
    ├── .env.example ✏️
    ├── package.json ✏️
    ├── src/config.ts ✏️
    ├── src/config.test.ts ✏️
    ├── src/wordpress/run.ts ✏️
    └── src/nocodb/ ✅
        ├── fixtures/ ✅
        ├── read.ts ✅
        ├── read.test.ts ✅
        ├── years.ts ✅
        ├── years.test.ts ✅
        ├── families.ts ✅
        ├── families.test.ts ✅
        ├── mandates.ts ✅
        ├── mandates.test.ts ✅
        ├── elections.ts ✅
        ├── elections.test.ts ✅
        ├── meetings.ts ✅
        ├── meetings.test.ts ✅
        ├── duplicates.ts ✅
        ├── duplicates.test.ts ✅
        ├── channels.ts ✅
        ├── channels.test.ts ✅
        └── run.ts ✅
```

- Beyond the tree: `POST /api/guardians` takes a phone, an occupation and a careers forum state from a migration token only (`src/backend/src/routes/guardians.ts`), for a mandate holder without a family.
- Beyond the tree: `context.ts` (retention rules) and `dry-site.ts` in `src/nocodb/`; rows left out by a rule counted in `report.ts`; a phone in an address masked in `site.ts`.
- Beyond the tree: the editor browser test waits for the caret after a link (`src/frontend/e2e/content.spec.ts`).

## Test Scope

| Scenario | Action | Observable outcome | Actor |
| -------- | ------ | ------------------ | ----- |
| Setup | Julien has created a read-only NocoDB token and put it in `reprises/.env`; the run checks it reads the base before anything else | Ready, or stopped naming what is missing | cli |
| Setup | Invented extracts of every NocoDB table in `fixtures/`, about invented people only | Ready | cli |
| Happy path | Map the extracts | The calls expected for each table, in order, with the mappings below | cli |
| Happy path | Dry run against the real NocoDB, read only | Counts per table: to import, past retention, refused (unreadable phone, unknown school, function without equivalent) | cli |
| Happy path | Run on `alpe_reprise`, after the WordPress run, with the jobs paused and the rate limit raised; then a second time | Counts of the site equal those of NocoDB less what retention skips; the second run changes nothing | cli |
| Happy path | Open the local back-office | The year's memberships, the reminders, the lists with their results, the team, the attendance and the channels read as in NocoDB | browser |
| Happy path | Turn the jobs back on locally and run the duplicates detection | No pair NocoDB marked « Ne pas fusionner » is merged; HelloAsso is never called (the reconciliation stays skipped without credentials) | system |
| Edge case | A family whose last year is past retention, an unlinked candidate of an old list, a request or gap older than 12 months | Not imported, counted as such | cli |
| Edge case | A mandate « Tête de liste », « Responsable (adjoint) Bourse » or « Forum des métiers » | Not imported as a mandate: the first is read from the lists, the others are reported for the actions' contacts | cli |
| Edge case | A phone the site cannot read | The parent is imported without it, and reported by source id | cli |
| Teardown | Drop `alpe_reprise` and the journal | No real personal data left on the computer but the source | system |

## Tasks to do

### `1)` Read NocoDB

> Every table, read only, with the token of `.env`.

1. First, the version a run expects comes from `src/backend/package.json` instead of `SITE_VERSION`, which leaves `.env`: the check stays, nobody types it. Never ask the site for it, it would be compared with itself.
2. `read.ts`: the tables of `modele-donnees-existant.md` with their links, paged; nothing printed but counts.

### `2)` Years, people and memberships

> The families arrive as the site keeps them.

1. `years.ts`: school years with fee and HelloAsso form; schools matched by HelloAsso label to those of the WordPress run, unknown ones reported.
2. `families.ts`: families past retention skipped; parents in order, with phone, occupation and careers forum state; one child per school of the last membership, level unknown; memberships with origin, HelloAsso reference, status, amounts, payer, comment and cheque date; WhatsApp invitation dates.

### `3)` Team, lists and meetings

> What the bureau and the heads of list rely on.

1. `mandates.ts`: guardians without a family, mandates by year and body with their function's address, display consent off until the bureau gives it; functions without an equivalent reported.
2. `elections.ts`: lists with their results; candidates with role and result, linked to their guardian; unlinked ones past retention skipped.
3. `meetings.ts`: « CRM - Événements » as internal events with their type and attendance.

### `4)` Duplicates and channels

> The decisions and the data the workflows need.

1. `duplicates.ts`: « Ne pas fusionner » groups as dismissed pairs; the others left to the site's detection.
2. `channels.ts`: communities, channels, then their settings, then the communities' state; requests; gaps with first and last detection, notifications and state.

### `5)` Rehearse locally

> The run is known, and no real data leaves the computer.

1. Dry run, then the run on `alpe_reprise` with the WordPress one before it; compare counts and screens; turn the jobs on and check the duplicates; drop `alpe_reprise`.
2. A section « Correspondances de la reprise » in `modele-donnees-existant.md`: each table, its destination, what is skipped and why.

## Test acceptance criteria

| Task | Acceptance criteria |
| ---- | ------------------- |
| 1 | The dry run gives a count per table and prints no value |
| 2 | Locally, the memberships of each year, their statuses and the families equal NocoDB's less what retention skips; a second run creates nothing |
| 3 | The team, the lists with their results and the attendance read as in NocoDB |
| 4 | No dismissed pair is merged once the jobs run; the channels API serves what NocoDB held |
| 5 | `alpe_reprise` is dropped; the mapping section is written |
