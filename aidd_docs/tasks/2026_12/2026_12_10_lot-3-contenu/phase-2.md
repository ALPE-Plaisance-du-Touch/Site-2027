---
status: pending
---

# Instruction: Rich content on the server

## Architecture projection

> Tree of the final files from the project root, each folder ending in `/`. ✅ create · ✏️ modify · ❌ delete

```txt
.
├── docs/
│   └── objectifs-techniques.md ✏️
└── src/
    └── backend/
        ├── package.json ✏️
        ├── pnpm-lock.yaml ✏️
        └── src/
            └── content/
                ├── rich-content.ts ✅
                ├── rich-content.test.ts ✅
                ├── markdown.ts ✅
                ├── markdown.test.ts ✅
                └── media-uses.ts ✅
```

## Test Scope

| Scenario   | Action | Observable outcome | Actor |
| ---------- | ------ | ------------------ | ----- |
| Setup      | A document using every block and mark of the closed list | Ready | cli |
| Happy path | Check it | Accepted unchanged | cli |
| Happy path | Convert a Markdown text with headings, lists, a link, a quote, a table and an image given by its media address | The same JSON as written by hand | cli |
| Happy path | List the files the document uses | The identifiers of its images and documents, once each | cli |
| Edge case  | A node or mark outside the list, an `h1`, a `javascript:` link, an unknown attribute, a depth of 50, a text of 500 000 characters | Refused, naming the path of the first fault | cli |
| Edge case  | Markdown with embedded HTML | The HTML is kept as plain text, never as markup | cli |
| Edge case  | An image whose file does not exist or is a PDF | Refused | cli |

## Tasks to do

### `1)` Define the closed list

> One description of what a content may hold, used by every route.

1. Write the schema of blocks and marks: paragraph, heading levels 2 and 3, bold, italic, link (`https`, `mailto`, or a path of the site), bullet and numbered lists, quote with author, image (media id, alt text taken from the library, caption, decorative or not), callout (tone, title), table, columns (two or three), button (label, link), document (media id of a PDF).
2. Check a document against it with limits on size, depth and text length, and return the path of the first fault.

### `2)` Accept Markdown

> Lot 6 and the editor without JavaScript send Markdown.

1. Add `@tiptap/markdown` and the extensions it needs on the server; convert Markdown to the same JSON, then check it like any other content.
2. Map Markdown images and links that point to `/api/media/<id>/...` to image and document blocks.

### `3)` Know the files used

> Publication rules and deletion read this list.

1. Extract the media ids of a document; a helper replaces the `MediaUse` rows of a content in the same transaction as its save.
2. A helper tells which used images lack alt text and are not marked decorative, for the publication rule.
3. `objectifs-techniques.md`: rich text sanitising « en place ».

## Test acceptance criteria

| Task | Acceptance criteria |
| ---- | ------------------- |
| 1 | Every block of the list is accepted, everything else refused with its path |
| 2 | Markdown gives the expected JSON; embedded HTML never becomes markup |
| 3 | The files used are listed once each, and images without alt text are named |
