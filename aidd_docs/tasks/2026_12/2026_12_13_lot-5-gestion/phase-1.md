---
status: implemented
---

# Instruction: Families, guardians and children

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
    │   │   └── migrations/<date>_families/ ✅
    │   └── src/
    │       ├── app.ts ✏️
    │       ├── audit/audit.ts ✏️
    │       ├── auth/
    │       │   ├── access.ts ✏️
    │       │   ├── access.test.ts ✏️
    │       │   └── session.ts ✏️
    │       ├── management/ ✅
    │       │   ├── normalize.ts ✅
    │       │   ├── normalize.test.ts ✅
    │       │   └── families.ts ✅
    │       ├── reference/guardians.ts ✏️
    │       ├── routes/
    │       │   ├── families.ts ✅
    │       │   ├── families.test.ts ✅
    │       │   ├── guardians.ts ✏️
    │       │   └── guardians.test.ts ✏️
    │       └── seed/demo.ts ✏️
    └── frontend/
        ├── e2e/
        │   ├── accessibility.spec.ts ✏️
        │   └── families.spec.ts ✅
        ├── playwright.config.ts ✏️
        └── src/
            ├── app/admin/familles/ ✅
            │   ├── page.tsx ✅
            │   ├── nouvelle/page.tsx ✅
            │   ├── [id]/page.tsx ✅
            │   ├── FamilyForm.tsx ✅
            │   ├── actions.ts ✅
            │   └── read.ts ✅
            ├── components/admin/screens.ts ✏️
            └── lib/
                ├── access.ts ✏️
                ├── api-types.ts ✏️
                └── labels.ts ✏️
```

## Test Scope

| Scenario   | Action | Observable outcome | Actor |
| ---------- | ------ | ------------------ | ----- |
| Setup      | Demonstration families with one or two parents and children, the treasurer's mandate of the year | Ready | api |
| Happy path | The treasurer searches a family by a parent's name, e-mail or phone, opens it, adds a child with its school and level | The family record shows both parents and the child; the log names the change without its values | browser |
| Happy path | A phone typed « 06 12 34 56 78 » | Stored and shown as +33 6 12 34 56 78, found again from « 0033612345678 » | api |
| Edge case  | A third parent, a child at « Autre » without a typed school, a phone of 6 digits | Refused, each next to its field | browser |
| Edge case  | A reader, an editor, a member of the bureau | Refused, refused, allowed | api |
| Edge case  | A guardian holding a mandate is attached to a family | The mandate stays on the same person | api |
| Teardown   | Delete the families the tests created | Demonstration data as before | browser |

## Wireframe

```txt
┌──────────────────────────────────────────────────────────────────────┐
│ (1) Familles          [Rechercher : nom, e-mail, téléphone] [Filtrer] │
│     [Nouvelle famille]                                                │
├──────────────────────────────────────────────────────────────────────┤
│ (2) Famille Martin · Camille et Dominique · 2 enfants · Adhérente     │
│     Famille Durand · Alex · 1 enfant · À renouveler                   │
│ (3) Familles 1 à 20 sur 172                  [Précédentes][Suivantes] │
└──────────────────────────────────────────────────────────────────────┘
┌──────────────────────────────────────────────────────────────────────┐
│ (4) Famille Martin                                      [Modifier]    │
├───────────────────────────────────┬──────────────────────────────────┤
│ (5) Parent 1 : nom, e-mail, tél., │ (6) Enfants : rang, établissement │
│     métier, suivi forum           │     ou saisie libre, niveau       │
│     Parent 2 : …                  │     [Ajouter un enfant]           │
├───────────────────────────────────┴──────────────────────────────────┤
│ (7) Notes internes                                                    │
└──────────────────────────────────────────────────────────────────────┘
```

1. Search across parents' names, e-mails and phones, kept in the address.
2. One line per family: name, parents, children, member quality (phase 2 fills it).
3. Pagination.
4. Family record, mock-up 18.
5. Parents, two at most, each the guardian of lot 2 with its new fields.
6. Children without identity: rank, school or free text, level.
7. Internal notes, never shown to the family.

## Tasks to do

### `1)` Model

> One family, two guardians at most, its children.

1. `Family` (name, notes), `Child` (rank, school or free text, optional level); the guardian gains family, rank, normalised phone, occupation, careers forum follow-up, channel invitation date.
2. `normalize.ts`: one implementation of `norm`, `low`, `fold` and the phone key of `regles-metier-workflows.md`, used by every later phase.

### `2)` Rights

> The treasury opens families and memberships.

1. A `TREASURY` grant derived from a treasurer or deputy treasurer mandate of the year, beside `BUREAU`, in the API and the frontend; the session says it.

### `3)` API and screens

> Mock-up 18.

1. `/api/families`: search, read, create, update, delete, children; guardians attached or detached; scope `management:read`, `management:write` for programs.
2. « Familles » under « Gestion »: list with search, record with its computed retention date (three years after the end of the last year joined, or after its creation without any membership), forms without JavaScript; demonstration families.

## Test acceptance criteria

| Task | Acceptance criteria |
| ---- | ------------------- |
| 1 | A family holds two guardians at most; phones are stored normalised and matched whatever their writing |
| 2 | A treasurer of the year opens families, a treasurer of last year does not |
| 3 | A family is found, created and changed from the screen with and without JavaScript, and every write is in the log without a value |
