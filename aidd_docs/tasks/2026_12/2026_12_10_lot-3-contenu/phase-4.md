---
status: pending
---

# Instruction: News, places and events API

## Architecture projection

> Tree of the final files from the project root, each folder ending in `/`. ✅ create · ✏️ modify · ❌ delete

```txt
.
├── docs/
│   └── modele-donnees.md ✏️
└── src/
    └── backend/
        ├── prisma/
        │   ├── schema.prisma ✏️
        │   └── migrations/
        │       └── <timestamp>_news_events/ ✅
        └── src/
            ├── app.ts ✏️
            ├── audit/
            │   └── audit.ts ✏️
            ├── auth/
            │   └── access.test.ts ✏️
            ├── content/
            │   ├── news.ts ✅
            │   ├── events.ts ✅
            │   └── events.test.ts ✅
            ├── routes/
            │   ├── news.ts ✅
            │   ├── news.test.ts ✅
            │   ├── places.ts ✅
            │   ├── places.test.ts ✅
            │   ├── events.ts ✅
            │   └── events.test.ts ✅
            └── seed/
                └── demo.ts ✏️
```

## Test Scope

| Scenario   | Action | Observable outcome | Actor |
| ---------- | ------ | ------------------ | ----- |
| Setup      | An editor session, two actions, two schools, a file | Ready | api |
| Happy path | Create a news item with lead, cover image, two actions and two schools, then publish it | Listed under « Publiées » with its categories and schools | api |
| Happy path | Filter news by state, action and title | Only the matching items, with the counts of mock-up 13 | api |
| Happy path | Create a place, then a public event there on two days, and an internal meeting | Both listed as upcoming, each with its school year derived from its date | api |
| Edge case  | An end before the start; an all-day event with hours | 400 naming the field | api |
| Edge case  | A past event | Left out of « upcoming », kept in « past » | api |
| Edge case  | List the upcoming events of one action | Only its events, the source of « Prochains rendez-vous » in lot 4 | api |
| Edge case  | Delete a place used by an event | 409 « place_in_use » | api |
| Edge case  | A token with `content:read` lists events | Public events only, never internal ones | api |
| Teardown   | `resetDatabase` between tests | Baseline | system |

## Tasks to do

### `1)` News

> Articles classed by action and by school.

1. Model: title, address, lead, rich content, cover image, actions (several), schools (several), publication fields of phase 3.
2. Routes under `/api/news`: list with counts by state, filters (state, action, title) and pagination; read, create, update, publish, unpublish, delete.

### `2)` Places

> Reused from one event to the next.

1. Model: name, postal address; routes under `/api/places`: list, create, update, delete when unused.

### `3)` Events

> One notion for the public agenda and the internal meetings.

1. Model: title, address, start, end, all day, type (general meeting, meeting, careers forum, clothes sale, other), place, action, rich description, image, visibility (public or internal), status note, external link, publication fields.
2. Routes under `/api/events`: upcoming and past lists, filtered by action and visibility, read, create, update, publish, unpublish, delete. School year derived from the start date, in Paris time.
3. Tokens and their scopes see public events only; audit object types `NEWS`, `PLACE` and `EVENT`.
4. Demonstration data: six news items over two years, three places, upcoming and past events of both visibilities; `modele-donnees.md` notes the event types and date rules.

## Test acceptance criteria

| Task | Acceptance criteria |
| ---- | ------------------- |
| 1 | News are filtered and counted by state, action and title, with their actions and schools |
| 2 | A place in use cannot be deleted |
| 3 | Dates are checked, past events leave « upcoming » by themselves, and internal events never reach a token |
