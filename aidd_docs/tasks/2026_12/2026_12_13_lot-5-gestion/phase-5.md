---
status: done
---

# Instruction: Duplicates

## Architecture projection

> Tree of the final files from the project root, each folder ending in `/`. ✅ create · ✏️ modify · ❌ delete

```txt
.
├── docs/
│   └── modele-donnees.md ✏️
└── src/
    ├── backend/
    │   ├── prisma/
    │   │   ├── schema.prisma ✏️
    │   │   └── migrations/<date>_duplicates/ ✅
    │   └── src/
    │       ├── app.ts ✏️
    │       ├── auth/access.test.ts ✏️
    │       ├── management/
    │       │   ├── duplicates.ts ✅
    │       │   ├── duplicates.test.ts ✅
    │       │   ├── merge.ts ✅
    │       │   └── merge.test.ts ✅
    │       ├── routes/
    │       │   ├── duplicates.ts ✅
    │       │   └── duplicates.test.ts ✅
    │       └── seed/demo.ts ✏️
    └── frontend/
        ├── e2e/
        │   ├── accessibility.spec.ts ✏️
        │   └── duplicates.spec.ts ✅
        ├── playwright.config.ts ✏️
        └── src/
            ├── app/admin/doublons/ ✅
            │   ├── page.tsx ✅
            │   ├── [id]/page.tsx ✅
            │   └── actions.ts ✅
            ├── components/admin/screens.ts ✏️
            └── lib/
                ├── api-types.ts ✏️
                └── labels.ts ✏️
```

## Test Scope

| Scenario   | Action | Observable outcome | Actor |
| ---------- | ------ | ------------------ | ----- |
| Setup      | Demonstration guardians sharing an e-mail, a phone, a name only, and a couple on one e-mail | Ready | api |
| Happy path | Detection | A strong group with one first name, a name-only group to decide, no group for the couple | api |
| Happy path | Strong group merged automatically | One guardian kept with the empty fields filled, mandates, candidates and memberships moved, families merged, the log naming both records | api |
| Happy path | A name-only group: the bureau picks the record to keep, then « Fusionner » | Merged in that direction | browser |
| Edge case  | « Ne pas fusionner », then a third record joins the group | Not proposed again for the two decided ones | api |
| Edge case  | A failure in the middle of a merge | Nothing changed | api |
| Teardown   | Delete the guardians the tests created | Demonstration data as before | api |

## Wireframe

```txt
┌──────────────────────────────────────────────────────────────────────┐
│ (1) Doublons  [À valider|Fusionnés|Écartés]                           │
├──────────────────────────────────────────────────────────────────────┤
│ (2) Forte · e-mail · familles différentes · 2 fiches   [Examiner]     │
└──────────────────────────────────────────────────────────────────────┘
┌──────────────────────────────────────────────────────────────────────┐
│ (3) Fiche A (proposée)        │ Fiche B                               │
│     champs, famille, mandats  │ champs, famille, mandats              │
│ (4) Garder : (•) A  ( ) B     [Fusionner] [Ne pas fusionner]          │
└──────────────────────────────────────────────────────────────────────┘
```

1. Mock-up 20: groups by state.
2. One group per line: strength, criteria, type.
3. The records side by side, the one proposed to keep first.
4. The direction and the decision, a plain form.

## Tasks to do

### `1)` Detection

> Rule 14.

1. Groups by e-mail or phone with compatible first names, or same first and last name; transitive; strength, type, criteria, proposed record; a decision kept for the same records.

### `2)` Merge

> Rule 15, in one transaction.

1. Record and family kept by the order of the rule; empty fields filled; every link moved, attendance included, as decided in the plan rather than blocked as workflow 4 did; automatic for strong single-name groups, on decision otherwise; « Doublons » screen.

## Test acceptance criteria

| Task | Acceptance criteria |
| ---- | ------------------- |
| 1 | The groups found on the demonstration data are the expected ones, and a couple is never a duplicate |
| 2 | After a merge no link points at a deleted record, and a failed merge leaves the data as it was |

- Detection runs every day through the job runner, and on demand from the screen; it removes the waiting groups no longer found.
- A merge is refused, with its reason kept on the group, when two records hold an account, when the kept family would hold more than two parents, or when two records of the group were dismissed together: after « Ne pas fusionner », a third record that joins them makes a new group, which a person merges by hand.
- Candidates and attendance do not exist yet (phases 6 and 8): their links move with the merge when they come.
- The families journey now deletes the parents it created, so that runs leave no look-alike records behind.
