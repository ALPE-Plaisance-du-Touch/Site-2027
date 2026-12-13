---
status: done
---

# Instruction: Attendance, annual archive and retention

## Architecture projection

> Tree of the final files from the project root, each folder ending in `/`. ✅ create · ✏️ modify · ❌ delete

```txt
.
├── docs/
│   ├── architecture.md ✏️
│   └── modele-donnees.md ✏️
└── src/
    ├── backend/
    │   ├── prisma/
    │   │   ├── schema.prisma ✏️
    │   │   └── migrations/<date>_attendance_archive/ ✅
    │   └── src/
    │       ├── app.ts ✏️
    │       ├── auth/access.test.ts ✏️
    │       ├── management/
    │       │   ├── attendance.ts ✅
    │       │   ├── annual-archive.ts ✅
    │       │   └── annual-archive.test.ts ✅
    │       ├── retention/
    │       │   ├── retention.ts ✏️
    │       │   └── retention.test.ts ✏️
    │       ├── routes/
    │       │   ├── attendance.ts ✅
    │       │   ├── attendance.test.ts ✅
    │       │   ├── annual-archives.ts ✅
    │       │   └── annual-archives.test.ts ✅
    │       └── seed/demo.ts ✏️
    └── frontend/
        ├── e2e/
        │   ├── accessibility.spec.ts ✏️
        │   └── attendance-archive.spec.ts ✅
        ├── playwright.config.ts ✏️
        └── src/
            ├── app/admin/
            │   ├── presences/ ✅
            │   │   ├── page.tsx ✅
            │   │   ├── [id]/page.tsx ✅
            │   │   └── actions.ts ✅
            │   └── archives/ ✅
            │       ├── page.tsx ✅
            │       ├── [annee]/page.tsx ✅
            │       └── actions.ts ✅
            ├── components/admin/screens.ts ✏️
            └── lib/
                ├── api-types.ts ✏️
                └── labels.ts ✏️
```

## Test Scope

| Scenario   | Action | Observable outcome | Actor |
| ---------- | ------ | ------------------ | ----- |
| Setup      | An internal event of the year, demonstration memberships of the year that ends | Ready | api |
| Happy path | The bureau ticks who came to an internal event | The attendance shows on the event and on each guardian's record | browser |
| Happy path | The archive job runs on 25 June | One archive of the year that ends: counts by path, school, type and level, payment means, fees and donations; no name, no identifier | api |
| Edge case  | A school with three families | Counted under « autres » | api |
| Happy path | The bureau types the counts of a past year | Shown as the generated ones | browser |
| Happy path | Retention, with records past their periods | Families three years after their last year, unlinked candidates after one year, notifications, channel requests and gaps after twelve months, handled contact messages after twelve months: gone, the log saying how many | api |
| Edge case  | A family with a membership two years ago | Kept | api |
| Teardown   | Delete the attendance and archives the tests created | Demonstration data as before | browser |

## Wireframe

```txt
┌──────────────────────────────────────────────────────────────────────┐
│ (1) Présences · Assemblée générale · 14 mars 2027                     │
│     [Rechercher une personne]                                         │
├──────────────────────────────────────────────────────────────────────┤
│ (2) [x] Camille Martin   [ ] Dominique Durand   …     [Enregistrer]   │
└──────────────────────────────────────────────────────────────────────┘
┌──────────────────────────────────────────────────────────────────────┐
│ (3) Archive 2025-2026 · générée le 25 juin 2026                       │
│     familles adhérentes · par parcours · par établissement · niveau   │
│     règlements · cotisations et dons      [Saisir une année passée]   │
└──────────────────────────────────────────────────────────────────────┘
```

1. An internal event of the year, chosen from the agenda.
2. The guardians, ticked, a plain form.
3. One year's archive, counts only; past years typed in the same format.

## Tasks to do

### `1)` Attendance

> Who came to an internal event.

1. `Attendance` of a guardian at an internal event; « Présences » screen; shown on the guardian's record; moved by a merge.

### `2)` Annual archive

> A snapshot without anyone in it.

1. The counts listed in `modele-donnees.md`, which this phase records as the settled list: member families, by path, school, school type and level; children by school and level; memberships by payment means; total fees and donations. Under 5 grouped as « autres », generated on 25 June in Paris by the job runner, read and typed for past years; « Archive annuelle » screen.

### `3)` Retention

> Every period of `modele-donnees.md`.

1. The retention job extends to families (three years after the end of their last year joined, or after their creation without any membership), guardians, memberships, children, unlinked candidates, HelloAsso notifications, channel requests and gaps, handled contact messages and job runs.

## Test acceptance criteria

| Task | Acceptance criteria |
| ---- | ------------------- |
| 1 | An attendance is recorded and read on the guardian, with and without JavaScript |
| 2 | An archive holds no count under 5 and no personal data, and is generated once per year |
| 3 | Each period removes what is past it and keeps what is not, with one log line per kind |

- The archive counts the families whose membership of the year is validated; a typed year is grouped by the same threshold, and a typed year may be deleted to be typed again, a generated one never.
- A parent of an expired family who still has a mandate or heads a list of the last three years stays, without a family, until the end of their own period.
- Retention writes one log line per kind of data removed, with the count; accounts and people without a family keep their line each, as before.
- `architecture.md` « État actuel » is brought up to date at the handover, phase 10.
- The API client of the frontend accepts PUT, for the typed archive.
