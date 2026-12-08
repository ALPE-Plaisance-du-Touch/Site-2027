---
status: pending
---

# Instruction: School years and schools screens

## Architecture projection

> Tree of the final files from the project root, each folder ending in `/`. ✅ create · ✏️ modify · ❌ delete

```txt
.
└── src/
    └── frontend/
        ├── playwright.config.ts ✏️
        ├── e2e/
        │   ├── accessibility.spec.ts ✏️
        │   ├── administration.spec.ts ✏️
        │   ├── reference.spec.ts ✅
        │   └── support/
        │       └── test.ts ✏️
        └── src/
            ├── app/
            │   └── admin/
            │       ├── layout.tsx ✏️
            │       ├── page.tsx ✏️
            │       ├── acces-refuse/
            │       │   └── page.tsx ✏️
            │       ├── journal/
            │       │   └── page.tsx ✏️
            │       ├── annees/ ✅
            │       └── etablissements/ ✅
            ├── components/
            │   ├── admin/
            │   │   ├── Notice.tsx ✏️
            │   │   └── screens.ts ✏️
            │   └── ui/
            │       └── Textarea.tsx ✅
            └── lib/
                ├── api-types.ts ✏️
                ├── labels.ts ✏️
                └── session.ts ✏️
```

## Test Scope

| Scenario   | Action | Observable outcome | Actor |
| ---------- | ------ | ------------------ | ----- |
| Setup      | Sessions of the administrator, editor, reader and bureau demonstration accounts | Each kind of caller can be tested | browser |
| Happy path | An editor creates a school, attaches it, then makes it inactive | Each step is confirmed on screen, with and without JavaScript | browser |
| Happy path | A bureau member sets the fee and the campaign of next year | The list shows both | browser |
| Edge case  | Each account types the address of each screen | Its own screens only, « Accès refusé » elsewhere | browser |
| Edge case  | Submit an address already used, a wrong website, then a fee of « 10,50 » | The first two are explained next to their field, the fee is accepted | browser |
| Edge case  | Open every screen at 320 px | No sideways scroll, no accessibility fault | browser |
| Teardown   | Delete the schools and the year the tests created | The demonstration data is as before | browser |

## Wireframe

```txt
┌──────────────┬─────────────────────────────────────────────┐
│ (1) Menu     │ (2) Title · count            [New school]   │
│  Contenu     ├─────────────────────────────────────────────┤
│   Schools    │ (3) Filters: name · type · state  [Filter]  │
│  Gestion     ├─────────────────────────────────────────────┤
│   Years      │ (4) Table: name · type · town ·             │
│  Technique   │     attached to · state                     │
│              ├─────────────────────────────────────────────┤
│              │ (5) Pages                                   │
└──────────────┴─────────────────────────────────────────────┘
┌──────────────┬─────────────────────────────────────────────┐
│ (1) Menu     │ (6) ← Schools · full name · state           │
│              ├─────────────────────────────────────────────┤
│              │ (7) Identity: names, address, type, town,   │
│              │     attached to, HelloAsso label            │
│              │ (8) Public details: head, address, phone,   │
│              │     e-mail, website, hours, size    [Save]  │
│              ├─────────────────────────────────────────────┤
│              │ (9) State: make inactive · delete           │
└──────────────┴─────────────────────────────────────────────┘
┌──────────────┬─────────────────────────────────────────────┐
│ (1) Menu     │ (10) School years             [New year]    │
│              ├─────────────────────────────────────────────┤
│              │ (11) Table: year · dates · state · fee ·    │
│              │      HelloAsso campaign                     │
└──────────────┴─────────────────────────────────────────────┘
```

1. Menu: groups « Contenu », « Gestion » and « Technique », limited to what the person may open.
2. Header: how many schools, and the main action.
3. Filters: kept in the address, as on the other lists.
4. Table: the name opens the record.
5. Pages: same component as the accounts.
6. Record header: way back, name and state.
7. Identity: what links the school to the rest of the site; the HelloAsso label is explained, since changing it breaks the matching.
8. Public details: everything optional, shown later on the public page.
9. State: inactive rather than deleted once something refers to it.
10. Years: the most recent first.
11. Table: the state is calculated, so no field changes it; a year opens a form with the fee and the campaign.

## Tasks to do

### `1)` Open the administration by right

> The menu and the pages follow the derived right, as the API does.

1. Let a page and a menu group name several kinds of caller; `requireRole` keeps its current form for the existing pages.
2. Let a reader who sits on the bureau into the administration.
3. Add the bureau session to the browser tests, and the new groups to the menu.
4. Name the new test file in `playwright.config.ts`, which runs only the files it lists.

### `2)` School years

> Two fields to fill in once a year.

1. Build the list, the creation and the form, with the fee typed in euros.
2. Offer the deletion of an unused year behind a confirmation step.

### `3)` Schools

> An editor keeps a school up to date from a phone.

1. Build the list with its filters, the creation, the record and the confirmation steps.
2. Suggest the address of the page from the short name when it is left empty.
3. Explain each refusal of the API next to its field.

### `4)` Show them in the audit log

> A line leads to what it talks about.

1. Add the labels of the new objects and fields, and the links to their records.

## Test acceptance criteria

| Task | Acceptance criteria |
| ---- | ------------------- |
| 1 | Each demonstration account sees its own menu, and a typed address does not bypass it; the test report lists `reference.spec.ts` |
| 2 | « 10,50 » is stored as 10.50 € and shown the same way; a used year explains why it stays |
| 3 | The whole journey works with JavaScript off, and the new pages pass the accessibility suite |
| 4 | Changing a school gives a line with its name and a link to it |
