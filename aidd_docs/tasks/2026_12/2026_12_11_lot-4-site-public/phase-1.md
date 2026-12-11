---
status: done
---

# Instruction: Public read API

## Architecture projection

> Tree of the final files from the project root, each folder ending in `/`. ✅ create · ✏️ modify · ❌ delete

```txt
.
├── docs/
│   └── architecture.md ✏️
└── src/
    └── backend/
        └── src/
            ├── app.ts ✏️
            ├── auth/
            │   └── access.test.ts ✏️
            ├── content/
            │   └── public.ts ✅
            └── routes/
                ├── public.ts ✅
                └── public.test.ts ✅
```

## Test Scope

| Scenario   | Action | Observable outcome | Actor |
| ---------- | ------ | ------------------ | ----- |
| Setup      | Published and draft pages, actions and news; public and internal events; a scheduled news item; schools active and inactive; mandates with and without consent; images with alt text | Ready | api |
| Happy path | Read the menu tree, a page by its path, an action with its upcoming events and latest news, a news item, a school with its latest news | Published contents only, each with the files it shows described (alt text, sizes, copies) | api |
| Happy path | List news by action and by school, events upcoming then past | Paginated, newest news first, soonest events first | api |
| Happy path | Read the team of the current year | Bureau and board in their order; a name only with consent, the function alone otherwise | api |
| Happy path | Read what the membership page needs | The year joined (current until 30 June, next from 1 July), its fee and its HelloAsso form | api |
| Edge case  | Ask for a draft, a scheduled item, an internal event or an inactive school | 404, as for an address that does not exist | api |
| Edge case  | Anonymous, with no session nor token | Every route answers; no write route is public | api |
| Teardown   | `resetDatabase` between tests | Baseline | system |

## Tasks to do

### `1)` What the public sees

> One module decides it, for every public route.

1. Filters: published and past their date, public events, active schools, mandates in force with consent; a draft, scheduled or internal item is absent.
2. Each content comes with the library files it shows, described for the page: alt text (or empty when decorative), caption, credit, sizes and copies.

### `2)` Routes under `/api/public/`

> Open to everyone, read only, sized for a page.

1. `GET /pages/tree` (titles and paths of the published tree), `GET /pages?path=` (one page by its full path).
2. `GET /actions`, `GET /actions/:slug` with its next three public events and its latest three news.
3. `GET /news` (filters action and school, pagination), `GET /news/:slug`.
4. `GET /events` (`when` upcoming or past, filter action, pagination), `GET /events/:slug`; `GET /schools` (filter type), `GET /schools/:slug` with its latest news.
5. `GET /team` and `GET /membership`, with the 1 July switch in Paris time; `access: 'public'`, no scope, every route in `access.test.ts`.

### `3)` Documents

> The plan's settled points.

1. `architecture.md`: search after the launch in the list of lots, and the public reads among the decisions.

## Test acceptance criteria

| Task | Acceptance criteria |
| ---- | ------------------- |
| 1 | No draft, scheduled item, internal event or unconsented name ever reaches a public answer |
| 2 | Each public screen of lot 4 can be drawn from one call, anonymously |
| 3 | `architecture.md` no longer lists search in lot 4 |
