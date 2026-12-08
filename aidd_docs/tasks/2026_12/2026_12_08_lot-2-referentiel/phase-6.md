---
status: pending
---

# Instruction: Team and mandates screens

## Architecture projection

> Tree of the final files from the project root, each folder ending in `/`. ✅ create · ✏️ modify · ❌ delete

```txt
.
└── src/
    └── frontend/
        ├── playwright.config.ts ✏️
        ├── e2e/
        │   ├── accessibility.spec.ts ✏️
        │   ├── mandates.spec.ts ✅
        │   └── support/
        │       └── test.ts ✏️
        └── src/
            ├── app/
            │   └── admin/
            │       ├── comptes/ ✏️
            │       ├── journal/
            │       │   └── page.tsx ✏️
            │       └── mandats/ ✅
            ├── components/
            │   ├── admin/
            │   │   ├── Notice.tsx ✏️
            │   │   └── screens.ts ✏️
            │   └── ui/
            │       ├── Avatar.tsx ✅
            │       └── IconButton.tsx ✅
            └── lib/
                ├── api-types.ts ✏️
                └── labels.ts ✏️
```

## Test Scope

| Scenario   | Action | Observable outcome | Actor |
| ---------- | ------ | ------------------ | ----- |
| Setup      | The bureau session and demonstration mandates | The current year has a bureau and a board | browser |
| Happy path | Add a mandate for a new person, record their consent, move it up | The table shows the person, « Accord donné » and the new order, with and without JavaScript | browser |
| Happy path | Renew a year made for this test into the next one | The next year shows the same team, every consent pending | browser |
| Happy path | An administrator links an account to a person of the bureau | That account opens « Équipe et mandats » at its next page | browser |
| Edge case  | End one's own mandate, with an account made for this test | The confirmation says that access will be lost, then the screen is refused | browser |
| Edge case  | Delete a person who holds a mandate | The function stays, without a name | browser |
| Edge case  | Use the table with the keyboard alone, then at 320 px | Every button names its row; no sideways scroll of the page | browser |
| Teardown   | Delete the mandates, people and accounts the tests created | The demonstration team is as before | browser |

## Wireframe

```txt
┌──────────────┬─────────────────────────────────────────────┐
│ (1) Menu     │ (2) Team and mandates                       │
│              │     year [2026-2027 v] [Renew] [Add]        │
│              ├─────────────────────────────────────────────┤
│              │ (3) Notice: consents still missing          │
│              ├─────────────────────────────────────────────┤
│              │ (4) Bureau                                  │
│              │  order ↑↓ · person · function · display ·   │
│              │  actions [Edit] [End]                       │
│              ├─────────────────────────────────────────────┤
│              │ (5) Board: same table                       │
│              ├─────────────────────────────────────────────┤
│              │ (6) Ended during the year                   │
└──────────────┴─────────────────────────────────────────────┘
┌──────────────┬─────────────────────────────────────────────┐
│ (1) Menu     │ (7) ← Team and mandates · New mandate       │
│              ├─────────────────────────────────────────────┤
│              │ (8) Person: known [list v], or new:         │
│              │     first name · last name · e-mail         │
│              │ (9) Function · body · school · function     │
│              │     e-mail · consent · notes        [Save]  │
└──────────────┴─────────────────────────────────────────────┘
```

1. Menu: « Équipe et mandats » is the current entry.
2. Header: the chosen year is in the address; renewing starts from the previous year.
3. Notice: how many people have not agreed yet, and what that changes.
4. Bureau: as in the validated mock-up, with the initial until lot 3 brings photos.
5. Board: the third table of the mock-up, for actions, comes with them in lot 3.
6. Ended: kept for the archive, shown only when there are some.
7. Form header: way back to the same year.
8. Person: choose or create, without JavaScript; the name in the table leads to the person's record, to correct or delete it.
9. Mandate: the school applies to a vice-presidency only.

## Tasks to do

### `1)` Show the team

> The validated mock-up, with what exists today.

1. Build the page per year with both tables, the notice and the ended mandates.
2. Reimplement the avatar and the round button of the design system, with 44 px targets and the row in their names.
3. Warn during the summer when the next year has no bureau yet, since the right stops on 31 August.

### `2)` Manage a mandate

> Every gesture of the API has its button.

1. Build the form to add and change a mandate, the moves, and the confirmation steps to end and to delete.
2. Build the renewal behind a step that lists who will be carried over.
3. Name the new test file in `playwright.config.ts`; tests run in parallel on one database, so each uses its own account and its own far-off years.

### `3)` Manage a person

> A name can be corrected, and a person can be forgotten.

1. Build the record: name, address, mandates held, and deletion behind a confirmation step.
2. Add the link to a person on the account screen, say what it opens, and label it in the audit log.

## Test acceptance criteria

| Task | Acceptance criteria |
| ---- | ------------------- |
| 1 | The page matches the mock-up at 1280 px, apart from photos and actions, and passes the accessibility suite at 320 px |
| 2 | Adding, moving, ending and renewing work with JavaScript off, and the whole suite passes in parallel |
| 3 | Linking an account opens the screens of the bureau, unlinking closes them, both without signing in again |
