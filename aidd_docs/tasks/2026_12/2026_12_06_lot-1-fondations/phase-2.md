---
status: pending
---

# Instruction: Database and configuration

## Architecture projection

> Tree of the final files from the project root, each folder ending in `/`. ✅ create · ✏️ modify · ❌ delete

```txt
.
├── .gitignore ✏️
├── package.json ✏️
├── docker-compose.local.yml ✅
├── README.md ✏️
├── .github/
│   ├── dependabot.yml ✏️
│   └── workflows/
│       └── ci.yml ✏️
├── src/
│   └── backend/
│       ├── .env.example ✏️
│       ├── package.json ✏️
│       ├── pnpm-lock.yaml ✏️
│       ├── pnpm-workspace.yaml ✏️
│       ├── prisma.config.ts ✅
│       ├── tsconfig.build.json ✏️
│       ├── vitest.config.ts ✏️
│       ├── prisma/
│       │   ├── schema.prisma ✅
│       │   └── migrations/ ✅
│       └── src/
│           ├── app.ts ✏️
│           ├── app.test.ts ✏️
│           ├── config.ts ✏️
│           ├── db.ts ✅
│           ├── routes/
│           │   ├── health.ts ✏️
│           │   └── health.test.ts ✅
│           └── testing/
│               ├── global-setup.ts ✅
│               └── test-app.ts ✅
└── aidd_docs/
    └── memory/
        ├── architecture.md ✏️
        ├── coding-assertions.md ✏️
        └── testing.md ✏️
```

## Test Scope

| Scenario   | Action | Observable outcome | Actor |
| ---------- | ------ | ------------------ | ----- |
| Setup      | Run `pnpm db:up` while the DevFest stack is running | PostgreSQL and Mailpit start with no port conflict | cli |
| Happy path | Call `GET /api/ready` | 200 | api |
| Edge case  | Call `GET /api/ready` with the database stopped | 503 with no connection detail; `GET /api/health` stays 200 | api |
| Edge case  | Start without `DATABASE_URL` | The process stops and names the variable, not its value | cli |
| Teardown   | Stop the local containers | Ports released, data volume kept | cli |

## Tasks to do

### `1)` Provide local services

> One command gives a database and a mail catcher beside the DevFest stack.

1. PostgreSQL 18 (volume on `/var/lib/postgresql`) on 5433; Mailpit on 1026 (SMTP) and 8026 (web).
2. Publish on the loopback only; make ports overridable.
3. Add `db:up` and `db:down` to the root scripts.

### `2)` Extend the configuration

> The backend refuses to start with an incomplete environment.

1. Add a required `DATABASE_URL` to `config.ts` and `.env.example`.
2. Load `.env` when present in `dev` and the Prisma scripts; CI and containers use real variables.

### `3)` Set up Prisma

> The backend owns a versioned schema.

1. Install `prisma`, `@prisma/client` and `@prisma/adapter-pg` at exactly 7.10.1, with `prisma` as a runtime dependency since the container applies migrations.
2. Approve their build scripts; generate the client into `src/generated/prisma`, ignored by git.
3. Add the better-auth tables (`User`, `Session`, `Account`, `Verification`) with, on `User`: `role` (`READER` by default, `EDITOR`, `ADMIN`), `origin` (created by an administrator, or at a parent's first sign-in), `disabledAt`, `lastLoginAt`.
4. Run `prisma generate` before `typecheck`, `test`, `build` and `dev`, without needing a database.

### `4)` Connect the application

> One client per application instance, closed with it.

1. Create the client in `db.ts` from the configuration and decorate Fastify with it; disconnect on close.
2. Add `GET /api/ready`; leave `GET /api/health` independent of the database.

### `5)` Test against a real database

> Tests never touch development data.

1. Global setup creates and migrates a separate `alpe_test` database; refuse any database whose name does not end in `_test`.
2. Provide `test-app.ts`: valid test configuration, application, table cleanup. Run test files one at a time, and keep `src/testing/` out of the build.
3. Move the existing tests onto it without weakening an assertion.
4. Add PostgreSQL to the backend CI job, and the compose file to Dependabot without PostgreSQL major versions.

### `6)` Document the setup

> A newcomer gets a working backend from the README.

1. Update `README.md` with the services, the migrations and how to run beside another project using ports 3000 and 4000.
2. Update the three memory files: `.env` loading, the `prisma.config.ts` exception, the database needed by `pnpm check`.

## Test acceptance criteria

| Task | Acceptance criteria |
| ---- | ------------------- |
| 1 | `pnpm db:up` succeeds with the DevFest containers running |
| 2 | A missing `DATABASE_URL` stops the process with a message naming it and no value |
| 3 | Migrations apply to an empty database, and an account inserted without a role is a `READER` |
| 4 | With the database down, `/api/ready` answers 503 and `/api/health` 200 |
| 5 | `pnpm check` passes locally and in CI; running the tests leaves the development database unchanged |
| 6 | Following the README on a fresh clone ends with `/api/ready` answering 200 |
