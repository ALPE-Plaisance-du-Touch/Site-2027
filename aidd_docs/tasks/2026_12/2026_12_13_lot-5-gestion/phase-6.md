---
status: done
---

# Instruction: Elections and heads of list

## Architecture projection

> Tree of the final files from the project root, each folder ending in `/`. ✅ create · ✏️ modify · ❌ delete

```txt
.
├── docs/
│   ├── arborescence-ecrans.md ✏️
│   └── modele-donnees.md ✏️
└── src/
    ├── backend/
    │   ├── prisma/
    │   │   ├── schema.prisma ✏️
    │   │   └── migrations/<date>_elections/ ✅
    │   └── src/
    │       ├── app.ts ✏️
    │       ├── auth/
    │       │   ├── access.ts ✏️
    │       │   ├── access.test.ts ✏️
    │       │   └── session.ts ✏️
    │       ├── contact/messages.ts ✏️
    │       ├── content/public.ts ✏️
    │       ├── management/elections.ts ✅
    │       ├── routes/
    │       │   ├── elections.ts ✅
    │       │   ├── elections.test.ts ✅
    │       │   ├── contact.ts ✏️
    │       │   ├── contact.test.ts ✏️
    │       │   ├── public.ts ✏️
    │       │   └── public.test.ts ✏️
    │       └── seed/demo.ts ✏️
    └── frontend/
        ├── e2e/
        │   ├── accessibility.spec.ts ✏️
        │   └── elections.spec.ts ✅
        ├── playwright.config.ts ✏️
        └── src/
            ├── app/
            │   ├── (site)/etablissements/[slug]/page.tsx ✏️
            │   └── admin/
            │       ├── elections/ ✅
            │       │   ├── page.tsx ✅
            │       │   ├── [id]/page.tsx ✅
            │       │   ├── ListForm.tsx ✅
            │       │   └── actions.ts ✅
            │       ├── messages/page.tsx ✏️
            │       ├── etablissements/[id]/page.tsx ✏️
            │       └── relances/page.tsx ✏️
            ├── components/admin/screens.ts ✏️
            └── lib/
                ├── access.ts ✏️
                ├── api-types.ts ✏️
                ├── labels.ts ✏️
                └── public-types.ts ✏️
```

## Test Scope

| Scenario   | Action | Observable outcome | Actor |
| ---------- | ------ | ------------------ | ----- |
| Setup      | Demonstration lists of the year with candidates, one head of list linked to an account | Ready | api |
| Happy path | The bureau enters a school's results and candidates, publishes « tête de liste », names as « Camille M. » | The school's public page shows « Camille M. », tête de liste, and nobody else | browser |
| Happy path | A visitor writes about that school | The message goes to the list's addresses, the general one in copy | api |
| Happy path | The head of list signs in | Sees the school record, its list and the messages about it; edits the list; nothing else of management | browser |
| Edge case  | Publication « rien » | No representative on the public page | browser |
| Edge case  | A candidate whose family has not paid this year | « À relancer » on the list and in « Relances » | browser |
| Edge case  | A head of list of last year | No right left | api |
| Teardown   | Delete the lists the tests created | Demonstration data as before | browser |

## Wireframe

```txt
┌──────────────────────────────────────────────────────────────────────┐
│ (1) Élections 2026-2027 · École Daudet                                │
├───────────────────────────────────┬──────────────────────────────────┤
│ (2) Résultats : inscrits, votants,│ (3) Publication : rien / tête de  │
│     blancs, sièges ALPE, FCPE,    │     liste / liste complète ;      │
│     PEEP, autres ; participation  │     format des noms ; adresses    │
├───────────────────────────────────┴──────────────────────────────────┤
│ (4) Candidats : nom · rôle · élu · cotisation (à jour / à relancer)   │
│     [Ajouter un candidat]                                             │
└──────────────────────────────────────────────────────────────────────┘
```

1. Mock-up 22: one school and one year.
2. Results, with expressed votes and turnout computed.
3. What the public page shows, and where messages go.
4. Candidates, linked to a guardian when known, with their fee status.

## Tasks to do

### `1)` Lists and candidates

> One ALPE list per school and year.

1. `ElectoralList` and `Candidate` with the fields and computed values of `modele-donnees.md`; « Élections » screen; candidates to remind join « Relances ».

### `2)` Public representatives and messages

> What lot 4 left for lot 5.

1. The school's public page shows its representatives as the list chose; messages about a school go to its list's addresses, the general one in copy.

### `3)` Head of list

> A derived profile.

1. A `HEAD_OF_LIST` grant from a head-of-list candidacy of the year: its school's record, its list and candidates, the messages about its school; no other screen.

## Test acceptance criteria

| Task | Acceptance criteria |
| ---- | ------------------- |
| 1 | Expressed votes, turnout and missing seats are computed; a candidate's fee status follows the family's quality |
| 2 | No name shows beyond what the list chose; a school's message reaches its list |
| 3 | A head of list opens only its own school, list and messages, and loses them with the year |

- The head of list reads its school within « Élections » (name, town, link to its public page) rather than in « Établissements », which stays the editors' screen; `arborescence-ecrans.md` says so.
- « Liste complète » shows the head of list and the elected candidates, titular and substitute: a candidate not elected is never shown.
- Only the bureau links a candidate to a person, among the records of the same name; the link survives a merge of duplicates.
- A demonstration account « tete-de-liste@example.org » heads the Alphonse Daudet list; the browser tests sign in with it.
- Writes on a list refresh the public school pages at once.
