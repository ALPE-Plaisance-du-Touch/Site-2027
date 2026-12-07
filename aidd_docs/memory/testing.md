# Testing

## Layers

| Change | Test |
| --- | --- |
| Backend route, security rule or business rule | Vitest through HTTP injection, `pnpm --dir src/backend test` |
| Frontend | no test runner; lint, types, build, then a browser check |

## Conventions

- A test sits beside the code it covers, named `*.test.ts`.
- Build the real app with `buildTestApp({...})` from `src/testing/test-app.ts` and call `app.inject`: no listening port, no mocked framework, no mocked database.
- Tests run on `alpe_test`, created and migrated by the global setup. `resetDatabase(app.db)` empties it; call it in `beforeEach` when a test writes.
- `TEST_DATABASE_URL` points elsewhere if needed; a name not ending in `_test` is refused.
- E-mails: pass a `MemoryMailer` as an override and read `sent`. Writes need `origin: SITE_ORIGIN`.
- `src/testing/callers.ts` starts on an empty database, inserts accounts, signs in, creates API tokens and calls the API. Add every new route to the table of `src/auth/access.test.ts`: a missing one fails the test.
- Pass configuration as an argument, never by changing `process.env`.
- Assert the status, body and headers a client sees, not internal calls.
- Narrowest run: `pnpm --dir src/backend exec vitest run src/app.test.ts`.

## Browser QA

- Entry: `pnpm dev:backend` and `pnpm dev:frontend`, then `http://localhost:3000`.
- Sign-in allows 5 links per address every 15 minutes, counted in memory: restart the backend to reset it.
