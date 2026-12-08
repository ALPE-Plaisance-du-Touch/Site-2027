---
objective: "Editors keep the schools up to date, the members of the current bureau manage school years and mandates through their mandate alone, and the public site and the management side can both build on this shared data."
status: in-progress
---

# Plan: Lot 2, shared reference data

Source: `docs/architecture.md`, section « Lots », item 2, with « Référentiel » and « Droits déduits » of `docs/modele-donnees.md`, the screens of `docs/arborescence-ecrans.md` and mock-up 21 « Équipe et mandats ». Settled by Julien on 8 December 2026: a minimal guardian record from this lot, heads of list managed in « Élections » (lot 5) and not as mandates, the bureau right derived from this lot.

## Phases

| #   | Phase | File | Depends on |
| --- | ----- | ---- | ---------- |
| 1   | School years API and corrected documents | [`phase-1.md`](./phase-1.md) | none |
| 2   | Schools API | [`phase-2.md`](./phase-2.md) | 1 |
| 3   | Guardians and mandates API | [`phase-3.md`](./phase-3.md) | 1, 2 |
| 4   | Right derived from the bureau | [`phase-4.md`](./phase-4.md) | 3 |
| 5   | School years and schools screens | [`phase-5.md`](./phase-5.md) | 1, 2, 4 |
| 6   | Team and mandates screens | [`phase-6.md`](./phase-6.md) | 3, 4, 5 |
| 7   | Handover on dev-j | [`phase-7.md`](./phase-7.md) | 6 |

## External sources

| URL | What it settled |
| --- | --------------- |
| https://github.com/prisma/web/blob/main/apps/docs/content/docs/orm/data-modeling/relational-databases.mdx | `onDelete: SetNull` needs an optional key, `Restrict` blocks the deletion |

## Impact

| Category | Verdict and evidence | Handled in |
| -------- | -------------------- | ---------- |
| runtime: time zone | Validated: the production image (`node:24-alpine`) gives 31 August 2027 at 21:59:59 UTC and 1 September one second later for `Europe/Paris` | 1 |
| runtime: database | Four additive migrations, applied by dev-j at each merge. Unverified there until the merge; a failed one blocks the start, and dev-j holds demonstration data only | 1, 2, 3, 4, 7 |
| runtime: real data | Missing and not needed: schools, years and mandates are taken over in lot 6. Until then, dev-j and the tests use demonstration data | 4 |
| regression: access rules | High stakes, well covered: `access.test.ts` checks every route for every caller and fails on a missing one. It gains a bureau caller in the phase that adds the right | 4 |
| regression: administration | Medium. `requireRole` and `screensFor` change, and 53 browser tests cover the screens, their rights and their accessibility | 5 |
| architecture | A right may now come from data, not only from the stored role. It is still decided in `access.ts` alone, and read from the database at each request | 4 |
| documentation | `docs/architecture.md` says that the public site starts in lot 2 (it is lot 4), and `docs/objectifs-techniques.md` numbers its remaining items after a former list of lots. The model and the screens list still make heads of list a mandate | 1, 2, 3, 4, 7 |

## Rules

| Rule | Why it applies |
| ---- | -------------- |
| Every route declares its schemas and `config.access`; rights are decided in `access.ts` only | Many new routes, and a new kind of right |
| No scope on a route that manages tokens or sign-ins | Extended here to mandates and guardians: writing a mandate grants a right |
| Writes go through `writeWithAudit`; audit lines hold no name or address | Guardians, and the name of a school's head |
| Every security and business rule gets a test on the observable result | Year status, school attachment, consent, derived right |
| No personal data without a purpose and a retention period | Guardians are the first data about parents |
| What is calculated is not stored | Status, label and dates of a year |
| Every page under `/admin` checks its right itself, forms work without JavaScript, from 320 px, RGAA 4.1 AA | Every new screen |
| Style with tokens only, icons from Font Awesome 6, the word « back-office » never on screen | Every new screen |
| Commit, push and change external services only when asked | Each delivery |

## Decisions

| Decision | Why |
| -------- | --- |
| A school year stores its first calendar year only, which never changes; label, dates and status are calculated, in Paris time | Two years can neither overlap nor be in progress together, nothing has to be switched in September, and moving a past year cannot bring its mandates back to life |
| A guardian record starts with first name, last name and e-mail address, without a family | Lot 5 adds the family, phone and job to the same record: mandates are not touched again |
| A mandate outlives the person: deleting a guardian leaves the function without name, notes or function address | The model keeps functions without limit and people for a limited time |
| A mandate ends at once, never at a future date; it stays in the archive but gives no right and is not published. Deletion is for entry errors | Someone who leaves in January did hold the function |
| Display consent is never carried over to the next year | The model asks for it mandate by mandate |
| A route accepts several kinds of caller, such as « editor or bureau » | Lot 5 adds the treasury and the heads of list the same way |
| The link between an account and a guardian is set by an administrator only, and only an administrator may rename or delete a linked guardian. Lot 5 adds the automatic link of a parent who signs in with a known address | The link hands over every right derived from the mandates, and reusing the record for someone else would hand them to the wrong account |
| API tokens never receive a guardian's name, not even through the audit log | No scope opens guardians, so no other route may reveal them |
| Photos and rich text of schools and mandates wait for lot 3, public reads for lot 4 | They need the media library, the editor and the public pages |
