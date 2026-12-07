# Coding Assertions

## Gates

| Command | When | Proves |
| --- | --- | --- |
| `pnpm check` | before every commit, from the root | both apps type-check, backend tests pass, frontend lints and builds, design tokens are in sync, both apps carry the same version |

## Prerequisites

- Run `pnpm db:up` first: the backend tests need PostgreSQL.
- Run `pnpm install` in `src/backend` and in `src/frontend`: the root installs nothing.
- CI (`.github/workflows/ci.yml`) runs the same checks plus `pnpm audit`, on pushes to `dev-j`, `dev`, `main` and pull requests to them. A feature branch without a pull request gets no CI.
- No git hook runs the gate: run it yourself and read its exit code.
- A green gate says nothing about rendering, accessibility or the production security policy: check those in a browser.
