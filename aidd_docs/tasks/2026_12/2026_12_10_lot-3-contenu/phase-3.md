---
status: pending
---

# Instruction: Actions and pages API

## Architecture projection

> Tree of the final files from the project root, each folder ending in `/`. ✅ create · ✏️ modify · ❌ delete

```txt
.
├── docs/
│   └── modele-donnees.md ✏️
└── src/
    └── backend/
        ├── prisma/
        │   ├── schema.prisma ✏️
        │   └── migrations/
        │       └── <timestamp>_pages_actions/ ✅
        └── src/
            ├── app.ts ✏️
            ├── audit/
            │   └── audit.ts ✏️
            ├── auth/
            │   ├── access.test.ts ✏️
            │   └── scopes.ts ✏️
            ├── content/
            │   ├── publication.ts ✅
            │   ├── publication.test.ts ✅
            │   ├── pages.ts ✅
            │   └── actions.ts ✅
            ├── reference/
            │   └── schools.ts ✏️
            ├── routes/
            │   ├── pages.ts ✅
            │   ├── pages.test.ts ✅
            │   ├── content-actions.ts ✅
            │   ├── content-actions.test.ts ✅
            │   ├── schools.ts ✏️
            │   └── schools.test.ts ✏️
            └── seed/
                └── demo.ts ✏️
```

## Test Scope

| Scenario   | Action | Observable outcome | Actor |
| ---------- | ------ | ------------------ | ----- |
| Setup      | An editor session, a file with alt text and one without | Ready | api |
| Happy path | Create a page under a parent, move it among its sisters, publish it | The tree and the order are kept; it is published with today's date | api |
| Happy path | Create an action with its summary, key figures, contact addresses and image, in Markdown | Stored as checked JSON; its files are recorded as used | api |
| Happy path | Publish with a future date | Read back as scheduled | api |
| Happy path | Give a school a photo and its additional information | Saved; the photo is recorded as used | api |
| Edge case  | Publish a content that shows an image without alt text, then mark that block decorative | 409 « missing_alt_text », naming the file; then published | api |
| Edge case  | An address already used, a page made its own ancestor, an invalid contact address | 400 naming the field | api |
| Edge case  | Delete a page that has children; delete an action | 409 « page_has_children »; the action is deleted and its files freed | api |
| Edge case  | A token with `content:read` writes; a reader and a bureau member write | 403 each time | api |
| Teardown   | `resetDatabase` between tests | Baseline | system |

## Tasks to do

### `1)` Share the publication rule

> Every kind of content is published the same way.

1. Common fields: state (draft or published), publication date, created and changed by whom and when; « scheduled » derived from a published state with a future date.
2. Publishing checks the alt text of every image shown, the rich content and the image of the card; saving a draft checks the blocks only.
3. Each save replaces the `MediaUse` rows of the content in its transaction.

### `2)` Pages

> The background pages and their tree.

1. Model: title, address unique among its sisters, parent, order, lead, rich content, search description, share image.
2. Routes under `/api/pages`: list (tree or flat, by state), read, create, update, move up or down, publish, unpublish, delete when childless.

### `3)` Actions

> An action is a page, a category and, from lot 5, a commission.

1. Model: name, address, one-sentence summary, image, order, rich page, key figures (value, label, sub-label; four at most), contact addresses.
2. Routes under `/api/actions`: list, read, create, update, move, publish, unpublish, delete.

### `4)` Open them to programs and finish schools

> Lot 6 imports through these routes; schools get what lot 2 left for this one.

1. Scopes `content:read` and `content:write` on page and action routes; audit object types `PAGE` and `ACTION`.
2. Schools gain a photo (media) and additional information (rich content), checked and recorded like any content.
3. Demonstration data: the five actions of the current site and a few pages in a tree; `modele-donnees.md` gains the publication rule and the key figures limit.

## Test acceptance criteria

| Task | Acceptance criteria |
| ---- | ------------------- |
| 1 | A content with an image lacking alt text cannot be published; a future date reads as scheduled |
| 2 | The tree, order and addresses hold, and a page with children cannot be deleted |
| 3 | An action keeps its key figures and contact addresses, and its files are recorded as used |
| 4 | Tokens read and write content within their scopes only; a school shows its photo and information |
