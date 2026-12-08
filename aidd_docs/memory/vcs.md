# VCS

## Platform

- GitHub, `ALPE-Plaisance-du-Touch/Site-2027`, reached with `gh`.

## Branches

- `feature/*` -> `dev-j` by merge, `dev-j` -> `dev` by squash, `dev` -> `main` by squash.
- After a squash, merge back without squash: `main` -> `dev` (by pull request), then `dev` -> `dev-j`.
- `hotfix/*` starts from `main` and returns to it by pull request.
- `dev` is the beta environment, not a development one; `main` is production. `dev` does not exist until the beta has a host.
- Every push to `dev-j`, merges included, deploys https://dev-j.site.alpe-plaisance.org.

## Commits

- Conventional Commits in English, scoped by app or folder: `feat(frontend): …`, `docs(design-system): …`.

## Versions and tags

- Rules: "Promotions, versions et tags" in `docs/architecture.md`.
- Both apps carry the same version, bumped on `dev-j` and checked by `scripts/check-versions.mjs`.

## Pull requests

- `main` changes by pull request only, with every CI check green (GitHub ruleset "Protect main", no bypass). `dev` will get the same.
- Dependabot reads `.github/dependabot.yml` on `main`: a change made on `dev-j` applies after a promotion.

## Agent may

- AI should auto commit: never, only when asked.
- Push, open a pull request or merge: only when asked.
