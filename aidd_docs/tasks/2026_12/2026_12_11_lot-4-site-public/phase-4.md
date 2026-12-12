---
status: done
---

# Instruction: Pages, actions, schools and team

## Architecture projection

> Tree of the final files from the project root, each folder ending in `/`. ✅ create · ✏️ modify · ❌ delete

```txt
.
└── src/
    └── frontend/
        ├── e2e/
        │   ├── accessibility.spec.ts ✏️
        │   └── public-pages.spec.ts ✅
        ├── playwright.config.ts ✏️
        └── src/
            ├── app/
            │   └── (site)/
            │       ├── [...chemin]/ ✅
            │       │   └── page.tsx ✅
            │       ├── association/
            │       │   └── equipe/ ✅
            │       │       └── page.tsx ✅
            │       ├── actions/ ✅
            │       │   ├── page.tsx ✅
            │       │   └── [slug]/ ✅
            │       │       └── page.tsx ✅
            │       └── etablissements/ ✅
            │           ├── page.tsx ✅
            │           └── [slug]/ ✅
            │               └── page.tsx ✅
            └── components/
                └── site/
                    ├── KeyFigures.tsx ✅
                    ├── PersonBubble.tsx ✅
                    └── SchoolChip.tsx ✅
```

## Test Scope

| Scenario   | Action | Observable outcome | Actor |
| ---------- | ------ | ------------------ | ----- |
| Setup      | Demonstration pages, actions, schools and team | Ready | browser |
| Happy path | Open `/association` and `/association/informations-pratiques` | Title, lead and content rendered by the components of lot 3, breadcrumb to the home page | browser |
| Happy path | Open `/actions`, then `/actions/bourse-aux-vetements` | Cards in order; the action's summary, key figures, page, next events, latest news and « Contacter la commission » | browser |
| Happy path | Open `/etablissements`, filter by type, open a school | Its photo, details, information and latest news; « Contacter l'association » leads to the form with the school chosen | browser |
| Happy path | Open `/association/equipe` | Bureau then board of the year, each with photo or initial; a name only with consent | browser |
| Happy path | Follow each link of the footer | Contact, legal notice, privacy and accessibility pages open, the last three from the demonstration pages | browser |
| Edge case  | A draft page, the draft action, an inactive school | The public « Page introuvable » | browser |
| Edge case  | A page whose content holds every block of the closed list | Rendered without sideways scroll at 320 px | browser |
| Teardown   | None: these tests only read | Demonstration content as before | browser |

## Wireframe

```txt
┌──────────────────────────────────────────────────────────────────────┐
│ (1) Chrome                                                           │
├──────────────────────────────────────────────────────────────────────┤
│ (2) Bourse aux vêtements ~~~~                                        │
│     Résumé                                    [Contacter la commission]│
├──────────────────────────────────────────────────────────────────────┤
│ (3) 1 200 articles vendus │ 40 bénévoles │ 2 éditions par an         │
├──────────────────────────────────────────────────────────────────────┤
│ (4) Page de l'action (contenu riche)                                 │
├───────────────────────────────────┬──────────────────────────────────┤
│ (5) Prochains rendez-vous         │ (6) Dernières actualités         │
│  [carte événement] …              │  [carte actualité] …             │
└───────────────────────────────────┴──────────────────────────────────┘
┌──────────────────────────────────────────────────────────────────────┐
│ (7) L'équipe ~~~~ · Année 2026-2027                                  │
│     Bureau   (◯ photo) Présidence · Prénom Nom   (C) Trésorerie …    │
│     Conseil d'administration  …                                      │
└──────────────────────────────────────────────────────────────────────┘
```

1. Chrome of phase 3.
2. Action hero: name with the swoosh, summary, the contact button pre-filled with the action.
3. Key figures band, four at most.
4. The action's page, rendered as in the preview.
5. Its next public events, with a link to the agenda filtered by the action.
6. Its latest news, with a link to the news filtered by the action.
7. Team, mock-up 9: one bubble per mandate, the photo or the initial of the first name; without consent, the function and its role address.

## Tasks to do

### `1)` Background pages

> Any published page at its path.

1. A catch-all route reads the page by its path; the tree gives the breadcrumb; the team has its own route under `/association`.

### `2)` Actions and schools

> Mock-ups 3 and 4.

1. Action list and action page, with key figures, next events, latest news and the contact button.
2. School list filtered by type, and school page with photo, details, information, latest news and the contact button; representatives wait for lot 5.

### `3)` Team

> Mock-up 9, consent first.

1. Bureau and board of the current year, photo or initial, name only with consent, role address otherwise.

## Test acceptance criteria

| Task | Acceptance criteria |
| ---- | ------------------- |
| 1 | Every published page answers at its path, every other path gives the public 404 |
| 2 | Actions and schools show as in mock-ups 3 and 4, without the parts of lot 5 |
| 3 | No name or photo shows without its mandate's consent |

### Implementation notes

- `/introuvable` is a page of its own, answered with a 404 by `src/proxy.ts`: `notFound()` from any page gives a blank page without JavaScript, even a minimal one (checked again). Every missing content, and every address the catch-all cannot read, is redirected there.
- A school is « Contacter l'association » (`/contact?etablissement=<slug>`) until the lists of lot 5; an action leads to `/contact?action=<slug>`. Phase 6 reads these parameters.
- The board lists the members with consent only: without it, a row would repeat « Membre du conseil d'administration ». The bureau shows every function, with its role address.
- The « every block at 320 px » case is covered by the previews of lot 3, which use the same renderer; no public page holds every block in the demonstration data.
