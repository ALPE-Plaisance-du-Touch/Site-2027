# Coding Assertions

## Gates

| Command | When | Proves |
| --- | --- | --- |
| `pnpm check` | before every commit, from the root | both apps type-check, backend tests pass, frontend lints and builds, design tokens are in sync, both apps carry the same version, the migration scripts of `reprises/` type-check and pass their tests |
| `pnpm test:e2e` | after a change a visitor can see, from the root | sign-in and administration journeys, no axe fault, no sideways scroll at 320 px, no CSP error |
| `pnpm test:performance` | after a change to a public page, a font or a dependency of the frontend | page weight, LCP, CLS and Lighthouse scores |

## Prerequisites

- Run `pnpm db:up` first: the backend tests need PostgreSQL.
- Run `pnpm install` in `src/backend`, `src/frontend` and `reprises`: the root installs nothing.
- CI (`.github/workflows/ci.yml`) runs the same checks plus `pnpm audit`, on pushes to `dev-j`, `dev`, `main` and pull requests to them. A feature branch without a pull request gets no CI.
- `.github/workflows/browser.yml` runs the two browser commands on pull requests; its reports are kept 7 days.
- No git hook runs the gate: run it yourself and read its exit code.
- A green `pnpm check` says nothing about rendering, accessibility or the production security policy: run `pnpm test:e2e`. No command replaces a screen reader.
