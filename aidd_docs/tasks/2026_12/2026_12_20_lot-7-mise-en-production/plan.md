---
objective: "alpe-plaisance.org serves the new site in production (1.0.0), after a beta, with its legal pages, its security contact, Umami audience measurement and passed audits; the WordPress content and the NocoDB data are brought over by the runbook, the WordPress stays read-only on another address until the migration is checked, NocoDB is switched off and the migration code removed."
status: in-progress
---

# Plan: Lot 7, go-live

Source: `docs/architecture.md`, section « Lots », item 7 (legal pages, security, accessibility and performance audits, domain switch and NocoDB switch-off), with « Questions ouvertes » and « Promotions, versions et tags » of `architecture.md`, « Reprises à la mise en ligne » of `docs/deploiement.md`, `reprises/RETRAIT.md`, and the items marked lot 7 in `docs/objectifs-techniques.md` (`security.txt`, accessibility statement, legal notice, privacy policy, record of processing, Umami). Settled by Julien on 20 December 2026: the hosting of the beta and the production is not decided yet and blocks only the phases that deploy; a beta (`beta.site.alpe-plaisance.org`, branch `dev`) comes before the production and rehearses the migrations; Umami is part of the go-live and is tried first on dev-j, on Julien's server; the WordPress stays read-only on another address, not indexed, until the migration is checked.

## Phases

| #   | Phase | File | Depends on |
| --- | ----- | ---- | ---------- |
| 1   | Legal pages and security contact | [`phase-1.md`](./phase-1.md) | none |
| 2   | Umami audience measurement | [`phase-2.md`](./phase-2.md) | 1 |
| 3   | Audits | [`phase-3.md`](./phase-3.md) | 1, 2 |
| 4   | Hosting and beta | [`phase-4.md`](./phase-4.md) | 3 |
| 5   | Go-live | [`phase-5.md`](./phase-5.md) | 4 |
| 6   | NocoDB switch-off and removal of the migration code | [`phase-6.md`](./phase-6.md) | 5 |

## External sources

| URL | What it settled |
| --- | --------------- |
| https://docs.umami.is/docs/environment-variables | Self-hosted Umami takes `DATABASE_URL` (PostgreSQL), `APP_SECRET`, `TRACKER_SCRIPT_NAME` and `COLLECT_API_ENDPOINT`, so the script and the collection can be renamed and relayed under the site's own origin |
| https://docs.umami.is/docs/bypass-ad-blockers | The script and the collection endpoint can be relayed by the site itself (Next.js rewrites); `data-host-url` points the script at the site |
| https://www.rfc-editor.org/rfc/rfc9116 | `security.txt` lives at `/.well-known/security.txt`, served as `text/plain`, with `Contact` and `Expires` required |

## Impact

| Category | Verdict and evidence | Handled in |
| -------- | -------------------- | ---------- |
| runtime: hosting | Missing: « Questions ouvertes » of `architecture.md` leaves the beta and production hosting open, and Julien has not decided (20 December 2026). The beta, the production, the real SMTP server and the copy of backups off the server wait for it; phases 1 to 3 do not | 4, 5 |
| runtime: SMTP | Missing: beta and production send real e-mails (`SMTP_HOST`, `MAIL_FROM` in `deploiement.md`); no provider is chosen | 4 |
| runtime: off-server backups | Missing: `scripts/backup-db.sh` copies off the server, but no destination exists; `objectifs-techniques.md` marks it « à faire avec la production » | 4 |
| runtime: Umami | Unverified: Umami runs on PostgreSQL (docs above), not yet checked against the pinned `postgres:18-alpine`; the existing `pgdata` volumes hold only `alpe`, so its database must be created on them; `backup-db.sh` dumps `alpe` only; whether Umami purges after 13 months, and whether the setup meets the CNIL exemption (`objectifs-techniques.md`), are checked in phase 2; Julien's Coolify runs dev-j (observed) | 2 |
| runtime: WordPress and DNS | Unverified: who hosts the WordPress and who manages the zone `alpe-plaisance.org` is not recorded in the repository; the beta and dev-j names are already in that zone (observed: dev-j answers) | 5 |
| runtime: HelloAsso and n8n | Observed: the notification address, the API credentials and the switch of workflows 5 to 8 are written steps of `deploiement.md`, waiting for Julien | 5 |
| regression: public pages | Medium: the Umami script is added to every public page; `site.spec.ts` fails on any request to another site or CSP refusal, and `test:performance` holds the weight budget of every template | 2 |
| regression: API | Low: phase 6 removes `import:write` and the routes only a migration crosses; `reprises/RETRAIT.md` lists them with their tests, and `access.test.ts` locks which routes refuse tokens | 6 |
| architecture | A third container, Umami, joins the Compose files beside its own database in the existing PostgreSQL; the frontend relays its script and collection under the site's origin by rewrites, and its proxy lets those paths through (unverified until phase 2 runs); its dashboard gets an address of its own. The legal texts are pages of the site, written in the back-office, their drafts kept in `docs/` | 1, 2 |
| documentation | `objectifs-techniques.md` (`security.txt`, statement, legal pages, Umami, audits), `architecture.md` (hosting decided, « État actuel », versions), `deploiement.md` (Umami variables, beta and production, backups, go-live order), new `docs/pages-legales/` and `docs/registre-traitements.md`, `CHANGELOG.md`, `aidd_docs/memory` (codebase map, ecosystem) | 1 to 6 |

## Rules

| Rule | Why it applies |
| ---- | -------------- |
| No third-party request from a visitor's browser (`CLAUDE.md`) | Umami's script and collection are served from the site's own origin |
| Nonce-based CSP, no `'unsafe-inline'` for scripts (`CLAUDE.md`) | The Umami script loads with the request nonce |
| Collect no personal data without a declared purpose and a retention period (`CLAUDE.md`) | Audience data is declared in the privacy policy and kept 13 months |
| Every page under `/admin` calls `requireRole` and is listed in `screens.ts`; public pages readable without JavaScript | The legal pages are ordinary pages; the Umami opt-out works without JavaScript or says so |
| `main` changes by pull request only, with green CI; `feature/*` → `dev-j` → `dev` → `main` (`vcs.md`) | The beta and the production are promotions |
| Order of a production release: merge into `main`, backup, deploy, `/api/health`, then tag (`architecture.md`) | The 1.0.0 go-live follows it |
| Real NocoDB data never passes through the model; scripts print counts only (lot 6) | The beta and production runs of the migrations |
| Touch the ALPE project only on Julien's server (`ecosystem.md`) | Umami on dev-j, and the beta if it lands there |

## Decisions

| Decision | Why |
| -------- | --- |
| The beta, on the production hosting, receives a full rehearsal of both migrations with the real data, behind accounts and without indexing, and is emptied after the go-live | Julien chose a beta that rehearses the migrations; dev-j stays without real data |
| Umami is a container of each environment's Compose file with its own database in the environment's PostgreSQL, relayed by the frontend; it stays off where its website identifier is not set | As decided in `architecture.md` (« Mesure d'audience »), no third party, and tests and local runs measure nothing |
| The legal texts are drafted in `docs/pages-legales/`, validated by Julien, then typed into the back-office of each environment | They are content of the association, edited like any page; the repository keeps the validated wording |
| Go-live is 1.0.0; the lot ends with the removal of the migration code as 1.1.0 | « Promotions, versions et tags »: the go-live is 1.0.0, and `RETRAIT.md` asks for a minor version |
