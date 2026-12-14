---
status: pending
---

# Instruction: Redirections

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
    │   │   └── migrations/<date>_redirects/ ✅
    │   └── src/
    │       ├── app.ts ✏️
    │       ├── auth/access.test.ts ✏️
    │       ├── content/
    │       │   ├── public.ts ✏️
    │       │   ├── redirects.ts ✅
    │       │   └── redirects.test.ts ✅
    │       ├── routes/
    │       │   ├── public.ts ✏️
    │       │   ├── redirects.ts ✅
    │       │   └── redirects.test.ts ✅
    │       └── seed/demo.ts ✏️
    └── frontend/
        ├── e2e/
        │   ├── accessibility.spec.ts ✏️
        │   └── redirects.spec.ts ✅
        └── src/
            ├── app/admin/redirections/ ✅
            │   ├── page.tsx ✅
            │   ├── RedirectForm.tsx ✅
            │   ├── actions.ts ✅
            │   ├── nouvelle/page.tsx ✅
            │   └── [id]/page.tsx ✅
            ├── components/admin/
            │   ├── Notice.tsx ✏️
            │   └── screens.ts ✏️
            ├── lib/
            │   ├── access.ts ✏️
            │   ├── api-types.ts ✏️
            │   ├── labels.ts ✏️
            │   └── redirects.ts ✅
            └── proxy.ts ✏️
```

## Test Scope

| Scenario | Action | Observable outcome | Actor |
| -------- | ------ | ------------------ | ----- |
| Setup | A redirect `/lassociation/lequipe-alpe/` → `/association/equipe`, and a temporary one | Listed in « Redirections » | api |
| Happy path | Open `/lassociation/lequipe-alpe/`, `/LASSOCIATION/lequipe-alpe` and `/lassociation/lequipe-alpe/?utm=x` | 301 to `/association/equipe`, then the team page | browser |
| Happy path | Open the temporary one | 302 to its target | browser |
| Happy path | An administrator adds, edits and deletes a redirect, without JavaScript too | The address answers, then no longer, within the refresh of the list | browser |
| Happy path | A token with `content:write`, of an administrator, writes 200 redirects in one call | All created, one audit line | api |
| Edge case | A source `/`, or under `/api`, `/_next` or `/admin`, or a target that is itself a source | 400, named in the form | api |
| Edge case | Two redirects with the same source | 409 | api |
| Edge case | A target outside the site in `http://` | 400 | api |
| Edge case | The API is down when the list is refreshed | Pages still render; the last list known keeps answering | system |
| Edge case | An editor or a reader opens « Redirections » | Refused | browser |
| Teardown | Delete the redirects the test made | The list as before | api |

## Wireframe

```txt
┌──────────────────────────────────────────────────────────┐
│ (1) Admin header · menu « Technique »                    │
├──────────────────────────────────────────────────────────┤
│ (2) Title « Redirections » · [Ajouter une redirection]   │
│ (3) Search [ ancienne adresse ou destination ] [Filtrer] │
│ (4) ┌──────────────────────┬───────────────────┬───────┐ │
│     │ Ancienne adresse     │ Destination       │ Type  │ │
│     ├──────────────────────┼───────────────────┼───────┤ │
│     │ /lassociation/…  (5) │ /association/…    │ 301   │ │
│     └──────────────────────┴───────────────────┴───────┘ │
│ (6) Pagination                                           │
└──────────────────────────────────────────────────────────┘
┌──────────────────────────────────────────────────────────┐
│ (7) Form: Ancienne adresse [      ]                      │
│           Destination      [      ]                      │
│           ( ) Permanente  ( ) Temporaire                 │
│           [Enregistrer]          [Supprimer]             │
└──────────────────────────────────────────────────────────┘
```

1. The administration's header and menu, « Technique » group.
2. The screen's title and the way to add one.
3. Search on either address, as the other lists do.
4. The table of redirects, newest first.
5. The former address links to its form.
6. The shared pagination.
7. The form of one redirect, also used to add one; deleting goes through the shared confirmation step.

## Tasks to do

### `1)` Store and check redirects

> A redirect is one former address, one destination, permanent or temporary.

1. `Redirect` model (source unique once normalised, target, permanent) and its migration.
2. Normalise a source: path only, decoded, lower case, without the final slash; refuse `/` and a source under `/api`, `/_next` or `/admin`, a target that is a source, and an `http://` target outside the site. A redirect wins over a page of the same address.
3. Writes through `writeWithAudit`; demonstration redirects in `seed/demo.ts`.

### `2)` Serve them through the API

> The back-office, the scripts and the proxy read the same list.

1. `/api/redirects`: list with search and pages, read, create (one, or up to 500 in one call), update, delete; access ADMIN, scopes `content:read` and `content:write`.
2. `GET /api/public/redirects`: the whole list, sources and targets only, decided in `content/public.ts` and served from `routes/public.ts` like every public read.
3. Rows in `access.test.ts`.

### `3)` Answer them before any rendering

> The former address gets a real 301.

1. Check with Context7 that the Next.js 16 proxy runs on Node.js and may keep module state; otherwise read the list through the fetch cache.
2. `lib/redirects.ts`: the list in memory, refreshed every `PUBLIC_CACHE_SECONDS`, kept when a refresh fails, normalised as the backend does.
3. `proxy.ts`: on a match, 301 or 302 to the target, with the query string dropped; otherwise as today.

### `4)` Screen « Redirections »

> An administrator corrects a redirect without a script.

1. List, add, edit and delete, without JavaScript too; listed in `screens.ts` and `access.ts`, under « Technique ».
2. Notice codes and the audit label of the new object.

### `5)` Check it

> The behaviour is locked.

1. Backend tests: normalisation, refusals, bulk create, access.
2. `redirects.spec.ts` and the screen in `accessibility.spec.ts`.
3. « Redirection » in `modele-donnees.md`: normalisation, refusals, who writes it.

## Test acceptance criteria

| Task | Acceptance criteria |
| ---- | ------------------- |
| 1 | A source is stored once whatever its case and final slash; a reserved source or a looping target is refused |
| 2 | An administrator's token with `content:write` writes 500 redirects in one call; the public list holds sources and targets only |
| 3 | A former address answers 301 to its target without rendering; pages render when the API is down |
| 4 | An administrator adds, edits and deletes a redirect without JavaScript; an editor cannot open the screen |
| 5 | Backend tests and the browser journeys pass |
