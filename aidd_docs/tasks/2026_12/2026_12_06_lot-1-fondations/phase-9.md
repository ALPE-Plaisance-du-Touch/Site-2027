---
status: pending
---

# Instruction: Containers and backups

## Architecture projection

> Tree of the final files from the project root, each folder ending in `/`. ✅ create · ✏️ modify · ❌ delete

```txt
.
├── docker-compose.dev.yml ✅
├── docker-compose.prod.yml ✅
├── .github/
│   ├── dependabot.yml ✏️
│   └── workflows/
│       └── ci.yml ✏️
├── scripts/
│   ├── backup-db.sh ✅
│   └── restore-db.sh ✅
├── src/
│   ├── backend/
│   │   ├── .dockerignore ✅
│   │   ├── .env.example ✏️
│   │   ├── Dockerfile ✅
│   │   ├── scripts/
│   │   │   └── start.sh ✅
│   │   └── src/
│   │       ├── app.test.ts ✏️
│   │       ├── config.ts ✏️
│   │       └── routes/
│   │           └── health.ts ✏️
│   └── frontend/
│       ├── .dockerignore ✅
│       ├── .env.example ✏️
│       ├── Dockerfile ✅
│       ├── next.config.ts ✏️
│       └── src/
│           ├── proxy.ts ✏️
│           └── app/
│               └── healthz/
│                   └── route.ts ✅
└── docs/
    ├── architecture.md ✏️
    └── deploiement.md ✅
```

## Test Scope

| Scenario   | Action | Observable outcome | Actor |
| ---------- | ------ | ------------------ | ----- |
| Setup      | Build both images and start the dev compose file locally, with a local `coolify` network | Every service healthy | cli |
| Happy path | Sign in through the frontend container | Session opened, e-mail in Mailpit | browser |
| Happy path | Back up, empty the database, restore | Accounts and log are back, sign-in works | cli |
| Edge case  | Start the backend with a failing migration | It stops; nothing serves a half-migrated schema | system |
| Edge case  | Start Mailpit without credentials in the dev file | It refuses to start | system |
| Edge case  | Back up without an encryption key | Refused, no readable dump left on disk | cli |
| Teardown   | Remove the test containers and volumes | Machine back to its initial state | cli |

## Tasks to do

### `1)` Build the images

> Small, unprivileged, reproducible images.

1. Multi-stage builds on Node 24 Alpine, pinned by digest, frozen install, run as `node`.
2. Frontend: standalone output, switched on by the Dockerfile only, because it needs symlinks on Windows and replaces `next start`.
3. Pass `BACKEND_URL`, `BASE_URL` and `ALLOW_INDEXING` at build and at run: rewrites and `robots.txt` are fixed at build.
4. Backend: `start.sh` applies migrations, creates the first administrator, loads demo data if asked, then starts the server.
5. Expose the deployed commit in `/api/health`; add `/healthz` to the frontend, independent of the backend and outside the proxy.

### `2)` Compose the environments

> Environments on one server cannot reach each other's data.

1. Dev: frontend, backend, PostgreSQL, Mailpit behind a password, demo data. Prod: the same without Mailpit or demo data, with a real SMTP server.
2. Give the backend an alias containing `ENV_NAME` and point `BACKEND_URL` at it. Only the frontend, and Mailpit in dev, join the `coolify` network.
3. Publish no database or backend port. Add health checks, `no-new-privileges` and dropped capabilities.
4. Set `TRUST_PROXY_HOPS` to 1 for Traefik then Next.js. Require secrets, with no default.

### `3)` Back up and restore

> A backup counts only once it has been restored.

1. Adapt the DevFest script: full dump checked, encrypted with `age`, rotated, optional copy off the server with `rclone`.
2. Write the restore script, which asks for the target environment by name.
3. Run the drill on the local prod compose file, with `age` in a container since it is not installed here, and write down its date and duration.

### `4)` Check the images in CI

> A broken image is found before deployment.

1. Build both images on pull requests without publishing them, and validate both compose files.
2. Add the Dockerfiles and compose files to Dependabot, without Node or PostgreSQL major versions.

### `5)` Write the deployment guide

> Beta and production can follow the same steps later.

1. In `docs/deploiement.md`: variables, which ones are needed at build, checks after deployment, backups, restoration, rollback.
2. In `docs/architecture.md`, specify that environments share one Dockerfile but build their own frontend image, since `BACKEND_URL` is fixed at build.

## Test acceptance criteria

| Task | Acceptance criteria |
| ---- | ------------------- |
| 1 | Both containers run as a non-root user; `/api/health` gives the commit; the home page logo is served resized |
| 2 | Only the frontend and Mailpit are reachable from outside; a missing secret stops the start |
| 3 | The restored database equals the original, and no unencrypted dump remains |
| 4 | A broken Dockerfile turns the pull request red |
| 5 | The guide alone is enough to start the prod compose file locally |
