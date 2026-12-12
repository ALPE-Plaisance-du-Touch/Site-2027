---
status: done
---

# Instruction: Site chrome, components and cached reads

## Architecture projection

> Tree of the final files from the project root, each folder ending in `/`. ✅ create · ✏️ modify · ❌ delete

```txt
.
└── src/
    └── frontend/
        ├── lighthouserc.json ✏️
        ├── e2e/
        │   ├── accessibility.spec.ts ✏️
        │   └── site.spec.ts ✅
        └── src/
            ├── app/
            │   ├── (site)/
            │   │   ├── layout.tsx ✏️
            │   │   └── not-found.tsx ✅
            │   └── admin/
            │       ├── pages/actions.ts ✏️
            │       ├── actions/actions.ts ✏️
            │       ├── actualites/actions.ts ✏️
            │       ├── agenda/actions.ts ✏️
            │       ├── etablissements/actions.ts ✏️
            │       ├── mandats/actions.ts ✏️
            │       └── mediatheque/actions.ts ✏️
            ├── components/
            │   └── site/ ✅
            │       ├── SiteHeader.tsx ✅
            │       ├── PhoneMenu.tsx ✅
            │       ├── SiteFooter.tsx ✅
            │       ├── PageHero.tsx ✅
            │       ├── Breadcrumb.tsx ✅
            │       ├── Card.tsx ✅
            │       ├── EventCard.tsx ✅
            │       ├── NewsCard.tsx ✅
            │       ├── SectionTitle.tsx ✅
            │       ├── StatTile.tsx ✅
            │       ├── Swoosh.tsx ✅
            │       └── Tag.tsx ✅
            └── lib/
                ├── api.ts ✏️
                ├── public-api.ts ✅
                └── public-types.ts ✅
```

## Test Scope

| Scenario   | Action | Observable outcome | Actor |
| ---------- | ------ | ------------------ | ----- |
| Setup      | Demonstration content and settings | Ready | browser |
| Happy path | Open any public address at 1280 and 320 px | Header with the menu of `arborescence-ecrans.md` and the « Adhérer » button, footer with contact, legal links, sign-in and social links | browser |
| Happy path | Open the menu on a phone, with and without JavaScript | It unfolds and folds; every link is reachable by keyboard | browser |
| Happy path | Change a page title in the back-office, then reload the public page | The new title shows at once | browser |
| Edge case  | An address that does not exist | The public « Page introuvable », in the site's chrome, with a 404 | browser |
| Edge case  | The API is down | The error page, never a blank page nor a stack trace | browser |
| Edge case  | Every component at 320 px | No sideways scroll, no accessibility fault, the swoosh once per page | browser |
| Teardown   | The browser test restores the title it changed | Demonstration content as before | browser |

## Wireframe

```txt
┌──────────────────────────────────────────────────────────────────────┐
│ (1) Logo ALPE   L'association  Établissements  Actions  Actualités   │
│                 Agenda                                  [Adhérer]    │
├──────────────────────────────────────────────────────────────────────┤
│ (2) Accueil › L'association › L'équipe                               │
│ (3) Titre de la page ~~~~ (swoosh)                                   │
│     Chapeau                                                          │
├──────────────────────────────────────────────────────────────────────┤
│ (4) Contenu de la page                                               │
├──────────────────────────────────────────────────────────────────────┤
│ (5) Contact · Mentions légales · Confidentialité · Accessibilité ·   │
│     Connexion                       Facebook  Instagram  LinkedIn    │
└──────────────────────────────────────────────────────────────────────┘
┌────────────────────────┐
│ (6) Logo     [Menu ☰]  │
│  ┌──────────────────┐  │
│  │ L'association    │  │
│  │  L'équipe        │  │
│  │ Établissements … │  │
│  │ [Adhérer]        │  │
│  └──────────────────┘  │
└────────────────────────┘
```

1. Header: logo to the home page, the main menu fixed in the code, the « Adhérer » button set apart.
2. Breadcrumb below the home page, as Schema.org will repeat it.
3. Page hero: title with the swoosh, the only one of the page, and the lead.
4. Content area, one column, `max-w-narrow` for text.
5. Footer: the links of `arborescence-ecrans.md` and the social links of the settings, without third-party icons.
6. Phone: a `details` menu, usable without JavaScript, as in the back-office.

## Tasks to do

### `1)` Cached public reads

> Pages render per request; API answers are cached by tag.

1. `readPublic(path, tags)`: `fetch` with `next.tags` and a time limit, no cookie forwarded, a 404 turned into a redirect to the public « introuvable » page.
2. Each content Server Action of the back-office invalidates the tags it changes; the time limit covers writes made by programs.

### `2)` Chrome and components

> Mock-up 2, from the design system.

1. Header, phone menu and footer; breadcrumb and page hero with the swoosh.
2. Card, event card, news card, section title, key figure tile and tag, as Server Components with tokens only.
3. Public 404 and error pages in the chrome; `lighthouserc.json` measures one public template per kind once they exist.

## Test acceptance criteria

| Task | Acceptance criteria |
| ---- | ------------------- |
| 1 | A change made in the back-office shows on the public page at the next load, and the public pages send no cookie to the API |
| 2 | Every public page has the chrome of mock-up 2, works without JavaScript, and passes axe at 320 and 1280 px |

### Implementation notes

- The « introuvable » page is `app/not-found.tsx` in the site's chrome, not `(site)/not-found.tsx`: an address no route answers only reaches the root one. A missing content redirects to `/introuvable`, which no page answers, so it gets the same page with a 404.
- Tags are refreshed in one place, `callAsAccount`, from the address of each successful write, rather than in every screen's actions; an autosave refreshes nothing, since a refresh renders the page again and resets the form. What each public read shows is declared in `lib/public-api.ts`; the time limit is 5 minutes.
- No public template exists yet: `lighthouserc.json` gains one per kind in the phases that build them.
- « Change a page title » becomes « change a network in the settings »: no public page shows a title yet. The settings journey checks it.
- An API down is not covered by a browser test: the backend is shared by all of them. The chrome survives it, the page shows `(site)/error.tsx`.
