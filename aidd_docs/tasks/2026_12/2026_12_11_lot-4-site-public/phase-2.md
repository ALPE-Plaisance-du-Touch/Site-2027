---
status: pending
---

# Instruction: Settings, contact messages and team photos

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
    │   │   └── migrations/
    │   │       └── <timestamp>_settings_messages/ ✅
    │   └── src/
    │       ├── app.ts ✏️
    │       ├── audit/
    │       │   └── audit.ts ✏️
    │       ├── auth/
    │       │   └── access.test.ts ✏️
    │       ├── contact/ ✅
    │       │   ├── messages.ts ✅
    │       │   └── contact-email.ts ✅
    │       ├── content/
    │       │   └── media-uses.ts ✏️
    │       ├── mail/
    │       │   └── mailer.ts ✏️
    │       ├── reference/
    │       │   └── mandates.ts ✏️
    │       ├── routes/
    │       │   ├── settings.ts ✅
    │       │   ├── settings.test.ts ✅
    │       │   ├── contact.ts ✅
    │       │   ├── contact.test.ts ✅
    │       │   ├── mandates.ts ✏️
    │       │   ├── mandates.test.ts ✏️
    │       │   └── media.ts ✏️
    │       └── seed/
    │           └── demo.ts ✏️
    └── frontend/
        ├── e2e/
        │   ├── accessibility.spec.ts ✏️
        │   └── messages.spec.ts ✅
        └── src/
            ├── app/
            │   └── admin/
            │       ├── page.tsx ✏️
            │       ├── reglages/ ✅
            │       ├── messages/ ✅
            │       └── mandats/
            │           └── MandateForm.tsx ✏️
            ├── components/
            │   └── admin/
            │       ├── Notice.tsx ✏️
            │       └── screens.ts ✏️
            └── lib/
                ├── api-types.ts ✏️
                └── labels.ts ✏️
```

## Test Scope

| Scenario   | Action | Observable outcome | Actor |
| ---------- | ------ | ------------------ | ----- |
| Setup      | Actions with and without contact addresses, the general address set, a `MemoryMailer` | Ready | api |
| Happy path | Send a message about an action | Stored « à traiter »; mailed to its addresses with the general address in copy; the reply goes to the sender | api |
| Happy path | Send a message about a school, then about a general topic | Both mailed to the general address only | api |
| Happy path | An editor opens the inbox, reads a message and marks it handled | Listed under « Traités », with who handled it and when; the dashboard counts the messages to handle | browser |
| Happy path | An administrator sets the general address, the social links and the role addresses | Saved, journaled, read by the public routes | browser |
| Happy path | Give a mandate a photo, with and without its consent | `/api/public/team` shows the photo only with the consent | api |
| Edge case  | Six messages from one address in 15 minutes; the hidden field filled; sent in under three seconds | Refused, nothing stored nor mailed | api |
| Edge case  | No general address set | The message is stored, and the inbox says that nobody was mailed | api |
| Edge case  | A reader, a token, an anonymous visitor reach the inbox and the settings | 403 or 401; no scope opens them | api |
| Teardown   | `resetDatabase` between tests; the browser test deletes its messages | Baseline | system |

## Wireframe

```txt
┌───────────────┬──────────────────────────────────────────────────────────┐
│ (1) Menu      │ (2) Messages de contact · 3 à traiter                    │
│  Contenu      ├──────────────────────────────────────────────────────────┤
│   …           │ (3) À traiter | Traités     Sujet [▾]                    │
│   Messages    ├──────────────────────────────┬───────────────────────────┤
│  Technique    │ (4) De · Sujet · Reçu le     │ (5) Message               │
│   Réglages    │  Camille · Bourse · 10 déc.  │  De, e-mail, sujet, date  │
│               │  …                           │  texte                    │
│               │                              │  Envoyé à : …             │
│               │ (6) Messages 1 à 20 sur 34   │  [Marquer comme traité]   │
└───────────────┴──────────────────────────────┴───────────────────────────┘
```

1. Menu: « Messages » under « Contenu », « Réglages » under « Technique ».
2. Header: title and the count to handle.
3. Tabs and subject filter, kept in the address.
4. List: sender, subject, date; the open message is marked.
5. Detail: the message, the addresses it was sent to, and the button to mark it handled. A page of its own on a phone.
6. Pagination.

## Tasks to do

### `1)` Settings

> Set once by an administrator, read by the whole site.

1. A single settings record: general contact address, role addresses per function of the bureau, the association's key figures for the home page (value, label, optional sub-label, four at most), Facebook, Instagram and LinkedIn links, HelloAsso organisation; routes for administrators, journaled.
2. « Réglages » screen under « Technique »; its Server Action invalidates the public tag `settings` that phase 3 reads with.

### `2)` Contact messages

> Stored, routed, mailed and handled.

1. Model: name, e-mail, subject (action, school or general topic), message, received, state, handled by and when, addresses mailed.
2. `POST /api/contact`, public: hidden field, minimum filling time, five messages per address and twenty per visitor every 15 minutes; the mailer gains copy and reply-to, so that the general address is in copy and a reply goes to the sender.
3. Inbox routes and screen for editors and the bureau, with the dashboard count; retention noted in `modele-donnees.md`, purge with the retention work of lot 5.

### `3)` Team photos

> A face only with consent.

1. A mandate takes an optional photo from the library; a `MANDATE` kind of file use keeps it from deletion and names it in « Utilisé dans »; the mandate form offers it.
2. Demonstration data: settings with key figures, two mandates with photo, one without consent, a few messages, and the pages « Politique de confidentialité » and « Accessibilité » beside « Mentions légales », as placeholders for lot 7.

## Test acceptance criteria

| Task | Acceptance criteria |
| ---- | ------------------- |
| 1 | Only administrators change the settings, and the journal names the fields changed |
| 2 | Each subject reaches its addresses, the limits refuse floods and robots, and a handled message leaves « À traiter » |
| 3 | A photo shows on the public team only while its mandate has the display consent |
