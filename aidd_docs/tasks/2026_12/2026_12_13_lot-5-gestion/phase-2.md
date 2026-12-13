---
status: done
---

# Instruction: Memberships of the year

## Architecture projection

> Tree of the final files from the project root, each folder ending in `/`. ✅ create · ✏️ modify · ❌ delete

```txt
.
├── docs/
│   └── modele-donnees.md ✏️
└── src/
    ├── backend/
    │   ├── prisma/
    │   │   ├── schema.prisma ✏️
    │   │   └── migrations/<date>_memberships/ ✅
    │   └── src/
    │       ├── app.ts ✏️
    │       ├── auth/access.test.ts ✏️
    │       ├── management/
    │       │   ├── memberships.ts ✅
    │       │   ├── member-quality.ts ✅
    │       │   ├── member-quality.test.ts ✅
    │       │   └── double-membership-email.ts ✅
    │       ├── routes/
    │       │   ├── memberships.ts ✅
    │       │   └── memberships.test.ts ✅
    │       └── seed/demo.ts ✏️
    └── frontend/
        ├── e2e/
        │   ├── accessibility.spec.ts ✏️
        │   └── memberships.spec.ts ✅
        ├── playwright.config.ts ✏️
        └── src/
            ├── app/admin/
            │   ├── page.tsx ✏️
            │   ├── adhesions/ ✅
            │   │   ├── page.tsx ✅
            │   │   ├── nouvelle/page.tsx ✅
            │   │   ├── [id]/page.tsx ✅
            │   │   ├── MembershipForm.tsx ✅
            │   │   ├── actions.ts ✅
            │   │   └── read.ts ✅
            │   ├── familles/[id]/page.tsx ✏️
            │   └── relances/page.tsx ✅
            ├── components/admin/screens.ts ✏️
            └── lib/
                ├── api-types.ts ✏️
                └── labels.ts ✏️
```

## Test Scope

| Scenario   | Action | Observable outcome | Actor |
| ---------- | ------ | ------------------ | ----- |
| Setup      | Demonstration memberships over three years: card, cheque waiting, cash received, refunded, a double | Ready | api |
| Happy path | The treasurer opens « Adhésions de l'année », filters « Règlements à recevoir », marks a cheque received | It becomes validated, with the date and who marked it | browser |
| Happy path | The treasurer types a membership by hand for a family | Listed with the origin « Saisie manuelle » | browser |
| Happy path | Member quality on 15 August, 15 September and 15 October for a family that joined last year only, and one that joined for next year in July | Adhérente / À renouveler / Non adhérente; Adhérente all summer | api |
| Edge case  | A second membership for the same family and year | Shown as a double, and the administrators receive one e-mail | api |
| Edge case  | A child at « Autre » | Listed under « Établissements à traiter » | browser |
| Happy path | « Relances » | Families to renew, families that did not rejoin | browser |
| Teardown   | Delete the memberships the tests created | Demonstration data as before | browser |

## Wireframe

```txt
┌──────────────────────────────────────────────────────────────────────┐
│ (1) Adhésions 2026-2027   172 validées · 6 en attente · 4 à recevoir  │
│     [Toutes|Validées|En attente|Règlements à recevoir|Doubles|Autre]  │
│     [Nouvelle adhésion]                                              │
├──────────────────────────────────────────────────────────────────────┤
│ (2) Famille · date · tarif · mode · statut · règlement   [Reçu]       │
│ (3) Adhésions 1 à 20 sur 188               [Précédentes][Suivantes]  │
└──────────────────────────────────────────────────────────────────────┘
```

1. The year, its counts, and the tabs of mock-up 17.
2. One membership per line; « Reçu » marks a cheque or cash received, a plain form.
3. Pagination.

## Tasks to do

### `1)` Model and rules

> One membership per family and year, normally.

1. `Membership`: family, year, date, unique HelloAsso reference, status, payment means, rate, fee, donation, payment received (date, by whom), payer e-mail, origin, comment.
2. Member quality and path computed from the memberships and the date in Paris, the calendar of `modele-donnees.md`; double memberships computed, and mailed once to the active administrator accounts.

### `2)` Screens

> Mock-up 17, and the family record's history.

1. « Adhésions de l'année » with its tabs, « Reçu », manual entry and record; the history and quality on the family record; the dashboard gets the management alerts each right opens (payments to receive, doubles, « Autre » schools), later phases adding theirs.
2. « Relances »: families to renew and families that did not rejoin; the candidates without a fee join it in phase 6.

## Test acceptance criteria

| Task | Acceptance criteria |
| ---- | ------------------- |
| 1 | Quality follows the 1 July, 1 September and 1 October rules; a double is shown and mailed once |
| 2 | A cheque marked received validates its membership, with and without JavaScript, and the log names who did it |

- A membership waiting for its cheque does not make a member: only validated ones count for quality and path; a double counts the pending and validated ones.
- « Relances » shows one list, titled « À renouveler » until 30 September of the year and « Non réadhérentes » afterwards: the same families, seen before and after the deadline.
- Only a membership typed by hand can be deleted; a family that joined can no longer be deleted (409 `has_memberships`).
