---
status: done
---

# Instruction: Search engines and sharing

## Architecture projection

> Tree of the final files from the project root, each folder ending in `/`. ✅ create · ✏️ modify · ❌ delete

```txt
.
├── docs/
│   └── objectifs-techniques.md ✏️
└── src/
    └── frontend/
        ├── lighthouserc.json ✏️
        ├── e2e/
        │   └── seo.spec.ts ✅
        ├── playwright.config.ts ✏️
        └── src/
            ├── app/
            │   ├── sitemap.ts ✅
            │   └── (site)/
            │       ├── page.tsx ✏️
            │       ├── [...chemin]/page.tsx ✏️
            │       ├── association/equipe/page.tsx ✏️
            │       ├── actions/[slug]/page.tsx ✏️
            │       ├── etablissements/[slug]/page.tsx ✏️
            │       ├── actualites/[slug]/page.tsx ✏️
            │       └── agenda/[slug]/page.tsx ✏️
            ├── components/
            │   └── site/
            │       └── JsonLd.tsx ✅
            └── lib/
                └── seo.ts ✅
```

## Test Scope

| Scenario   | Action | Observable outcome | Actor |
| ---------- | ------ | ------------------ | ----- |
| Setup      | Demonstration content | Ready | browser |
| Happy path | Read `/sitemap.xml` | Every published page, action, school, article and public event, with its last change | api |
| Happy path | Open each public template | Unique title and description, canonical address, Open Graph with the share or cover image | browser |
| Happy path | Read the JSON-LD of the home page, an article, an event and a page | `Organization`, `Article`, `Event` and `BreadcrumbList`, valid and nonce-bearing | browser |
| Edge case  | dev-j, without `ALLOW_INDEXING` | `robots.txt` blocks everything and the pages say `noindex` | api |
| Edge case  | Lighthouse on every public template | Within the budgets of `objectifs-techniques.md` | system |
| Teardown   | None: these tests only read | Demonstration content as before | system |

## Tasks to do

### `1)` Metadata

> One title, one description and one image per page.

1. `generateMetadata` for every public template: title, description (SEO description, lead or summary), canonical address, Open Graph image from the library.
2. `sitemap.ts` from the public routes; `robots.ts` unchanged.

### `2)` Structured data

> What search engines read.

1. JSON-LD with the request's nonce: `Organization` on the home page, `Article`, `Event`, `BreadcrumbList`.

### `3)` Measures

> The budgets hold on every template.

1. `lighthouserc.json` collects the home page, a page, an action, a school, the team, the news list, an article, the agenda, an event, the membership and contact pages; `objectifs-techniques.md` records the measures.

## Test acceptance criteria

| Task | Acceptance criteria |
| ---- | ------------------- |
| 1 | Every public page has its own title, description, canonical address and share image, and the sitemap lists them |
| 2 | Each JSON-LD block validates and carries the nonce, without a CSP refusal |
| 3 | Every public template stays within the Lighthouse budgets |

- The sitemap reads `/api/public/sitemap`, a public route added for it: the lists give no date of change. It renders at each request, since the build has no API to read.
- The first image of a page's content, and the first card of the news and action lists, load first: lazy, they put `/association` and `/actualites` at 2.9 s of LCP. Measures in `docs/objectifs-techniques.md`.
- Production's `robots.txt` names the sitemap and leaves `/api/media/` open for the share cards; elsewhere it still blocks everything.
