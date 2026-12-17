---
status: done
---

# Instruction: WordPress content

## Architecture projection

> Tree of the final files from the project root, each folder ending in `/`. ✅ create · ✏️ modify · ❌ delete

```txt
.
├── docs/
│   ├── arborescence-ecrans.md ✏️
│   └── modele-donnees.md ✏️
└── reprises/
    ├── package.json ✏️
    └── src/wordpress/ ✅
        ├── fixtures/ ✅
        ├── read.ts ✅
        ├── content.ts ✅
        ├── content.test.ts ✅
        ├── media.ts ✅
        ├── schools.ts ✅
        ├── schools.test.ts ✅
        ├── pages.ts ✅
        ├── news.ts ✅
        ├── news.test.ts ✅
        ├── events.ts ✅
        ├── events.test.ts ✅
        ├── redirects.ts ✅
        ├── tables.ts ✅
        ├── site-api.ts ✅
        ├── dry-site.ts ✅
        ├── run.ts ✅
        └── run.test.ts ✅
```

- No application password: the school details are on the public page of each school, so nothing is read from `cpt/v1` and the WordPress settings left `reprises/.env`.
- Bodies become the editor's Tiptap JSON rather than Markdown: the same API field and the same check, without escaping, and buttons and documents survive.
- A draft's former address answers a temporary 302 to its list until it is published: a browser would keep a 301.
- No redirect for `/elu/…`: the address is a person's name and the list of redirects is public.
- Run on dev-j on 15 December 2026: 10 schools, 4 places, 5 actions, 3 pages, 105 news, 32 events, 66 files, 1044 redirects; a second run wrote nothing. All 230 sitemap addresses end on a 200 page in one hop at most, 48 of them by a temporary 302.
- Left to the administration: the action « Forum des métiers » stays a draft on dev-j, its demonstration poster having no alternative text; the same want holds back the other drafts. A run after their publication makes their redirects permanent.
- Left to Julien: revoke the token of dev-j, and drop `alpe_reprise` with its journal.

## Test Scope

| Scenario | Action | Observable outcome | Actor |
| -------- | ------ | ------------------ | ----- |
| Setup | Julien has created the WordPress application password and put it in `reprises/.env`; the run checks it reads `cpt/v1` before anything else | Ready, or stopped naming what is missing | cli |
| Setup | Invented extracts of each WordPress answer in `fixtures/`: a classic post with images and a gallery, a block post, a page with a table, an event with a venue, a school with its details | Ready | cli |
| Happy path | Convert the extracts | Markdown the site accepts: headings, lists, links, images from the media library, files as documents; unknown blocks reported, never dropped silently | cli |
| Happy path | Dry run against the real WordPress, read only | Counts per kind, the files refused by type, the news left as drafts for want of alternative text, the pages by destination | cli |
| Happy path | Run on the empty rehearsal database `alpe_reprise`, then a second time | Contents, places, schools' details, files and redirects created; the second run changes nothing | cli |
| Happy path | With Julien's agreement, run on dev-j with tokens made for it | The news, events and actions show on dev-j with their images; sampled former addresses (a post, a page, a category, a school, an event, a file) answer 301 to the right page | browser |
| Edge case | A link to `http://` or to the former site in a body | Rewritten to its new address, or to `https`, or left as text and reported | cli |
| Edge case | A slug the site already holds (dev-j's demonstration actions and schools) | Updated, not duplicated | cli |
| Edge case | A file of a type the media library refuses (XLSX, CSV, ZIP, MP4) | Not copied, listed in the report with the contents that use it | cli |
| Teardown | Revoke the tokens made for dev-j; drop `alpe_reprise` | Only the imported contents stay on dev-j | api |

## Tasks to do

### `1)` Read and convert

> The WordPress bodies become content the site accepts.

1. `read.ts`: pages, posts, categories, media, events, venues and schools from `wp/v2` and `tribe/events/v1`; school details from `cpt/v1` with the application password.
2. `markdown.ts`: HTML to the Markdown of the closed list of blocks (check the converter with Context7 before choosing it); internal links rewritten through the redirect table, images and files through the media journal.

### `2)` Files

> Only what a content shows, in the site's own library.

1. Copy each image and PDF used by an imported content, with its alternative text, caption and credit; skip and report the rest.

### `3)` Contents

> Every content lands where the new site shows it.

1. `schools.ts`: the 12 schools matched to the site's by a mapping table checked into the repository (the two La Rivière and the two Marcel Pagnol become one primary school each); details and photo updated.
2. `pages.ts`: a table of each of the 25 pages to its destination: an action's body (the five actions), a background page (« L'association », « Informations pratiques »), a draft page for « Infos têtes de listes » (Julien decides whether it is published), or a redirect only (home, lists, contact, team, account and membership forms).
3. `news.ts`: the 105 posts with their date of publication, cover, actions and schools from their categories; a post whose image lacks alternative text stays a draft.
4. `events.ts`: the venues as places, matched by name; the events with their dates, type from their category, place, and public visibility.

### `4)` Redirects

> No former address leads nowhere.

1. `redirects.ts`: one redirect per page, post, event, venue, school, elected person of a school, category, tag, event category and file (with its resized copies) to its new address; the lists and feeds to their new list; written in batches through `/api/redirects`.

### `5)` Rehearse

> The run is known before the go-live.

1. Dry run, then a run on `alpe_reprise`, then, with Julien's agreement, on dev-j; check the sampled addresses and pages there.
2. `modele-donnees.md` « Source pour la reprise du WordPress » and `arborescence-ecrans.md` (« Infos têtes de listes ») brought up to date.

## Test acceptance criteria

| Task | Acceptance criteria |
| ---- | ------------------- |
| 1 | Every fixture converts to Markdown the site accepts, its unknown blocks reported |
| 2 | Only files used by a content are copied, with their texts; refused types are listed |
| 3 | On a second run nothing changes; on dev-j the news, events, actions and schools show their imported content |
| 4 | Every address of the eight sitemaps of the WordPress answers 301 on dev-j to a page that answers 200 |
| 5 | The dry run, local run and dev-j run reports are attached to the pull request as counts |
