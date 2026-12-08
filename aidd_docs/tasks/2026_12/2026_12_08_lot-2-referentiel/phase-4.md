---
status: pending
---

# Instruction: Right derived from the bureau

## Architecture projection

> Tree of the final files from the project root, each folder ending in `/`. ✅ create · ✏️ modify · ❌ delete

```txt
.
├── CLAUDE.md ✏️
├── README.md ✏️
├── docs/
│   ├── architecture.md ✏️
│   └── modele-donnees.md ✏️
└── src/
    ├── backend/
    │   ├── prisma/
    │   │   ├── schema.prisma ✏️
    │   │   └── migrations/ ✏️
    │   └── src/
    │       ├── accounts/
    │       │   └── accounts.ts ✏️
    │       ├── auth/
    │       │   ├── access.ts ✏️
    │       │   ├── access.test.ts ✏️
    │       │   ├── api-token.ts ✏️
    │       │   └── session.ts ✏️
    │       ├── reference/
    │       │   ├── guardians.ts ✏️
    │       │   ├── mandates.ts ✏️
    │       │   └── school-years.ts ✏️
    │       ├── routes/
    │       │   ├── accounts.ts ✏️
    │       │   ├── accounts.test.ts ✏️
    │       │   ├── guardians.ts ✏️
    │       │   ├── guardians.test.ts ✏️
    │       │   ├── mandates.ts ✏️
    │       │   ├── mandates.test.ts ✏️
    │       │   ├── school-years.ts ✏️
    │       │   ├── schools.ts ✏️
    │       │   └── session.ts ✏️
    │       └── seed/
    │           ├── demo.ts ✏️
    │           └── first-admin.test.ts ✏️
    └── frontend/
        └── src/
            └── lib/
                └── labels.ts ✏️
```

## Test Scope

| Scenario   | Action | Observable outcome | Actor |
| ---------- | ------ | ------------------ | ----- |
| Setup      | A reader account linked to a guardian who holds a bureau mandate this year | A bureau caller beside the existing ones | system |
| Happy path | The bureau caller creates a mandate and changes a fee | Accepted, under their name in the log | api |
| Edge case  | The same caller opens accounts, tokens, the log, or changes a school | 403 | api |
| Edge case  | End the mandate, unlink the account, or move the clock to the next year | 403 at the next request, without signing in again | api |
| Edge case  | A mandate of the board, of last year or of next year | No right | api |
| Edge case  | A bureau member renames or deletes a guardian linked to an account | 403, nothing written; an administrator can | api |
| Edge case  | End a caller's mandate while their own write waits for the lock | The write is refused | api |
| Edge case  | Link two accounts to one guardian | 409 | api |
| Edge case  | A bureau member or an editor tries to link an account | 403 | api |
| Teardown   | Truncate the test tables | Empty tables | system |

## Tasks to do

### `1)` Link accounts to guardians

> An administrator says who an account is.

1. Add the optional link, one account per guardian, cleared when the guardian is deleted.
2. Let administrators set or remove it through the account routes, and record it by identifier; account routes return the identifier of the guardian, never the name.
3. Let only an administrator rename or delete a linked guardian; a deletion also leaves a line on the account.
4. Add the guardian and their mandates to the personal data export.

### `2)` Derive the right

> A mandate opens doors for its year, and closes them alone.

1. Read at each request whether the linked guardian holds a bureau mandate in force this year, for sessions and for the owner of a token.
2. Let `config.access` name several kinds of caller; an administrator passes everywhere.
3. Check the right again under the lock of mandates and guardians, as token creation does for administrators.
4. Open years, guardians and mandates to the bureau, and the reading of schools to editors and the bureau.
5. Tell the frontend about the right in `/api/session`.

### `3)` Provide demonstration data

> Every screen has something to show on dev-j, whatever the date.

1. Create what is missing at each start: the previous, current and next years, the schools without any contact detail, invented guardians and mandates.
2. Add a `bureau@example.org` account, a reader whose only right comes from its mandate.
3. Keep the rule that this data needs `DEMO_DATA`.

### `4)` Document the rule

> The next derived right follows the same path.

1. Update « Rôles » in `docs/architecture.md`, « Droits déduits » in `docs/modele-donnees.md` (the bureau, and who links an account before lot 5), the access rule in `CLAUDE.md` and the demonstration accounts in `README.md`.
2. Write there that the right stops on 31 August unless mandates exist for the next year, and that an administrator can always add them.

## Test acceptance criteria

| Task | Acceptance criteria |
| ---- | ------------------- |
| 1 | Only an administrator can change the link, directly or by deleting the guardian, and the log shows it without a name |
| 2 | The access table passes with the bureau caller on every route; losing the mandate applies at the next request |
| 3 | Running the demonstration seed twice creates nothing the second time |
| 4 | Both documents state where the right comes from and when it stops |
