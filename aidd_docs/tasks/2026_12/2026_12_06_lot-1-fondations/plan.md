---
objective: "An administrator signs in without a password on dev-j, manages accounts and API tokens, reads the audit log, and an AI agent reaches the same API over MCP with no more rights than its token."
status: implemented
---

# Plan: Lot 1, foundations

Source: `docs/architecture.md`, section « Lots », item 1, with the lot 1 requirements of `docs/objectifs-techniques.md` and « Socle » of `docs/modele-donnees.md`. Scope settled by Julien on 6 December 2026: deploy dev-j only, include API tokens and the MCP server, deliver the sign-in page and the « Technique » screens for accounts, tokens and the audit log.

## Phases

| #   | Phase | File | Depends on |
| --- | ----- | ---- | ---------- |
| 1   | Continuous integration of the existing code | [`phase-1.md`](./phase-1.md) | none |
| 2   | Database and configuration | [`phase-2.md`](./phase-2.md) | 1 |
| 3   | Passwordless authentication | [`phase-3.md`](./phase-3.md) | 2 |
| 4   | Rights, audit log and accounts API | [`phase-4.md`](./phase-4.md) | 3 |
| 5   | API tokens and MCP server | [`phase-5.md`](./phase-5.md) | 4 |
| 6   | Tailwind and sign-in page | [`phase-6.md`](./phase-6.md) | 3, 4 |
| 7   | Administration screens | [`phase-7.md`](./phase-7.md) | 5, 6 |
| 8   | Browser, accessibility and performance checks | [`phase-8.md`](./phase-8.md) | 7 |
| 9   | Containers and backups | [`phase-9.md`](./phase-9.md) | 8 |
| 10  | dev-j deployment and handover | [`phase-10.md`](./phase-10.md) | 9 |

## External sources

| URL | What it settled |
| --- | --------------- |
| https://github.com/better-auth/better-auth/blob/v1.7.15/docs/content/docs/plugins/magic-link.mdx | `disableSignUp`, `storeToken: "hashed"`, single-use links |
| https://github.com/better-auth/better-auth/blob/v1.7.15/docs/content/docs/reference/options.mdx | Google `disableSignUp`, account linking options |
| https://www.prisma.io/docs/ai/prompts/nextjs | Prisma 7: `prisma-client` generator, explicit output, `PrismaPg` adapter, URL in `prisma.config.ts` |
| https://tailwindcss.com/docs/theme | `--*: initial` removes the default theme; `@theme inline` maps existing variables |
| https://github.com/vercel/next.js/blob/v16.4.5/docs/01-app/02-guides/data-security.mdx | Server Actions compare `Origin` with `X-Forwarded-Host` |
| https://github.com/vercel/next.js/blob/v16.4.5/docs/01-app/03-api-reference/05-config/01-next-config-js/output.mdx | Standalone output, files to copy, symlink limits on Windows |
| https://github.com/coollabsio/coolify-docs/blob/main/content/docs/applications/deployments/manual-webhooks.mdx | Deploy on push from a public repository needs a manual GitHub webhook |

## Impact

| Category | Verdict and evidence | Handled in |
| -------- | -------------------- | ---------- |
| runtime: libraries | Validated in a scratch copy of the backend: Prisma 7.10.1 and better-auth 1.7.29 generate, type-check with the current `tsconfig.json`, build, and sign in on PostgreSQL 18. `npm view prisma version` returns 8.0.0-rc.40, outside better-auth's peer range: pin 7.10.1. nodemailer 10.6.4 was published on 6 December: pin 10.6.1, not yet run | 2, 3 |
| runtime: sign-in | Observed: a known and an unknown address both get `200 {"status":true}`, but better-auth calls the mail sender for both, so the sender must check the account. A used link answers `INVALID_TOKEN` | 3 |
| runtime: Google | Missing: no OAuth client exists. The site works without it, the button stays hidden. Linking refuses an account whose `emailVerified` is false (read in better-auth 1.7.29) | 3, 10 |
| runtime: MCP | Unverified here: the two SDK packages installed in the scratch copy but were not run. The DevFest backend uses the same versions with Fastify | 5 |
| runtime: client address | Read in Fastify 5.12.8: a numeric `trustProxy` trusts nobody, so every visitor would share one rate limit. A function is needed, as in the DevFest | 3, 10 |
| runtime: Tailwind | Unverified: not tried with these tokens. The design system uses `--text-*` for colours and sizes, Tailwind for sizes only | 6 |
| runtime: backup tools | Missing: `age` is not installed on this machine; the drill runs it in a container | 9 |
| runtime: local ports | Observed: the DevFest containers hold 3000, 4000, 5432, 1025 and 8025 on this machine | 2 |
| runtime: Coolify | Validated access to « OVPS » (4.7.10, one server, no ALPE resource, public GitHub source only). Missing: ALPE project, GitHub webhook (none exists) | 10 |
| runtime: DNS | Missing: `dev-j.site.alpe-plaisance.org` does not resolve; the zone is at OVH | 10 |
| runtime: GitHub | Validated: admin rights, Actions enabled, public repository. `main` is unprotected and still at the initial commit, `dev` does not exist. Dependabot starts only once its file is on `main` | 1, 10 |
| runtime: off-site backups | Missing: no production hosting, so no destination. The script supports one; the copy is switched on with production | 9 |
| regression: backend | Low. `src/backend/src/app.test.ts` covers health, headers, 404, errors, OpenAPI and rate limit, and `pnpm check` passes today. Running it in CI first is the safety net | 1, 2, 4 |
| regression: frontend | Medium. No test covers rendering, and Tailwind touches every style. One placeholder page exists: compare it before and after | 6, 8 |
| architecture | The backend gains a database, outgoing mail and two ways to authenticate (session cookie, API token). The frontend gains server-side API calls. The browser still talks to one origin | 2, 3, 5, 6 |
| documentation | `docs/architecture.md`, `docs/objectifs-techniques.md`, `README.md`, `CLAUDE.md` and the memory files change; `docs/deploiement.md` is new | 1, 2, 4, 5, 6, 8, 9, 10 |

## Rules

| Rule | Why it applies |
| ---- | -------------- |
| Every route declares its input and response schemas | New auth, accounts, tokens and audit routes |
| Every security and business rule gets a test on the observable result | Most of this lot is security rules |
| No internal detail to a client, no secret or personal data in logs | Sign-in links carry their token in the URL, and Fastify logs URLs |
| No personal data without a purpose and a retention period | Accounts, sessions and the audit log start here |
| Only `config.ts` reads the backend environment | Many variables are added; `prisma.config.ts`, read by the Prisma CLI, is the one exception |
| Public pages work without JavaScript, from 320 px, RGAA 4.1 AA | Sign-in page and administration |
| Style with design tokens only; the word « back-office » never appears on screen | Tailwind theme, administration |
| Commit, push and change external services only when asked | Phases 1 and 10 act on GitHub, Coolify and DNS |

## Decisions

| Decision | Why |
| -------- | --- |
| Every route declares who may call it (`public`, a minimum role, an optional token scope); the server refuses to start otherwise | A forgotten check becomes a startup failure, not an open door |
| A write and its audit line share one transaction, and a write that records nothing is rolled back. Sign-in is the exception: better-auth writes the session, so its line comes first and a failure refuses the session | The DevFest logs outside the transaction, so a line can describe a change that never happened |
| A database trigger makes the audit log append-only, except for deleting lines older than 3 years | The rule holds even if the application is wrong, and retention still applies |
| The audit log stores identifiers, never names or e-mail addresses | Deleting an account erases the person without rewriting the log |
| API tokens authenticate MCP clients; no OAuth server | The data model already plans a token for the migration agent; OAuth can come later without changing rights |
| A token's rights are its scopes limited by its owner's current role, and no token can manage accounts or tokens | A leaked token cannot extend itself, and dies with its owner's access |
| The e-mail opens a page with a button, which then uses the link | Mail scanners open links, and would consume a single-use one |
| Parents' accounts, and linking an account to a `Responsable`, wait for lot 5 | They derive from `Responsable`, which does not exist yet |
