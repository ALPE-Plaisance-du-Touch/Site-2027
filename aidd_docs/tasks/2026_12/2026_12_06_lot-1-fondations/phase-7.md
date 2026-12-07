---
status: pending
---

# Instruction: Administration screens

## Architecture projection

> Tree of the final files from the project root, each folder ending in `/`. ✅ create · ✏️ modify · ❌ delete

```txt
.
└── src/
    └── frontend/
        └── src/
            ├── app/
            │   └── admin/
            │       ├── layout.tsx ✅
            │       ├── page.tsx ✅
            │       ├── actions.ts ✅
            │       ├── comptes/
            │       │   ├── page.tsx ✅
            │       │   ├── actions.ts ✅
            │       │   ├── nouveau/
            │       │   │   └── page.tsx ✅
            │       │   └── [id]/ ✅
            │       ├── jetons/
            │       │   ├── page.tsx ✅
            │       │   ├── actions.ts ✅
            │       │   └── nouveau/
            │       │       ├── page.tsx ✅
            │       │       └── TokenForm.tsx ✅
            │       └── journal/
            │           └── page.tsx ✅
            ├── components/
            │   ├── admin/
            │   │   ├── AdminNav.tsx ✅
            │   │   ├── DataTable.tsx ✅
            │   │   └── Pagination.tsx ✅
            │   └── ui/
            │       ├── Badge.tsx ✅
            │       ├── Checkbox.tsx ✅
            │       └── Select.tsx ✅
            └── lib/
                └── session.ts ✅
```

## Test Scope

| Scenario   | Action | Observable outcome | Actor |
| ---------- | ------ | ------------------ | ----- |
| Setup      | Sign in with the demo administrator | Administration home with the « Technique » menu | browser |
| Happy path | Create an editor, change the role, disable the account | Each change shows in the list and in the log | browser |
| Happy path | Create a token and copy it | Shown once; after reloading, only its prefix remains | browser |
| Edge case  | Open `/admin/comptes` signed out | Sent to the sign-in page | browser |
| Edge case  | Open `/admin/comptes` as an editor | No menu entry, and a refusal page | browser |
| Edge case  | Open `/admin` as a reader | Message that the account has no administration access, and sign-out | browser |
| Edge case  | Disable the last administrator | Clear French error, nothing changed | browser |
| Edge case  | Use every screen at 320 px, by keyboard | No page-level horizontal scroll, every action reachable | browser |
| Teardown   | Sign out | `/admin` asks for sign-in again | browser |

## Wireframe

```txt
┌────────────┬─────────────────────────────────────┐
│ (1) Logo   │ (3) Title · count        [(4) New]  │
│ Admin.     │ (5) Filters: search · role · status │
│ (2) Menu   │ ┌─────────────────────────────────┐ │
│  Technique │ │ (6) Table                       │ │
│   Comptes  │ │  name · role · status · date    │ │
│   Jetons   │ │                                 │ │
│   Journal  │ └─────────────────────────────────┘ │
│ Name       │ (7) Range · Previous · Next         │
│ Sign out   │                                     │
└────────────┴─────────────────────────────────────┘
┌──────────────────────────────────────────────────┐
│ (8) Back to the list · Title                     │
│ (9) Message: success or error                    │
│ (10) Fields                                      │
│ (11) [ Save ]                                    │
│ (12) Sensitive actions: disable, delete, revoke  │
└──────────────────────────────────────────────────┘
```

1. Identity: logo and « Administration ».
2. Menu: only what the person may open; folds behind « Menu » on a phone, without JavaScript.
3. Title: page name and number of results.
4. New: creates an account or a token; absent from the log.
5. Filters: kept in the address, so a view can be shared.
6. Table: scrolls inside its frame on a phone. Accounts, tokens or log lines.
7. Pagination: plain links.
8. Form header: where you are and the way back.
9. Message: announced after each action.
10. Fields: name, e-mail and role for an account; label, scopes and expiry for a token.
11. Save: one main action.
12. Sensitive actions: kept apart, confirmed on a dedicated step.

## Tasks to do

### `1)` Build the frame

> One layout for every administration screen of the coming lots.

1. Check the session in the layout and in each page, since a layout does not run again on every navigation.
2. Write the menu from the validated mock-up, limited to the screens that exist, with the current page marked.
3. Home page: greeting and links to the available screens. The dashboard comes with its data in later lots.
4. Handle signed out, not allowed and no administration access.

### `2)` Build the shared pieces

> Lists and forms that lots 2 to 5 reuse.

1. Write the table, pagination, `Badge`, `Select` and `Checkbox` as server components.
2. Give every table a caption and header cells, and never rely on colour alone for a status.

### `3)` Accounts

> An administrator manages access alone.

1. List with search and filters, creation, edition, data export, disabling, enabling, deletion.
2. Leave the role unselected at creation, so it is always a choice.

### `4)` API tokens

> A token is created and revoked without help.

1. List with status, scopes, expiry and last use; creation; revocation.
2. Show the secret in the result of the creation form only, never in an address or a cookie.

### `5)` Audit log

> The log reads as plain French.

1. List with filters on period, author, action and object; changed fields unfold under a line.
2. Show dates in the Europe/Paris time zone.

## Test acceptance criteria

| Task | Acceptance criteria |
| ---- | ------------------- |
| 1 | Each role sees only its menu, and a typed address does not bypass it |
| 2 | Lists and forms work with JavaScript off, except the copy button of a token |
| 3 | Every account action of the API is possible on screen, and its errors are explained |
| 4 | The secret is absent from the page after a reload and from server logs |
| 5 | Each action made in tasks 3 and 4 appears with its author |
