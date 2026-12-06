# Testing

## Layers

| Change | Test |
| --- | --- |
| Backend route, security rule or business rule | Vitest through HTTP injection, `pnpm --dir src/backend test` |
| Frontend | no test runner; lint, types, build, then a browser check |

## Conventions

- A test sits beside the code it covers, named `*.test.ts`.
- Build the real app with `buildApp(loadConfig({...}))` and call `app.inject`: no listening port, no mocked framework.
- Pass configuration as an argument, never by changing `process.env`.
- Assert the status, body and headers a client sees, not internal calls.
- Narrowest run: `pnpm --dir src/backend exec vitest run src/app.test.ts`.

## Browser QA

- Entry: `pnpm dev:backend` and `pnpm dev:frontend`, then `http://localhost:3000`.
