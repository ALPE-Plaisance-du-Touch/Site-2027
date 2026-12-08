---
status: pending
---

# Instruction: Schools API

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
    │       │   └── schools.ts ✅
    │       └── routes/
    │           ├── audit-log.ts ✏️
    │           ├── schools.ts ✅
    │           └── schools.test.ts ✅
    └── frontend/
        └── src/
            └── lib/
                └── labels.ts ✏️
```

## Test Scope

| Scenario   | Action | Observable outcome | Actor |
| ---------- | ------ | ------------------ | ----- |
| Setup      | An editor and an administrator | Callers ready | system |
| Happy path | An editor creates a primary school attached to a middle school | 201, and both appear in the list | api |
| Happy path | Filter on nursery schools, then on elementary schools | The primary school is in both lists | api |
| Edge case  | Attach a middle school to a nursery school, or a school to itself | 409, nothing written | api |
| Edge case  | Turn a middle school that has attached schools into a nursery school | 409, nothing written | api |
| Edge case  | Reuse an address or a HelloAsso label | 409 that says which one | api |
| Edge case  | Give `javascript:alert(1)` as the website | 400 | api |
| Edge case  | Delete a school that another one is attached to | 409, nothing deleted | api |
| Teardown   | Truncate the test tables | Empty tables | system |

## Tasks to do

### `1)` Store the schools

> One record for the public page, the children, the mandates and the lists.

1. Add `School`: short and full names, address of the page (slug, unique), type, town, active, attached to, HelloAsso label (unique, optional).
2. Add the public details, all optional: postal address, phone, e-mail, website, head, hours, size.
3. Leave the photo and the additional information to lot 3.

### `2)` Keep them consistent

> A wrong attachment or address is refused, not repaired later.

1. Attach a nursery, elementary or primary school to a middle school, and a middle school to a high school, nothing else; check it again when a type changes.
2. Accept `http` and `https` websites only.
3. Refuse to delete a school that something refers to: it is made inactive instead.

### `3)` Expose them

> Editors maintain the schools.

1. Add the routes under `/api/schools` for editors, with search, type, state and pages, and the two `reference` scopes.
2. Record each write; leave the value of the head's name out of the log.
3. Add to the model the purpose and retention of the head's name: shown to parents, replaced or erased with the record.

## Test acceptance criteria

| Task | Acceptance criteria |
| ---- | ------------------- |
| 1 | A school created with names, type and town alone is valid and reads back identical |
| 2 | Every refusal of the test scope leaves the database unchanged |
| 3 | A reader gets 403; changing the head leaves a line that names nobody |
