---
objective: "The site serves every former WordPress address by a 301, and tested scripts kept in the repository bring the WordPress content and the NocoDB data into the site through its API, rehearsed (WordPress on dev-j, NocoDB on a local database only), so that the go-live of lot 7 replays them as they are."
status: implemented
---

# Plan: Lot 6, migrations

Source: `docs/architecture.md`, section « Lots », item 6 (WordPress content and NocoDB data, by an AI agent through one-off scripts or the MCP server, not by an import feature of the product; the 301 redirects of the former addresses are a feature of the site), with `docs/site-actuel.md`, `docs/modele-donnees-existant.md`, « Redirection » and « Source pour la reprise du WordPress » of `docs/modele-donnees.md`, « Redirections » of `docs/arborescence-ecrans.md`, and « 301 redirects from every WordPress address (lot 6) » of `docs/objectifs-techniques.md`. Settled by Julien on 13 December 2026: the real NocoDB data is rehearsed on a local database only, never on dev-j, which receives the public WordPress content only; the final run of both is part of the go-live (lot 7); a new `media:write` scope lets a token send files to the media library; the scripts live in the repository, in `reprises/`, tested on invented extracts and never deployed; they read the sources with a read-only NocoDB token and a WordPress application password kept in a git-ignored `reprises/.env`, and print counts only.

## Phases

| #   | Phase | File | Depends on |
| --- | ----- | ---- | ---------- |
| 1   | Redirections | [`phase-1.md`](./phase-1.md) | none |
| 2   | API openings for the migration | [`phase-2.md`](./phase-2.md) | none |
| 3   | Migration toolkit | [`phase-3.md`](./phase-3.md) | 2 |
| 4   | WordPress content | [`phase-4.md`](./phase-4.md) | 1, 3 |
| 5   | NocoDB data | [`phase-5.md`](./phase-5.md) | 3, 4 |
| 6   | Handover | [`phase-6.md`](./phase-6.md) | 5 |

## External sources

| URL | What it settled |
| --- | --------------- |
| https://alpe-plaisance.org/wp-json/ | Read on 13 December 2026, public GETs only: 25 pages, 105 posts under `/yyyy/mm/dd/slug/`, 28 categories under `/category/…/`, 20 tags under `/tag/`, 185 files under `/wp-content/uploads/yyyy/mm/` (JPEG, PNG, WebP, PDF, and some XLSX, CSV, ZIP, MP4), about 32 events under `/event/<slug>/` with 4 venues under `/lieu/` and 2 organizers, 12 schools under `/etablissement/<slug>/`, the `elu` and `adhesion-v1` types; `wp/v2` reads without a token, `cpt/v1` lists its routes without one; authentication by application password |
| https://alpe-plaisance.org/sitemap_index.xml | The eight Yoast sitemaps whose addresses the redirects must cover: posts, pages, events, schools, elected by school, categories, tags, event categories |

## Impact

| Category | Verdict and evidence | Handled in |
| -------- | -------------------- | ---------- |
| runtime: WordPress | Observed: the public REST API answers without a token. Observed on 15 December 2026: the details of schools (direction, address, hours, headcount) are on their public pages, no password is needed | 4 |
| runtime: NocoDB | Unverified: a read-only token for the ALPE base, created by Julien; the tables are those of `modele-donnees-existant.md` | 5 |
| runtime: rate limit | Observed: 100 calls a minute per address (`config.ts` `RATE_LIMIT_MAX`, global in `app.ts`), every route; neither Compose file passes it today. Phase 2 passes it, so that a run raises it for its duration; the toolkit backs off on 429 | 2, 3, 6 |
| runtime: scheduled jobs | Observed (`index.ts`, `management/merge.ts`, `retention/retention.ts`): the daily duplicates job merges strong groups at once, retention deletes what is past its period, and the weekly reconciliation recreates the current year's HelloAsso orders it cannot find by reference. A migration runs with the jobs paused and imports HelloAsso references | 2, 5, 6 |
| runtime: local rehearsal | Observed: `docker-compose.local.yml` holds one database, `alpe`, which `src/backend/.env` fills with demonstration data. The rehearsal uses a database of its own, `alpe_reprise`, migrated without demonstration data, with the first administrator of `seed/first-admin.ts` signing in through the local Mailpit; only that database is dropped | 3 |
| runtime: HelloAsso | Observed: the reconciliation is skipped without credentials (`helloasso/reconciliation.ts`). Matching by reference is tested against the fake API of lot 5; the local rehearsal never calls HelloAsso | 2 |
| regression: API | Medium, observed: media, guardians, mandates and events change who they accept; `access.test.ts` locks which routes refuse tokens, and the route tests of guardians, mandates and events their rules; the new scopes leave every other token refused | 2 |
| regression: every page | Medium, observed: `proxy.ts` runs before every page; a redirect lookup must neither slow a page nor fail it when the API is down. `site.spec.ts`, `public-pages.spec.ts` and the performance run cover the pages | 1 |
| architecture | The frontend's proxy answers redirects from a list it keeps in memory; a scope reserved to migrations unlocks historical fields on existing routes instead of an import feature; a third package, `reprises/`, sits beside the two apps, outside both images (the Compose build contexts are `src/frontend` and `src/backend`) | 1, 2, 3 |
| documentation | `modele-donnees.md` (redirection, historical fields, dismissed pair), `architecture.md` (scopes `media:write` and `import:write`, migrations, « État actuel »), `deploiement.md` (go-live runbook: jobs paused, rate limit, tokens, order of the runs), `objectifs-techniques.md` (the exception for internal events), `arborescence-ecrans.md` (« Infos têtes de listes » settled), `aidd_docs/memory` (codebase map, testing, coding assertions) | 1 to 6 |

## Rules

| Rule | Why it applies |
| ---- | -------------- |
| No import feature in the product: scripts and the MCP server go through the API with a token | `architecture.md` « Lots », item 6 |
| Every route declares its schemas, `config.access`, and a scope only when a program may call it; never a scope on a route that manages tokens or sign-ins | New routes for redirects and dismissed pairs, scopes opened on media, guardians and mandates |
| Writes go through `writeWithAudit`; audit lines hold identifiers, never a name, an address or a phone | Every write of the migration is logged with the token as author |
| Collect no personal data without a declared purpose and a retention period | The scripts skip what retention would delete: families, candidates, requests and gaps past their period |
| Never log secrets or personal data | The scripts print counts and source identifiers, never a name, an address or a phone; tokens stay in `.env.reprises` |
| Every security and business rule gets a test on the observable result | Redirect lookup, scope checks, historical fields, mappings of the scripts |
| Forms work without JavaScript; every admin page calls `requireAccess` and is listed in `screens.ts` | The « Redirections » screen |
| No third-party request from a visitor's browser | Images and files of the WordPress are copied into the media library, never linked |
| Commit, push and open pull requests per phase; merge, tag, create tokens on dev-j and run against a source only when Julien agrees | Each delivery, each run |

## Decisions

| Decision | Why |
| -------- | --- |
| Redirects are exact addresses, matched without the query string, case and final slash; the frontend's proxy keeps the whole list in memory, refreshed every 5 minutes, and answers 301 (or 302 for a temporary one) before any rendering | A real 301 that Next.js pages cannot give (`permanentRedirect` is a 308), no API call per page, and a page still served when the API is down |
| A new scope `import:write`, for a token of an administrator, unlocks on existing routes what only a migration may set: the origin, HelloAsso reference, status and payment date of a membership, an internal event, a dismissed pair; it skips the double-membership mail. Without it, those fields are refused | Historical records without an import feature, and nothing a bureau member can forge from the back-office |
| `media:write` opens the upload and the description of a file (settled by Julien); `reference:write` opens guardians without a family; mandates open to `import:write` only | A mandate gives rights (`routes/mandates.ts`: « which no token can hand out »): only an administrator's migration token, revoked after the run, may write them |
| The scheduled jobs pause with `JOBS_ENABLED=false`, and `RATE_LIMIT_MAX` is raised, for the duration of a migration | A strong pair marked « Ne pas fusionner » in NocoDB would be merged before its dismissal is written |
| The scripts upsert by natural key (slug, HelloAsso label, HelloAsso reference, WhatsApp id) and keep a git-ignored journal of source ids to site ids, so that a run stopped halfway resumes and a second run changes nothing | The go-live replays them; dev-j already holds demonstration contents with some of the same slugs |
| The WordPress is the source of the public content and of the schools' details; NocoDB of everything about people, years, lists and channels. The WordPress « Élus » feed redirects only; the team comes from the NocoDB mandates | One source per fact; the lists of NocoDB are the managed ones |
| A news item whose image has no alternative text stays a draft, listed in the report for an editor | Publishing is refused without it, and an invented text would mislead a screen reader |
| Files the media library refuses (XLSX, CSV, ZIP, MP4) and files no content uses are not copied; the report lists them | Minimisation, and the closed list of file types of lot 3 |
