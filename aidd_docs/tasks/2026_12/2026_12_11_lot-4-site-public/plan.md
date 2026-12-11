---
objective: "Visitors read the association's pages, actions, schools, team, news and agenda on a public site built from the design system, subscribe to the agenda, find how to join, and write to the right people through a contact form, all from content the back-office already publishes."
status: in-progress
---

# Plan: Lot 4, public site

Source: `docs/architecture.md`, section « Lots », item 4, with the public screens of `docs/arborescence-ecrans.md` (menu, footer, page contents), « Message de contact » and « Mandat » of `docs/modele-donnees.md`, the public targets of `docs/objectifs-techniques.md` and mock-ups 1 to 10 and 16. Settled by Julien on 11 December 2026: search stays after the launch, as validated on 2 December; school pages ship without their representatives, and a message about a school goes to the general address until lot 5 brings the electoral lists; the team page shows a photo chosen per mandate, only with that mandate's display consent; the general contact address and the social links are set in a « Réglages » screen.

## Phases

| #   | Phase | File | Depends on |
| --- | ----- | ---- | ---------- |
| 1   | Public read API | [`phase-1.md`](./phase-1.md) | none |
| 2   | Settings, contact messages and team photos | [`phase-2.md`](./phase-2.md) | 1 |
| 3   | Site chrome, components and cached reads | [`phase-3.md`](./phase-3.md) | 1, 2 |
| 4   | Pages, actions, schools and team | [`phase-4.md`](./phase-4.md) | 3 |
| 5   | News, agenda and iCalendar | [`phase-5.md`](./phase-5.md) | 3 |
| 6   | Home, membership and contact | [`phase-6.md`](./phase-6.md) | 2, 4, 5 |
| 7   | Search engines and sharing | [`phase-7.md`](./phase-7.md) | 4, 5, 6 |
| 8   | Handover on dev-j | [`phase-8.md`](./phase-8.md) | 7 |

## External sources

| URL | What it settled |
| --- | --------------- |
| https://nextjs.org/docs/app/api-reference/functions/fetch | `fetch` takes `next.tags` and `next.revalidate`, so API reads can be cached even though every page renders per request |
| https://nextjs.org/docs/app/api-reference/functions/revalidateTag | A Server Action invalidates cached reads by tag; writes made by programs outside the site fall back to the time limit |
| https://nextjs.org/docs/app/api-reference/file-conventions/metadata/sitemap | `sitemap.ts` and `generateMetadata` give the sitemap, canonical URLs and Open Graph without a library |
| https://www.rfc-editor.org/rfc/rfc5545 | iCalendar: `VEVENT` with `DTSTART;VALUE=DATE` for all-day events, UTC instants otherwise, CRLF lines folded at 75 octets, escaped commas and semicolons |
| https://schema.org/Event | `Event`, `Article`, `Organization` and `BreadcrumbList` as JSON-LD, which the nonce policy allows when the script carries the nonce |

## Impact

| Category | Verdict and evidence | Handled in |
| -------- | -------------------- | ---------- |
| runtime: public reads | Observed in the code: every content route needs an editor or a token (`CONTENT_READ` in `routes/content-schemas.ts`), and the frontend reads with `cache: 'no-store'` only (`lib/api.ts`). Public pages need read routes of their own, limited to what is published and public, and cached reads | 1, 3 |
| runtime: cache freshness | Unverified: a write from the back-office invalidates by tag at once; a write by a program (token, MCP) reaches the site only when the time limit expires. The limit is chosen in phase 3 and checked on dev-j | 3, 8 |
| runtime: e-mail | Observed: the mailer is only used for sign-in (`mail/mailer.ts`, passed into auth in `app.ts`). Contact messages need it in a route of their own; Mailpit catches them on dev-j | 2 |
| runtime: spam | Unverified until phase 2: `docs/objectifs-techniques.md` requires stronger rate limits on the contact form and spam protection without a third-party service: per-address limits as for sign-in, a hidden field and a minimum filling time | 2 |
| runtime: performance | Budgets in `lighthouserc.json` (script 200 KB, page 500 KB, LCP 2.5 s) checked on `/` and `/connexion` only; every public template joins the measure | 3, 7 |
| regression: administration | Medium, observed: the menu gains « Messages » and « Réglages », the mandate form gains a photo, the content Server Actions gain cache invalidation; 169 browser tests and 396 backend tests cover the current screens (`pnpm test:e2e` and `pnpm check` on 11 December 2026, lot 3 handover) | 2, 3 |
| regression: access rules | Covered: `access.test.ts` fails on any new route missing from its table | 1, 2 |
| architecture | The API gets its first public read routes and its first public write (the contact form); the frontend gets its public layout and the cache by tag that `architecture.md` describes but nothing implements yet | 1, 2, 3 |
| documentation | `architecture.md` lists search in lot 4: corrected to « after the launch »; « État actuel », `modele-donnees.md` (settings, mandate photo, messages), `objectifs-techniques.md` (contact form, SEO), `deploiement.md` (cache limit) | 1, 2, 7, 8 |

## Rules

| Rule | Why it applies |
| ---- | -------------- |
| Every route declares its schemas and `config.access`; a scope only when a program may call it | New public routes, and the inbox and settings routes |
| Writes go through `writeWithAudit`; audit lines hold identifiers, never a name or an address | Settings, messages handled, mandate photos |
| No third-party request from a visitor's browser; nonce-based CSP; no static generation, cache the API calls by tag instead | Every public page, the map of a place included |
| Public content readable without JavaScript, forms in plain HTML, mobile first from 320 px, RGAA 4.1 AA | Every public template and the contact form |
| Style with tokens only, design system components reimplemented as Server Components; the yellow swoosh once per page; sentence case; « nous » for the association, « vous » for families | Every public screen |
| Collect no personal data without a declared purpose and a retention period | Contact messages: 12 months after they are handled |
| Every security and business rule gets a test on the observable result | Published only, public events only, consent before a name or a photo, routing and limits of the contact form |
| Commit, push and open pull requests per phase; merge, tag and change external services only when Julien agrees | Each delivery |

## Decisions

| Decision | Why |
| -------- | --- |
| Public reads go through routes of their own under `/api/public/`, open to everyone, which return only published contents, public events and consented names, with the files they show described inline | The editor routes keep drafts and internal events; one place decides what the public sees, and a page needs one call |
| The site caches each public read by tag, invalidated by the back-office's Server Actions on every write, with a time limit for writes made by programs | `architecture.md` asks for it; pages render per request because of the nonce |
| The contact form stores every message, then sends it to the action's contact addresses, or to the general address for a school or a general topic, with the general address in copy | `modele-donnees.md`; school lists come in lot 5 |
| Search, redirections of the old addresses, the members' area and analytics stay out of this lot | Search after the launch (2 December); redirections are filled with the WordPress takeover in lot 6; « Ma famille » needs the families of lot 5; Umami waits for the CNIL check of lot 7 |
| A mandate gets an optional photo from the library, shown only while the mandate has its display consent | Consent is asked per mandate and per year; without it, the function shows with its role address and no name or face |
