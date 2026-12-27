# Codebase Map

## Areas

- `src/backend/src/routes/`: one Fastify plugin per resource, registered under `/api` in `src/backend/src/app.ts`.
- `src/backend/src/accounts/`: accounts, and « Mon compte »: what a signed-in person decides about themselves (name, display consent, photo, sessions); the photo sits on their open mandates and `retention/` erases it when those are over.
- `src/backend/src/reference/`: school years, schools, guardians and mandates, and the bureau right derived from mandates in force; routes stay thin.
- `src/backend/src/management/`: families, memberships, member quality, duplicates and merges, elections, attendance, the annual archive and « Ma famille »: the rules of the association's management; routes stay thin.
- `src/backend/src/helloasso/`: the HelloAsso webhook (its secret, the archive, reading orders, matching families and parents, statuses) and the weekly reconciliation with its API; `fixtures/` holds recorded notifications about invented people.
- `src/backend/src/jobs/`: the scheduled jobs runner: one run per period, recorded in `job_run`, started by `index.ts` only.
- `src/backend/src/channels/`: the messaging channels' data and API for the external workflows, and who belongs to a channel's population; no rule of the workflows.
- `src/backend/src/content/`: media library (`formats.ts` recognises each file by its bytes), rich content checked against the closed list of blocks, the publication rule, and pages, actions, news, places and events; `public.ts` decides what the public routes under `/api/public` show, `icalendar.ts` writes the feeds; routes stay thin.
- `src/backend/src/settings/`: the single record of settings, read by the public routes and the contact form.
- `src/backend/src/contact/`: the contact form's messages, their routing, e-mail and handling; the limits sit on its route.
- `src/backend/src/mcp/`: the MCP server; it replays calls through the routes and holds no access rule.
- `src/frontend/src/proxy.ts`: runs before every page: answers the former addresses (`lib/redirects.ts`, the list kept in memory), removes a final slash, sets the security policy; it is not the API relay.
- `src/frontend/src/styles/`: the copied design tokens, the foundations the site adds to them, and the Tailwind theme that maps both.
- `src/frontend/src/lib/access.ts`: what opens a screen, mirroring the API; `components/admin/screens.ts` lists the screens with it.
- `src/frontend/src/components/admin/`: menu, table, pagination, filters and confirmation step shared by every screen of the administration; `Fields` and `PanelColumns` spread the fields of a form and the panels of a record over a wide screen.
- `src/frontend/src/components/admin/editor/`: the Tiptap editor, whose schema is the closed list of blocks, its toolbar, node views, media picker and autosave; `ContentForm` lays out every content screen.
- `src/frontend/src/components/content/`: the renderer of rich content, server components only, shared by the previews and the public pages of lot 4.
- `src/frontend/src/lib/content-actions.ts`: save, publish, move and delete, shared by the Server Actions of every content screen.
- `src/frontend/src/app/(site)/`: the public pages; `[...chemin]` answers every background page, `/introuvable` is the 404 that `proxy.ts` gives its status.
- `src/frontend/src/components/site/`: the chrome of the public site (header, phone menu, footer, breadcrumb, page hero), its cards and JSON-LD, server components except the menu links.
- `src/frontend/src/components/site/Audience.tsx`: Umami's script on the public pages only, when `UMAMI_WEBSITE_ID` is set; `next.config.ts` relays `/mesure/` to Umami, `/mesure-d-audience` lets a visitor refuse it.
- `src/frontend/src/lib/seo.ts`: title, description, canonical address and share card of every public page.
- `src/frontend/src/lib/public-api.ts`: public reads through the cache, tagged by what they show; `callAsAccount` refreshes the tags of every write it makes.
- `src/frontend/src/components/ui/`: design system components, reimplemented for the site and the back-office.
- `reprises/`: the one-off migration scripts of lot 6, a package of its own run by Node directly, never deployed nor imported by the apps. `src/config.ts` reads the git-ignored `reprises/.env`, which agents are refused reading (`.claude/settings.json`); `src/site.ts` writes through the API with a token; `src/journal.ts` keeps source ids to site ids in the git-ignored `reprises/state/`, so that a run resumes; `src/report.ts` prints counts and source ids, and refuses an address or a phone. `src/wordpress/` brings the WordPress over from its public pages only: `tables.ts` says where each content goes, `content.ts` turns HTML into the site's Tiptap JSON, `run.ts` runs it all (`--dry-run` calls no site). `src/nocodb/` brings the association's data over with GET requests only: `read.ts` names the tables and columns used, `context.ts` holds the retention rules; mappings in `docs/modele-donnees-existant.md`. `rehearsal.ts` creates or drops `alpe_reprise`, the local database real data is rehearsed on. `RETRAIT.md` lists, with their searches, every place to remove once NocoDB is off; the go-live runs follow `docs/deploiement.md`, « Reprises à la mise en ligne ».
- `design-system/`: visual reference synced from a Claude artifact, never built or imported.

## Entry points

| Deliverable | Starts at | Local command, from the root |
| --- | --- | --- |
| API | `src/backend/src/index.ts` | `pnpm dev:backend` |
| Site and back-office | `src/frontend/src/app/layout.tsx` | `pnpm dev:frontend` |
| WordPress migration | `reprises/src/wordpress/run.ts` | `pnpm --dir reprises wordpress --dry-run` |
| NocoDB migration | `reprises/src/nocodb/run.ts` | `pnpm --dir reprises nocodb --dry-run` |
| Rehearsal database | `reprises/rehearsal.ts` | `pnpm --dir reprises rehearsal create` (or `drop`) |
