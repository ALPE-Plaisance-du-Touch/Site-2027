---
status: pending
---

# Instruction: dev-j deployment and handover

## Architecture projection

> Tree of the final files from the project root, each folder ending in `/`. ✅ create · ✏️ modify · ❌ delete

```txt
.
├── CLAUDE.md ✏️
├── README.md ✏️
├── docs/
│   ├── architecture.md ✏️
│   ├── deploiement.md ✏️
│   └── objectifs-techniques.md ✏️
└── aidd_docs/
    └── memory/
        ├── architecture.md ✏️
        ├── codebase-map.md ✏️
        ├── ecosystem.md ✏️
        └── vcs.md ✏️
```

## Test Scope

| Scenario   | Action | Observable outcome | Actor |
| ---------- | ------ | ------------------ | ----- |
| Setup      | Julien creates the DNS records and approves the external changes | Both names resolve to the server | system |
| Happy path | Push to `dev-j` | Coolify deploys; `/api/health` gives the pushed commit | system |
| Happy path | Sign in on `https://dev-j.site.alpe-plaisance.org` | Administration opens over HTTPS with a `Secure` cookie | browser |
| Happy path | Connect an MCP client with a token created on dev-j | It lists and reads the routes of its scopes | api |
| Edge case  | Send a forged `X-Forwarded-For` with each sign-in request | The limit still applies | api |
| Edge case  | Read `robots.txt` | Indexing is refused | browser |
| Edge case  | Reach the database or the backend from outside | No answer | cli |
| Teardown   | Revoke the test token | It no longer works | browser |

## Tasks to do

### `1)` Prepare access

> Each outside change is approved before it is made.

1. Julien: at OVH, point `dev-j.site.alpe-plaisance.org` and `mail.dev-j.site.alpe-plaisance.org` to the OVPS server.
2. Optional, Julien: create a Google OAuth client with the dev-j callback. Without it, the Google button stays hidden.
3. With Julien's agreement: open a pull request that brings `dependabot.yml` and the CI workflow to `main`, limited to what exists there, then protect `main` (pull request and green CI required).

### `2)` Create the environment

> dev-j runs the dev compose file from the public repository.

1. With Julien's agreement, create the ALPE project and the dev-j application in Coolify on OVPS, branch `dev-j`.
2. Generate the secrets; mark only the build variables as available at build.
3. Assign the domains to the frontend and Mailpit.
4. Add the GitHub webhook, and enable deployment on push and the source commit in builds.

### `3)` Check the deployment

> What was proved locally holds behind the real proxy.

1. Run the scenarios above, including the client address seen through Traefik.
2. Check the CSP, the security headers and the absence of outside requests in the browser.
3. Correct `docs/deploiement.md` wherever reality differs.

### `4)` Close the lot

> The documents describe what exists.

1. Update « État actuel » in `docs/architecture.md` and the remaining lot 1 lines of `objectifs-techniques.md`. Leave the off-site copy of backups as to do with production.
2. Update `CLAUDE.md`, `README.md` and the memory files: new areas, Coolify, actual branch protection.

### `5)` Run the contributor check

> The gate passes on the final state.

1. Run `pnpm check` from the root, required by `CLAUDE.md` before any commit, then `pnpm test:e2e`.

## Test acceptance criteria

| Task | Acceptance criteria |
| ---- | ------------------- |
| 1 | Both names resolve; GitHub lists the Dependabot updates without error; a direct push to `main` is refused |
| 2 | A push to `dev-j` deploys without manual action |
| 3 | Every scenario passes on the public address |
| 4 | No document still says that there is no database, authentication or deployment |
| 5 | Both commands exit with 0 |
