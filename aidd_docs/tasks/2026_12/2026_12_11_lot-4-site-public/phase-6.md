---
status: done
---

# Instruction: Home, membership and contact

## Architecture projection

> Tree of the final files from the project root, each folder ending in `/`. ✅ create · ✏️ modify · ❌ delete

```txt
.
└── src/
    └── frontend/
        ├── e2e/
        │   ├── accessibility.spec.ts ✏️
        │   ├── performance.spec.ts ✏️
        │   └── contact.spec.ts ✅
        ├── playwright.config.ts ✏️
        └── src/
            └── app/
                └── (site)/
                    ├── page.tsx ✏️
                    ├── adhesion/ ✅
                    │   └── page.tsx ✅
                    └── contact/ ✅
                        ├── page.tsx ✅
                        ├── actions.ts ✅
                        └── ContactForm.tsx ✅
```

## Test Scope

| Scenario   | Action | Observable outcome | Actor |
| ---------- | ------ | ------------------ | ----- |
| Setup      | Demonstration content, a school year with its fee and HelloAsso form, the settings | Ready | browser |
| Happy path | Open the home page | Hook and call to join, key figures, the actions, next events, latest news, the schools, membership banner | browser |
| Happy path | Open `/adhesion` before and after 1 July | The current year, then the next one, with its fee and the button to its HelloAsso form | browser |
| Happy path | Send the contact form with and without JavaScript, from an action's button | « Message envoyé »; the message reaches Mailpit at the action's addresses, the general one in copy | browser |
| Edge case  | A missing e-mail, an empty message | Explained next to each field, what was typed kept | browser |
| Edge case  | Too many messages from one address | Explained above the form, nothing sent | browser |
| Edge case  | A year without fee or HelloAsso form | The membership page says when it opens, without a dead button | browser |
| Teardown   | Delete the messages the tests sent | Inbox as before | browser |

## Wireframe

```txt
┌──────────────────────────────────────────────────────────────────────┐
│ (1) Chrome                                                           │
├──────────────────────────────────────────────────────────────────────┤
│ (2) Accroche ~~~~              [Adhérer]  [Découvrir nos actions]    │
├──────────────────────────────────────────────────────────────────────┤
│ (3) chiffre │ chiffre │ chiffre │ chiffre                            │
├──────────────────────────────────────────────────────────────────────┤
│ (4) Nos actions  [carte] [carte] [carte] [carte] [carte]             │
├───────────────────────────────────┬──────────────────────────────────┤
│ (5) Prochains rendez-vous         │ (6) Dernières actualités         │
├───────────────────────────────────┴──────────────────────────────────┤
│ (7) Les établissements  [chip] [chip] [chip] …                       │
├──────────────────────────────────────────────────────────────────────┤
│ (8) Bandeau d'adhésion : cotisation de l'année     [Adhérer]         │
└──────────────────────────────────────────────────────────────────────┘
┌──────────────────────────────────────────────────────────────────────┐
│ (9) Nous écrire ~~~~                                                 │
│     Nom [__________]   E-mail [__________]                           │
│     Sujet [Bourse aux vêtements ▾]                                   │
│     Message [_______________________________]                        │
│     Utilisation de vos données : …                    [Envoyer]      │
└──────────────────────────────────────────────────────────────────────┘
```

1. Chrome of phase 3.
2. Hero, mock-up 1: the hook, the swoosh of the page, join and discover.
3. Key figures of the association, from the settings or the demonstration.
4. The actions as cards, in their order.
5. The next three public events.
6. The latest three news.
7. The schools as chips, to their pages.
8. Membership banner with the fee of the year joined.
9. Contact, mock-up 8: name, e-mail, subject (actions, general topics; schools sent to the general address for now), message, what we do with the data and for how long.

## Tasks to do

### `1)` Home page

> Mock-up 1, replacing the temporary page.

1. Hero, key figures, actions, next events, latest news, schools and membership banner, within the performance budget.

### `2)` Membership

> Mock-up 7, following the calendar.

1. Why join, the fee of the year joined, the button to its HelloAsso form, cheque or cash; the switch on 1 July.

### `3)` Contact

> Mock-up 8, without a third-party service.

1. Form in plain HTML through a Server Action; subject pre-filled by `?sujet=`; hidden field and filling time sent to the API.
2. Outcome and errors next to their fields, the data notice of the message's retention.

## Test acceptance criteria

| Task | Acceptance criteria |
| ---- | ------------------- |
| 1 | The home page holds the parts of mock-up 1 and stays within the Lighthouse budgets |
| 2 | The year offered follows the 1 July switch, and no button leads nowhere |
| 3 | A message reaches the right addresses with and without JavaScript, and refused ones say why |

- Lighthouse on the home page, 12 December 2026: LCP 2.1 s, CLS 0, weights within budget; the performance score is 0.87, a warning below 0.9, from 410 ms of blocking time. Phase 7 measures every template and looks at it.
- The 1 July switch is tested on the API (`public.test.ts`); the browser test checks the page follows the year the API gives, and that no HelloAsso button shows without a form.
- The form heading is « Nous écrire »: « Votre message » would give the form and its text field the same name.
