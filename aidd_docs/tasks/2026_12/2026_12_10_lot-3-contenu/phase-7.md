---
status: pending
---

# Instruction: News, agenda, dashboard and school pages

## Architecture projection

> Tree of the final files from the project root, each folder ending in `/`. ✅ create · ✏️ modify · ❌ delete

```txt
.
└── src/
    └── frontend/
        ├── playwright.config.ts ✏️
        ├── e2e/
        │   ├── accessibility.spec.ts ✏️
        │   ├── administration.spec.ts ✏️
        │   ├── reference.spec.ts ✏️
        │   └── news-agenda.spec.ts ✅
        └── src/
            ├── app/
            │   └── admin/
            │       ├── page.tsx ✏️
            │       ├── journal/
            │       │   └── page.tsx ✏️
            │       ├── actualites/ ✅
            │       ├── agenda/ ✅
            │       │   └── lieux/ ✅
            │       └── etablissements/
            │           ├── SchoolForm.tsx ✏️
            │           └── actions.ts ✏️
            ├── components/
            │   └── admin/
            │       ├── Notice.tsx ✏️
            │       └── screens.ts ✏️
            └── lib/
                ├── api-types.ts ✏️
                ├── dates.ts ✏️
                └── labels.ts ✏️
```

## Test Scope

| Scenario   | Action | Observable outcome | Actor |
| ---------- | ------ | ------------------ | ----- |
| Setup      | Editor and bureau sessions, demonstration news, events and places | Ready | browser |
| Happy path | Write a news item with lead, two categories, two schools and a cover image; schedule it for tomorrow | Listed under « Publiées » as scheduled, with its categories | browser |
| Happy path | Filter the news by tab, category and title | The rows and counter of mock-up 13 | browser |
| Happy path | Create an event on two days at a new place, public, then an internal meeting | Both in the upcoming agenda with their visibility | browser |
| Happy path | Open the dashboard as an editor | Its drafts in progress and next events, the buttons « Nouvelle actualité » and « Nouvel événement » | browser |
| Happy path | Give a school its photo and additional information | Saved and shown on its record | browser |
| Edge case  | The dashboard as a bureau member, then as a reader with no screen | The parts it may see only; the refusal page for the reader | browser |
| Edge case  | An event ending before it starts | Explained next to the end date | browser |
| Edge case  | Every screen at 320 px, with and without JavaScript | No sideways scroll, no accessibility fault | browser |
| Teardown   | Delete the news, events and places the tests created | Demonstration content as before | browser |

## Wireframe

```txt
┌───────────────┬──────────────────────────────────────────────────────────┐
│ (1) Menu      │ (2) Tableau de bord · Année scolaire 2026-2027           │
│  Contenu      │        [Nouvelle actualité] [Nouvel événement]           │
│   Tableau de  ├─────────────────────────────┬────────────────────────────┤
│   bord        │ (3) Brouillons en cours      │ (4) Prochains événements   │
│   Actualités  │  titre · type · modifié …    │  titre · date · public     │
│   Agenda      │  Toutes les actualités →     │  Tout l'agenda →           │
│   Pages       ├─────────────────────────────┴────────────────────────────┤
│   Actions     │ (5) Écrans de l'account (cards, as today)                │
│   Établ.      │                                                          │
│   Médiath.    │                                                          │
└───────────────┴──────────────────────────────────────────────────────────┘
┌───────────────┬──────────────────────────────────────────────────────────┐
│ (1) Menu      │ (6) Actualités · 24 actualités, dont 2 brouillons        │
│               │                                     [Nouvelle actualité] │
│               │ (7) Toutes | Publiées | Brouillons                       │
│               │     Catégorie [▾]  Rechercher [__________]               │
│               │ (8) Titre | Catégories | État | Publication | Modifiée par│
│               │ (9) Actualités 1 à 6 sur 24     [Précédentes][Suivantes] │
└───────────────┴──────────────────────────────────────────────────────────┘
```

1. Menu: every entry of « Contenu » that this lot delivers, in the order of the mock-up.
2. Dashboard header: school year and the two creation buttons, for editors.
3. Drafts in progress of every kind, with their type and last change.
4. Next events with date and visibility.
5. The screens the account may open, for the parts that the dashboard does not show yet.
6. News list header, mock-up 13.
7. Tabs, category filter and search, kept in the address.
8. Table: the title links to the editor; « — » for a draft's date or a missing category.
9. Pagination. The agenda follows the same list, with « À venir » and « Passés », and its editor adds dates, all day, type, place, visibility, status note and external link to the panel of phase 6.

## Tasks to do

### `1)` News

> Mock-ups 13 and 14 for articles.

1. List with tabs, category filter, search, counts and pagination; editor with lead, categories, schools, cover image, preview and publication.

### `2)` Agenda and places

> Public and internal events in one list.

1. Upcoming and past lists; editor with start, end, all day, type, place (chosen, or created on the way), action, visibility, status note, external link, image and description.
2. Places screen under « Agenda »: list, create, edit, delete when unused.

### `3)` Dashboard and schools

> The home of the administration, and what lot 2 left for schools.

1. `/admin` shows mock-up 12's parts that exist: drafts in progress and next events for editors, then the cards of the other screens of the account.
2. The school form gains its photo, chosen in the library, and its additional information in the editor.

### `4)` Wire them in

> Listed, journaled and tested like every screen.

1. `screens.ts` entries in the mock-up's order; journal links `NEWS`, `EVENT` and `PLACE`; notice codes.
2. `news-agenda.spec.ts` in `playwright.config.ts`; school and dashboard cases in the existing specs; every new page in `accessibility.spec.ts`.

## Test acceptance criteria

| Task | Acceptance criteria |
| ---- | ------------------- |
| 1 | News are filtered, counted, written, scheduled and published as in mock-ups 13 and 14 |
| 2 | Events are dated, placed and published, past ones leave « À venir », a place in use cannot be deleted |
| 3 | Each account sees the dashboard parts it may see; a school shows its photo and information |
| 4 | Only editors and administrators reach the content screens; no accessibility fault, no sideways scroll at 320 px |
