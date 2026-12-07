# Architecture

`docs/` is the reference, in French. Change a decision there first; this file never restates one.

## Where to look

| Question | Document |
| --- | --- |
| Decisions and reasons, roles, environments, work packages | `docs/architecture.md` |
| Security, accessibility, performance and GDPR targets | `docs/objectifs-techniques.md` |
| Entities, derived rights, retention | `docs/modele-donnees.md` |
| NocoDB structure to migrate | `docs/modele-donnees-existant.md` |
| Screens and routes | `docs/arborescence-ecrans.md` |

## Config

- Backend: add a variable to the schema in `src/backend/src/config.ts` and to `src/backend/.env.example`. Nothing else in the application reads `process.env`; `prisma.config.ts` does, for the Prisma CLI only.
- An invalid backend environment stops the process, naming the variables and never their values.
- Frontend: declare a variable in `src/frontend/.env.example`.

## Dependencies

- Browser -> frontend origin only. The frontend relays `/api` to the backend through a rewrite in `src/frontend/next.config.ts`.
- Neither app imports code from the other, nor from `design-system/`.

## Gotchas

- `BACKEND_URL` is read when the frontend builds, not when it starts.
- `pnpm dev` and the Prisma CLI load `src/backend/.env`; `pnpm start` and the tests do not.
- The Prisma client is generated into `src/backend/src/generated/`, ignored by git. Prisma stays on 7: better-auth does not support 8, which npm already tags as latest.
