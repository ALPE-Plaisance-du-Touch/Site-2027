# Architecture

`docs/` is the reference, in French. Change a decision there first; this file never restates one.

## Where to look

| Question | Document |
| --- | --- |
| Decisions and reasons, roles, environments, work packages | `docs/architecture.md` |
| Security, accessibility, performance and GDPR targets | `docs/objectifs-techniques.md` |
| Entities, derived rights, retention | `docs/modele-donnees.md` |
| NocoDB structure to migrate | `docs/modele-donnees-existant.md` |
| Containers, backups, rollback | `docs/deploiement.md` |
| Screens and routes | `docs/arborescence-ecrans.md` |

## Config

- Backend: add a variable to the schema in `src/backend/src/config.ts` and to `src/backend/.env.example`. Nothing else in the application reads `process.env`; `prisma.config.ts` does, for the Prisma CLI only.
- An invalid backend environment stops the process, naming the variables and never their values.
- Frontend: declare a variable in `src/frontend/.env.example`.
- Either: pass it in both `docker-compose.dev.yml` and `docker-compose.prod.yml`, or the container never sees it. Mark it `:?` only when the build needs it: Coolify withholds secrets from the build, which reads the whole file.

## Dependencies

- Browser -> frontend origin only. The frontend relays `/api` to the backend through a rewrite in `src/frontend/next.config.ts`.
- Neither app imports code from the other, nor from `design-system/`.

## Gotchas

- `BACKEND_URL`, `BASE_URL` and `ALLOW_INDEXING` are read when the frontend builds and again when it runs.
- A failed migration is not rolled back, and blocks every later start, older versions included.
- `pnpm dev` and the Prisma CLI load `src/backend/.env`; `pnpm start` and the tests do not.
- The Prisma client is generated into `src/backend/src/generated/`, ignored by git. Prisma stays on 7: better-auth does not support 8, which npm already tags as latest.
