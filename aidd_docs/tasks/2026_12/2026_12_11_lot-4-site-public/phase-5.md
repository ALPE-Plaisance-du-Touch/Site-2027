---
status: done
---

# Instruction: News, agenda and iCalendar

## Architecture projection

> Tree of the final files from the project root, each folder ending in `/`. ✅ create · ✏️ modify · ❌ delete

```txt
.
└── src/
    ├── backend/
    │   └── src/
    │       ├── content/
    │       │   ├── icalendar.ts ✅
    │       │   └── icalendar.test.ts ✅
    │       └── routes/
    │           ├── public.ts ✏️
    │           └── public.test.ts ✏️
    └── frontend/
        ├── e2e/
        │   ├── accessibility.spec.ts ✏️
        │   └── public-pages.spec.ts ✏️
        └── src/
            └── app/
                └── (site)/
                    ├── actualites/ ✅
                    │   ├── page.tsx ✅
                    │   └── [slug]/ ✅
                    │       └── page.tsx ✅
                    └── agenda/ ✅
                        ├── page.tsx ✅
                        └── [slug]/ ✅
                            └── page.tsx ✅
```

## Test Scope

| Scenario   | Action | Observable outcome | Actor |
| ---------- | ------ | ------------------ | ----- |
| Setup      | Demonstration news over two years and events past and upcoming, public and internal | Ready | browser |
| Happy path | Open `/actualites`, filter by action, then by school, open an article | Cards newest first with pagination; the article's categories, date, cover image and content | browser |
| Happy path | Open `/agenda`, then « Passés », open an event | Upcoming events soonest first, grouped by month; the event's dates, place, status note, external link and description | browser |
| Happy path | Download `/api/public/agenda.ics` and an event's `/api/public/events/<slug>/ics` | Valid iCalendar with the public upcoming events, all-day events as dates, others as UTC instants | api |
| Edge case  | A scheduled article, an internal event | Absent from the lists, the feed and their addresses | api |
| Edge case  | Text with commas, semicolons and long lines | Escaped and folded as RFC 5545 asks | api |
| Teardown   | None: these tests only read | Demonstration content as before | browser |

## Wireframe

```txt
┌──────────────────────────────────────────────────────────────────────┐
│ (1) Agenda ~~~~                          [S'abonner à l'agenda]      │
├──────────────────────────────────────────────────────────────────────┤
│ (2) À venir | Passés          Action [▾]  [Filtrer]                  │
├──────────────────────────────────────────────────────────────────────┤
│ (3) Mars 2027                                                        │
│     [27-28 mars] Bourse aux vêtements · Espace Monestié · Dépôts …   │
│     [14 mars 20:00] Assemblée générale · Salle …                     │
│ (4) Événements 1 à 10 sur 14              [Précédents] [Suivants]    │
└──────────────────────────────────────────────────────────────────────┘
┌──────────────────────────────────────────────────────────────────────┐
│ (5) Actualités ~~~~      Action [▾]  Établissement [▾]  [Filtrer]     │
│ (6) [carte] [carte] [carte]                                          │
│     [carte] [carte] [carte]                                          │
│ (7) Actualités 1 à 9 sur 24              [Précédentes] [Suivantes]   │
└──────────────────────────────────────────────────────────────────────┘
```

1. Agenda hero with the subscription link to the feed.
2. Period tabs and action filter, kept in the address, plain links and forms.
3. Events grouped by month, each an event card with date, title, place and status note.
4. Pagination.
5. News hero with its filters.
6. News cards: cover image, categories, title, two lines.
7. Pagination.

## Tasks to do

### `1)` News

> Mock-up 5.

1. List filtered by action and by school, with pagination; article page with categories, schools, date, cover image and content.

### `2)` Agenda

> Mock-up 6, a chronological list only.

1. Upcoming and past lists grouped by month, action filter; event page with dates in words, place, status note, external link and description.

### `3)` iCalendar

> Subscribe once, stay up to date.

1. Backend: `GET /api/public/agenda.ics` and `GET /api/public/events/:slug/ics`, public events only, with RFC 5545 escaping and folding, and their tests.
2. Links « S'abonner à l'agenda » and « Ajouter à mon agenda », to those addresses on our origin through the existing `/api` rewrite.

## Test acceptance criteria

| Task | Acceptance criteria |
| ---- | ------------------- |
| 1 | Published news only, filtered and paginated as in mock-up 5 |
| 2 | An event leaves « À venir » by itself once over, internal events never show |
| 3 | The feed opens in a calendar application and holds the public upcoming events only |

- The filters only pass known actions and schools to the API; any other value shows the whole list, as if unset.
- The feed holds the public events not over yet, 500 at most; « Ajouter à mon agenda » gives one event, past ones included. Both are cached 5 minutes, like the site's reads.
- The news and agenda templates join `lighthouserc.json` with the others in phase 7.
