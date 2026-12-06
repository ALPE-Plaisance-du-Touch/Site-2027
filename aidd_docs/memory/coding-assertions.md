# Coding Assertions

## Gates

| Command | When | Proves |
| --- | --- | --- |
| `pnpm check` | before every commit, from the root | both apps type-check, backend tests pass, frontend lints and builds, design tokens are in sync |

## Prerequisites

- Run `pnpm install` in `src/backend` and in `src/frontend`: the root installs nothing.
- No git hook and no CI runs the gate: run it yourself and read its exit code.
- A green gate says nothing about rendering, accessibility or the production security policy: check those in a browser.
