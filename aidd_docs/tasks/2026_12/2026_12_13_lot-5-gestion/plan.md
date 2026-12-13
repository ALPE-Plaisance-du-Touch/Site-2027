---
objective: "The association manages its families, memberships, HelloAsso notifications, duplicates, elections, messaging channels data, attendance and yearly archive in the site, with retention applied by itself, and each family reads and corrects its own record in « Ma famille », so that NocoDB and the n8n membership workflows can be switched off."
status: in-progress
---

# Plan: Lot 5, management

Source: `docs/architecture.md`, section « Lots », item 5 (families, guardians, children, memberships, elections, channels; HelloAsso notifications; API for the external workflows; management screens; retention purges), with « Gestion » of `docs/modele-donnees.md`, `docs/regles-metier-workflows.md` (workflows 1 to 4, synthesis a to f), « Gestion » and « Espace adhérent » of `docs/arborescence-ecrans.md`, mock-ups 0 and 17 to 23. Settled by Julien on 13 December 2026: « Ma famille » is part of this lot, as its last phase; of the derived profiles, only the head of list; the weekly HelloAsso reconciliation is coded and tested against a fake API, and runs once the credentials are set; « Présences » and the annual archive are in; the audit log records which field a membership changed, never its values; scheduled work runs inside the backend.

## Phases

| #   | Phase | File | Depends on |
| --- | ----- | ---- | ---------- |
| 1   | Families, guardians and children | [`phase-1.md`](./phase-1.md) | none |
| 2   | Memberships of the year | [`phase-2.md`](./phase-2.md) | 1 |
| 3   | HelloAsso notifications and proposed changes | [`phase-3.md`](./phase-3.md) | 2 |
| 4   | Scheduled jobs and HelloAsso reconciliation | [`phase-4.md`](./phase-4.md) | 3 |
| 5   | Duplicates | [`phase-5.md`](./phase-5.md) | 2 |
| 6   | Elections and heads of list | [`phase-6.md`](./phase-6.md) | 2 |
| 7   | Messaging channels API | [`phase-7.md`](./phase-7.md) | 6 |
| 8   | Attendance, annual archive and retention | [`phase-8.md`](./phase-8.md) | 4, 5, 6, 7 |
| 9   | Ma famille | [`phase-9.md`](./phase-9.md) | 2, 8 |
| 10  | Handover on dev-j | [`phase-10.md`](./phase-10.md) | 9 |

## External sources

| URL | What it settled |
| --- | --------------- |
| https://dev.helloasso.com/docs/notification-exemple | Order and Payment notifications carry `eventType` and `data`, items with `id`, `type`, `state` and `customFields`; the shapes the endpoint keeps accepting as the n8n webhook does |
| https://dev.helloasso.com/reference/get_organizations-organizationslug-forms-formtype-formslug-orders | The orders of a form, paged, for the weekly reconciliation; access by OAuth2 client credentials |

## Impact

| Category | Verdict and evidence | Handled in |
| -------- | -------------------- | ---------- |
| runtime: HelloAsso | Unverified: the notification URL is set at HelloAsso by a person, and the API credentials do not exist yet (`regles-metier-workflows.md` f.1). The endpoint is tested with the recorded shapes; the reconciliation with a fake API, active only when `HELLOASSO_CLIENT_ID` and `HELLOASSO_CLIENT_SECRET` are set | 3, 4 |
| runtime: scheduled work | Observed: `retention/retention.ts` runs once at start and every 24 h with `setInterval`, with no record of its runs. Weekly and yearly jobs need a run record, so that a restart neither skips nor repeats them | 4, 8 |
| runtime: e-mail | Observed: the mailer serves sign-in and contact messages (`mail/mailer.ts`); a double membership mails the administrators, and parents receive sign-in links | 2, 9 |
| runtime: messaging workflows | Unverified: the n8n workflows 5 to 8 must be pointed at the new API by Julien; the site only stores and serves (`regles-metier-workflows.md` e) | 7, 10 |
| regression: guardians and mandates | Medium, observed: the guardian gains a family, phone and occupation, and the retention of guardians without a family changes; `guardians.test.ts`, `mandates.test.ts`, `retention` tests and the browser journeys of `mandates.spec.ts` cover today's behaviour | 1, 8 |
| regression: sign-in | High, observed: `auth/auth.ts` refuses any address without an account (`disableSignUp`); parents must sign in without one. Sign-in tests (`auth.test.ts`, `sign-in.spec.ts`) lock the current behaviour before the change | 9 |
| regression: access rules | Covered: `access.test.ts` fails on any new route missing from its table; new grants (treasury, head of list, family) get their rows | 1, 6, 9 |
| regression: contact form | Medium, observed: messages about a school go to the general address (`contact/messages.ts`, « lot 5 » comment); they now go to the list's addresses | 6 |
| architecture | The API gains its first incoming webhook with a secret in its address, its first outgoing calls to a third party, a job runner with recorded runs, and accounts for parents that hold no administration role | 3, 4, 9 |
| documentation | `modele-donnees.md` (every new entity, the field-only audit rule, retention), `architecture.md` (open question settled, « État actuel »), `regles-metier-workflows.md` (what the site now applies), `deploiement.md` (HelloAsso variables and URL, n8n switch), `arborescence-ecrans.md` if a screen moves | 1 to 10 |

## Rules

| Rule | Why it applies |
| ---- | -------------- |
| Every route declares its schemas and `config.access`; a scope only when a program may call it | Management routes, the HelloAsso webhook, the channels API for n8n |
| Writes go through `writeWithAudit` (`writeMandates` for guardians); audit lines hold identifiers and field names, never a name, an address or a phone | Every family, membership, merge and change |
| Collect no personal data without a declared purpose and a retention period | Phones, occupations, children, payer e-mails, channel requests and gaps |
| Never log secrets or personal data; never return internal error details | Notification bodies, HelloAsso credentials, webhook token |
| Every security and business rule gets a test on the observable result | Matching rules, statuses, member quality, merges, conformity, purges |
| Forms work without JavaScript; every admin page calls `requireAccess` and is listed in `screens.ts` | Every management screen and « Ma famille » |
| Commit, push and open pull requests per phase; merge, tag and change external services only when Julien agrees | Each delivery, the HelloAsso URL, the n8n switch |

## Decisions

| Decision | Why |
| -------- | --- |
| A family is a record of its own, holding at most two guardians and its children; the guardian of lot 2 gains a family, phone (stored normalised) and occupation, and keeps its mandates | One person, one record: mandates, candidates, memberships and channels all point at the same guardian |
| Member quality and family path are computed on read, never stored | `modele-donnees.md` principle 3; the calendar rules (1 July, 1 September, 1 October) stay true without a job |
| The treasury right comes from a treasurer or deputy treasurer mandate of the year, and opens memberships and families; the bureau opens all of management | `regles-metier-workflows.md` f.2 and `arborescence-ecrans.md` « Qui voit quoi » |
| The HelloAsso endpoint answers as the n8n webhook does, archives every notification first, and checks a secret in its address; processing is idempotent on the item id and never moves a status backwards | Switching HelloAsso from n8n to the site is a change of address only (`architecture.md`) |
| A membership that changes a record of a parent whose address is the payer's applies at once; otherwise each difference becomes a proposed change. The audit log names the field, never the values | Decided on 1 December and 13 December 2026 |
| Scheduled work runs in the backend, each job recording its runs in the database under a lock, so that one run happens per period whatever the restarts | Decided on 13 December 2026; testable, nothing to set in Coolify |
| The channels of the messaging service are data and an API only: no rule of workflows 5 to 8 and no screen in the site | `regles-metier-workflows.md` e |
| Every date rule (member quality, job periods, the 25 June archive, retention) is read in Europe/Paris | One calendar for the association, as the school year of lot 2 |
| No Slack: an unknown notification type, a processing error and a double membership show on the back-office dashboard and in « Notifications HelloAsso »; the double membership and an error are also mailed to the active administrators | `regles-metier-workflows.md` c: no personal data in Slack; the back-office replaces the spreadsheet and its messages |
| A merge moves attendance with every other link, in the same transaction | Workflow 4 blocked it only because it could not move it safely; one transaction can |
| Parents sign in with the address of their record, by link, without an account made beforehand: an account without an administration role is created at their first sign-in, and opens « Ma famille » only | `arborescence-ecrans.md` « Espace adhérent » |
