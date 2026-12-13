---
status: done
---

# Instruction: Ma famille

## Architecture projection

> Tree of the final files from the project root, each folder ending in `/`. ✅ create · ✏️ modify · ❌ delete

```txt
.
├── docs/
│   ├── architecture.md ✏️
│   └── modele-donnees.md ✏️
└── src/
    ├── backend/
    │   ├── prisma/
    │   │   ├── schema.prisma ✏️
    │   │   └── migrations/<date>_family_accounts/ ✅
    │   └── src/
    │       ├── app.ts ✏️
    │       ├── auth/
    │       │   ├── auth.ts ✏️
    │       │   ├── auth-family.test.ts ✅
    │       │   ├── access.ts ✏️
    │       │   ├── access.test.ts ✏️
    │       │   └── session.ts ✏️
    │       ├── management/my-family.ts ✅
    │       ├── routes/
    │       │   ├── my-family.ts ✅
    │       │   ├── my-family.test.ts ✅
    │       │   └── settings.ts ✏️
    │       └── settings/settings.ts ✏️
    └── frontend/
        ├── e2e/
        │   ├── accessibility.spec.ts ✏️
        │   └── my-family.spec.ts ✅
        ├── playwright.config.ts ✏️
        └── src/
            ├── app/
            │   ├── (site)/ma-famille/ ✅
            │   │   ├── page.tsx ✅
            │   │   ├── FamilyEditForm.tsx ✅
            │   │   └── actions.ts ✅
            │   ├── admin/layout.tsx ✏️
            │   ├── admin/reglages/SettingsForm.tsx ✏️
            │   └── connexion/confirmer/page.tsx ✏️
            ├── components/site/
            │   ├── PhoneMenu.tsx ✏️
            │   └── SiteHeader.tsx ✏️
            └── lib/
                ├── access.ts ✏️
                └── api-types.ts ✏️
```

## Test Scope

| Scenario   | Action | Observable outcome | Actor |
| ---------- | ------ | ------------------ | ----- |
| Setup      | A member family with two parents, one without an account | Ready | api |
| Happy path | A parent asks a link with the address of the record, opens it | Signed in, lands on « Ma famille »: membership state without the amount, both parents, the children, the retention notice | browser |
| Happy path | The parent changes their phone and a child's school, with and without JavaScript | Saved at once; the log names the fields, without values | browser |
| Happy path | « Inviter le parent 2 » | Parent 2 receives a sign-in link | browser |
| Happy path | The family is a member and the invitation link of the members' group is set | The link shows; otherwise it does not | browser |
| Edge case  | An address unknown to every record, a family past its retention | Same answer as any other address, no account created | api |
| Edge case  | A parent opens /admin | Refused | browser |
| Edge case  | A family that has not rejoined | Offered to join for the year of the membership page | browser |
| Teardown   | Delete the accounts the tests created and restore the record | Demonstration data as before | api |

## Wireframe

```txt
┌──────────────────────────────────────────────────────────────────────┐
│ (1) Chrome · [Ma famille]                                             │
├──────────────────────────────────────────────────────────────────────┤
│ (2) Ma famille ~~~~                                                   │
│     Adhésion 2026-2027 : à jour          [Adhérer / Renouveler]       │
├───────────────────────────────────┬──────────────────────────────────┤
│ (3) Parent 1 : coordonnées        │ (4) Enfants : établissement,      │
│     [Modifier]                    │     niveau  [Ajouter] [Retirer]   │
│     Parent 2 : …  [Inviter]       │                                   │
├───────────────────────────────────┴──────────────────────────────────┤
│ (5) Groupe WhatsApp des adhérents → (si adhérente et lien renseigné)  │
│ (6) Vos données sont conservées jusqu'au … · Confidentialité          │
└──────────────────────────────────────────────────────────────────────┘
```

1. The public chrome; « Ma famille » joins the header once signed in.
2. Membership state of the year, never the amount, and the call to join or renew.
3. Parents, each editable by a parent of the family; the second invited.
4. Children: school or free text, level, added or removed.
5. The members' group link from the settings, for member families only.
6. Retention date and privacy link.

## Tasks to do

### `1)` Sign-in of parents

> No account made beforehand.

1. A link asked with the address of a guardian whose family is kept creates an account without an administration role at its first use; the answer is the same for any address; parents never open `/admin`.

### `2)` Page

> Mock-up 0.

1. `/ma-famille`: state, parents, children, invitation, the members' group link (a new setting), retention notice; edits applied at once and logged by field.

## Test acceptance criteria

| Task | Acceptance criteria |
| ---- | ------------------- |
| 1 | A parent signs in with the record's address; an unknown address gets the same answer and no account |
| 2 | A parent changes their own family only, with and without JavaScript, and never sees an amount |

- A parent's account has the reader role and the origin « first sign-in of a parent »; its rights come from its family only (`FAMILY` grant), which the administrator role does not open. Opening `/admin`, a parent lands on « Ma famille »; any other page of the administration refuses them.
- The address of a parent who signs in is changed by the association only; the other parent's address is changed from « Ma famille ».
- The header shows « Ma famille » from the session cookie alone, without a call: the page itself says when the account has no family.
- The members' group link is a new setting, never in the public settings.
- `architecture.md` « État actuel » is brought up to date at the handover, phase 10.
