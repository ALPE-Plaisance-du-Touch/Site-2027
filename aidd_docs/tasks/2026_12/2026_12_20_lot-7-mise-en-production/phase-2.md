---
status: in-progress
---

# Instruction: Umami audience measurement

## Architecture projection

> Tree of the final files from the project root, each folder ending in `/`. ✅ create · ✏️ modify · ❌ delete

```txt
.
├── docker-compose.dev.yml ✏️
├── docker-compose.prod.yml ✏️
├── scripts/backup-db.sh ✏️
├── docs/
│   ├── deploiement.md ✏️
│   ├── objectifs-techniques.md ✏️
│   └── pages-legales/politique-de-confidentialite.md ✏️
├── aidd_docs/memory/
│   ├── codebase-map.md ✏️
│   └── ecosystem.md ✏️
└── src/frontend/
    ├── .env.example ✏️
    ├── next.config.ts ✏️
    ├── e2e/site.spec.ts ✏️
    └── src/
        ├── app/(site)/layout.tsx ✏️
        └── components/site/Audience.tsx ✅
```

## Test Scope

| Scenario | Action | Observable outcome | Actor |
| -------- | ------ | ------------------ | ----- |
| Setup | With Julien's agreement, Umami deployed with dev-j, its dashboard on an address of its own, the site `dev-j.site.alpe-plaisance.org` declared in it, its identifier in `UMAMI_WEBSITE_ID` | Ready | system |
| Happy path | Open a public page of dev-j | The script loads from the site's origin with the nonce; the visit reaches the dashboard; no cookie, no request to another origin, no CSP refusal | browser |
| Happy path | Open an administration page | No script, no visit counted | browser |
| Edge case | `UMAMI_WEBSITE_ID` unset (local, tests) | No script tag at all; the pages weigh what they weighed | browser |
| Edge case | Refuse the measurement from the privacy policy | Later visits from that browser are not counted | browser |
| Edge case | An event older than 13 months | Deleted, by Umami or by a scheduled task | system |
| Teardown | None: dev-j keeps Umami | Dashboard reachable to Julien only | system |

## Tasks to do

### `1)` The container

> Each environment can run Umami beside the site, on its own database.

1. An `umami` service in `docker-compose.dev.yml` and `docker-compose.prod.yml`: pinned image, `APP_SECRET`, renamed script and collection endpoint; the dashboard joins the `coolify` network, and the frontend reaches the collection on the environment's private network.
2. Its database and role in the environment's PostgreSQL: the `alpe` volume already exists on dev-j, so a one-shot service (or the Umami start) creates them when missing, with a password of their own; check first that the pinned Umami supports PostgreSQL 18.
3. `scripts/backup-db.sh` backs up the Umami database too, or `deploiement.md` says why it is not kept.
4. The variables in `deploiement.md`, with their « build » column, and the dashboard's address.

### `2)` Relay and script

> Visitors only ever talk to the site.

1. `next.config.ts` relays the script and the collection endpoint, and nothing else of Umami; `proxy.ts` lets both paths through untouched, as it does `/api`.
2. The relayed collection passes the visitor's address (`X-Forwarded-For`) so that Umami tells visitors apart without storing it.
3. `Audience.tsx` adds the script with the request nonce and `data-host-url` on the site, in the public layout only, when `UMAMI_WEBSITE_ID` is set.
4. `site.spec.ts`: without the identifier, no script.

### `3)` Retention and refusal

> The audience data hold to what the policy says.

1. Check whether Umami deletes events after a period; if not, a scheduled deletion after 13 months, described in `deploiement.md`.
2. The refusal described in the privacy policy, and how it works.
3. Check the setup against the CNIL conditions for audience measurement exempt from consent, and record the verdict in `objectifs-techniques.md`; if it fails, Julien decides between a change of setup and a consent banner before going on.

### `4)` Try it on dev-j

> The measurement works outside this computer.

1. With Julien's agreement, deploy, create the dashboard account and the site, set the identifier.
2. Run the scenarios above on dev-j; `pnpm test:performance` still passes.

## Test acceptance criteria

| Task | Acceptance criteria |
| ---- | ------------------- |
| 1 | Both Compose files start Umami on its own database, created on an existing volume; its dashboard answers only on its own address; the backup holds it or says why not |
| 2 | A public page loads the script from the site's origin under the CSP; the administration never does; without the identifier nothing changes |
| 3 | Events older than 13 months are gone; a refusal stops the counting; the CNIL verdict is recorded, exempt or not |
| 4 | A visit to dev-j shows on the dashboard, with no cookie and no third-party request; the performance budgets hold |
