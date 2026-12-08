---
status: pending
---

# Instruction: Guardians and mandates API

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
    │   │   └── migrations/ ✏️
    │   └── src/
    │       ├── app.ts ✏️
    │       ├── audit/
    │       │   └── audit.ts ✏️
    │       ├── auth/
    │       │   └── access.test.ts ✏️
    │       ├── reference/
    │       │   ├── school-years.ts ✏️
    │       │   ├── schools.ts ✏️
    │       │   ├── guardians.ts ✅
    │       │   └── mandates.ts ✅
    │       ├── retention/
    │       │   ├── retention.ts ✏️
    │       │   └── retention.test.ts ✏️
    │       └── routes/
    │           ├── audit-log.ts ✏️
    │           ├── guardians.ts ✅
    │           ├── guardians.test.ts ✅
    │           ├── mandates.ts ✅
    │           └── mandates.test.ts ✅
    └── frontend/
        └── src/
            └── lib/
                └── labels.ts ✏️
```

## Test Scope

| Scenario   | Action | Observable outcome | Actor |
| ---------- | ------ | ------------------ | ----- |
| Setup      | Two years, one school, three guardians | Reference data ready | system |
| Happy path | Give a guardian the presidency, then move it below another mandate | The list of the year follows the new order | api |
| Happy path | Renew the mandates of a year into the next one | Same people and functions, consent to be asked again | api |
| Edge case  | Renew a second time | Nothing is duplicated | api |
| Edge case  | Renew a year holding an ended mandate, and one whose person was deleted | Neither is carried over | api |
| Edge case  | Two renewals at the same time | One set of mandates | api |
| Edge case  | Delete a guardian who holds a mandate | The mandate remains, without name, notes or function address | api |
| Edge case  | Read the audit log of a guardian, signed in, then with an `audit:read` token | The name for the administrator, none for the token | api |
| Edge case  | Delete a year or a school that has mandates | 409, nothing deleted | api |
| Edge case  | Move the clock 3 years after the end of the last mandated year | The guardian is gone, the function remains | system |
| Teardown   | Truncate the test tables | Empty tables | system |

## Tasks to do

### `1)` Store the people

> Only what a mandate needs.

1. Add `Guardian`: first name, last name, optional e-mail address, not unique since two parents may share one.
2. Add the routes under `/api/guardians`, for administrators until phase 4; reading one gives everything stored about the person, mandates included.
3. Deleting a guardian, by hand or by the purge, also clears the notes and the function address of their mandates.
4. Delete a guardian 3 years after the end of their last mandated year, or after their creation without any; write this period in the model, until lot 5 counts from memberships.

### `2)` Store the mandates

> Who does what, for one year.

1. Add `Mandate`: year, guardian (cleared when the person is deleted), function, body (bureau or board), school, function e-mail, date of display consent, position, end, internal notes.
2. Functions: president, secretary and deputy, treasurer and deputy, vice-presidents for high school, middle school and primary schools, webmaster, communication, technical commission, menu commission, member of the board.
3. Accept a school on a vice-presidency only, and refuse the same function twice for one person, year and school.
4. Define once what « in force » means, not ended, for the renewal here and the right in phase 4; write the end in the model.

### `3)` Manage them

> The gestures of the validated mock-up.

1. Add the routes under `/api/mandates`: list of a year, create, change, move up or down within the body, end, delete.
2. Renew one year into another: every mandate in force with a person, without its consent, notes or end.
3. Run these writes one at a time, as for accounts, so that order and renewal stay exact.
4. Give no scope to guardians and mandates: they will carry rights. Record each write without names, and hide guardians' names from tokens in the audit log.

## Test acceptance criteria

| Task | Acceptance criteria |
| ---- | ------------------- |
| 1 | The purge and a manual deletion both leave the functions in the archive; no audit line holds a name or an address |
| 2 | A school on a presidency and a duplicate function are refused |
| 3 | Renewing twice, even at the same time, gives one set of mandates, none with consent; a token with every scope gets 403 |
