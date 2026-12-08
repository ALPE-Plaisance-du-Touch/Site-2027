---
status: pending
---

# Instruction: School years API and corrected documents

## Architecture projection

> Tree of the final files from the project root, each folder ending in `/`. ✅ create · ✏️ modify · ❌ delete

```txt
.
├── docs/
│   ├── architecture.md ✏️
│   ├── arborescence-ecrans.md ✏️
│   ├── modele-donnees.md ✏️
│   ├── objectifs-techniques.md ✏️
│   └── regles-metier-workflows.md ✏️
└── src/
    ├── backend/
    │   ├── prisma/
    │   │   ├── schema.prisma ✏️
    │   │   └── migrations/ ✏️
    │   └── src/
    │       ├── app.ts ✏️
    │       ├── audit/
    │       │   └── audit.ts ✏️
    │       ├── auth/
    │       │   ├── scopes.ts ✏️
    │       │   └── access.test.ts ✏️
    │       ├── reference/
    │       │   ├── school-years.ts ✅
    │       │   └── school-years.test.ts ✅
    │       └── routes/
    │           ├── audit-log.ts ✏️
    │           ├── school-years.ts ✅
    │           └── school-years.test.ts ✅
    └── frontend/
        └── src/
            └── lib/
                └── labels.ts ✏️
```

## Test Scope

| Scenario   | Action | Observable outcome | Actor |
| ---------- | ------ | ------------------ | ----- |
| Setup      | Empty database, one account per role | Callers ready | system |
| Happy path | Create 2026, read the list | « 2026-2027 », 1 September 2026 to 31 August 2027, its fee and its campaign | api |
| Edge case  | Read the status one second before and after midnight in Paris on 1 September | The year passes from current to previous, the next one from upcoming to current | system |
| Edge case  | Create the same year twice, or reuse a HelloAsso campaign | 409, nothing written | api |
| Edge case  | Change the first calendar year of a year, signed in or with a `reference:write` token | The year stays the same | api |
| Edge case  | Send a negative fee, or a campaign that is not a slug | 400 | api |
| Teardown   | Truncate the test tables | Empty tables | system |

## Tasks to do

### `1)` Correct the documents

> The plan rests on documents that agree with each other.

1. `architecture.md`: the public site starts in lot 4.
2. `objectifs-techniques.md`: renumber after the current list of lots: rich text and uploads in lot 3, contact form in lot 4, `security.txt`, accessibility statement and legal pages in lot 7.
3. `modele-donnees.md` and `arborescence-ecrans.md`: heads of list come from the electoral list, not from a mandate; add the deputy secretary shown by the mock-up.
4. `regles-metier-workflows.md`: note for lot 5 that the « CA » and « Têtes de liste » populations must also read the electoral lists.

### `2)` Store the years

> One row per year, and nothing to switch by hand.

1. Add `SchoolYear`: first calendar year (unique), fee in cents, HelloAsso campaign (unique, optional).
2. Calculate label, dates and status (upcoming, current, previous, archived) from a given moment, in Paris time.
3. Give the model document this reading of the dates.

### `3)` Expose them

> Read, create, change, and delete what nothing uses.

1. Add the routes under `/api/school-years`, for administrators until phase 4 opens them to the bureau. A change covers the fee and the campaign, never the year itself.
2. Add the `reference:read` and `reference:write` scopes, with their French labels.
3. Record each write; name the year in the audit log.

## Test acceptance criteria

| Task | Acceptance criteria |
| ---- | ------------------- |
| 1 | No document places the public site in lot 2, or makes head of list a mandate |
| 2 | With the clock on each side of 1 September, exactly one year is current |
| 3 | The access table covers the new routes; a token with `reference:read` reads the years and cannot change them; nobody can move a year |
