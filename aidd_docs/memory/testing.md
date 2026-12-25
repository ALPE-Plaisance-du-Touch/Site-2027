# Testing

## Layers

| Change | Test |
| --- | --- |
| Backend route, security rule or business rule | Vitest through HTTP injection, `pnpm --dir src/backend test` |
| Frontend page or journey | Playwright on the production builds, `pnpm test:e2e` at the root |
| Migration script | `node:test`, `pnpm --dir reprises test`, against a fake site API on a local port (`reprises/src/testing/fake-site.ts`) and invented extracts, never a real source |
| Weight and speed of a public page | Lighthouse, `pnpm test:performance`, every public template; limits in `src/frontend/lighthouserc.json`, last measures in `docs/objectifs-techniques.md` |

## Conventions

- A test sits beside the code it covers, named `*.test.ts`.
- Build the real app with `buildTestApp({...})` from `src/testing/test-app.ts` and call `app.inject`: no listening port, no mocked framework, no mocked database.
- Tests run on `alpe_test`, created and migrated by the global setup. `resetDatabase(app.db)` empties it; call it in `beforeEach` when a test writes.
- `TEST_DATABASE_URL` points elsewhere if needed; a name not ending in `_test` is refused.
- E-mails: pass a `MemoryMailer` as an override and read `sent`. Writes need `origin: SITE_ORIGIN`.
- `src/testing/callers.ts` starts on an empty database, inserts accounts, signs in, creates API tokens and calls the API. Add every new route to the table of `src/auth/access.test.ts`: a missing one fails the test.
- Pass configuration as an argument, never by changing `process.env`.
- Background work and jobs: `await app.background.idle()` after a webhook; run a job with `runDueJobs(db, [job], log, now)` and a date of your choice. The entry point alone starts the jobs.
- Never assert that a random identifier does not contain a short number: use a value no identifier can hold.
- Assert the status, body and headers a client sees, not internal calls.
- Narrowest run: `pnpm --dir src/backend exec vitest run src/app.test.ts`.

## Browser tests

- `src/frontend/e2e/`. They need `pnpm db:up` and, once, `pnpm exec playwright install chromium` in `src/frontend`.
- Files to upload sit in `e2e/fixtures/`; heavier ones are built from them in the test (`media.spec.ts`), so the repository stays light.
- Wait for the toolbar « Mise en forme » before typing in an editor: the Markdown field gives way to it once JavaScript runs.
- They build and start both apps themselves, on ports 3100 and 4100 and the `alpe_e2e` database. `.next` is left pointing at port 4100: build again before `pnpm start`.
- Import `test` from `e2e/support/test.ts`, not from Playwright: it fails on any console message, CSP refusal or request to another site.
- Start signed in with `test.use({ storageState: SESSIONS.admin })`. `SESSIONS.bureau` is a reader whose rights come from a demonstration mandate only. A test that signs out, or changes the rights of its account, needs its own: `newAccount(role)`, then `signInAs(page, address)` in a context of its own.
- Tests run side by side on one database: each creates its own far-off school years (see `farYear` in `mandates.spec.ts`) and removes what it created, so that the demonstration data stays as it was. `apiAs(playwright, baseURL, session)` writes through the API.
- After a link, wait for the title of the next page before filling a field: the previous page may have one of the same name.
- Add every new page to `accessibility.spec.ts`. Add a page with a form whose fields stand side by side to `layout.spec.ts`.
- A public page that answers 404 on purpose goes in `EXPECTED_MISSING` (`e2e/support/test.ts`).
- `notFound()` from a page leaves it blank without JavaScript: redirect to `/introuvable` (`readPublic` does it on a 404).
- The contact form refuses what is sent within 3 seconds of display: wait before submitting (`contact.spec.ts`).
- `SESSIONS['tete-de-liste']` is a reader whose only right is heading the Alphonse Daudet list. A parent signs in through a real link (`askForLink`, then `signInLink` from Mailpit): see `my-family.spec.ts`, which also removes the account it made.
- The HelloAsso notification address is one per site: the tests that use or replace it run on the desktop project only, one after the other (`helloasso.spec.ts`). Their orders go to the far-off year 2095, kept between runs.
- A family that joined is never deleted: remove its manual memberships first. Deleting a family keeps its parents: delete them too, or duplicate detection will find them.
- After a Server Action, wait for what it changed, not for a notice: the address may hold the notice of the previous one.
- The API counts an IPv6 network (/64) as one visitor: a test that plays several visitors gives each a network of its own (`public-reads.spec.ts`).
- Public reads are cached: a change made through the API, not a Server Action, reaches the site only after `PUBLIC_CACHE_SECONDS`. Assert a value the test sets itself, never one an earlier run may have left.

## Browser QA

- Entry: `pnpm dev:backend` and `pnpm dev:frontend`, then `http://localhost:3000`.
- Sign-in allows 5 links per address every 15 minutes, counted in memory: restart the backend to reset it.

## Migration scripts

- `reprises/` runs TypeScript with Node itself: erasable syntax only, imports end in `.ts`, no Vitest.
- A test never reads `reprises/.env` nor calls a real site or source: pass settings to `checkSettings`, a URL to `Site`, a temporary file to `Journal`, and `sleep` to `Site` so that a 429 costs no time.
- `src/testing/recording-site.ts` is an in-memory site that keeps its writes; it refuses nothing, so a change to what is sent is proved by a run on `alpe_reprise`, not by the tests.
- `src/nocodb/fixtures/nocodb.ts` holds the invented extracts, dated from 17 December 2026 (`NOW`): `rehearsal()` gives them with an empty site, journal and report.
- Assert what the report prints: counts and source ids, never a value.
- Rehearse on `alpe_reprise`: `pnpm --dir reprises rehearsal create`, the backend on it with `JOBS_ENABLED=false` and `RATE_LIMIT_MAX=6000` on a port of its own, an administrator's token in a file of `reprises/state/`, then `pnpm --dir reprises nocodb --site-env-file=<that file>`: NocoDB stays read with `reprises/.env`. Drop the database and the journals of `127.0.0.1` after.
- An agent rehearses NocoDB on a base with invented rows, a twin of the real one; a run on the real base is Julien's, and prints counts only.
