---
status: pending
---

# Instruction: Content editor, pages and actions screens

## Architecture projection

> Tree of the final files from the project root, each folder ending in `/`. ✅ create · ✏️ modify · ❌ delete

```txt
.
└── src/
    └── frontend/
        ├── package.json ✏️
        ├── pnpm-lock.yaml ✏️
        ├── playwright.config.ts ✏️
        ├── e2e/
        │   ├── accessibility.spec.ts ✏️
        │   └── content.spec.ts ✅
        └── src/
            ├── app/
            │   └── admin/
            │       ├── journal/
            │       │   └── page.tsx ✏️
            │       ├── pages/ ✅
            │       └── actions/ ✅
            ├── components/
            │   ├── admin/
            │   │   ├── Notice.tsx ✏️
            │   │   ├── screens.ts ✏️
            │   │   ├── PublicationPanel.tsx ✅
            │   │   └── editor/ ✅
            │   │       ├── ContentEditor.tsx ✅
            │   │       ├── Toolbar.tsx ✅
            │   │       ├── extensions.ts ✅
            │   │       ├── MediaPicker.tsx ✅
            │   │       └── useAutosave.ts ✅
            │   └── content/ ✅
            │       ├── RichContent.tsx ✅
            │       └── blocks/ ✅
            └── lib/
                ├── api-types.ts ✏️
                └── labels.ts ✏️
```

## Test Scope

| Scenario   | Action | Observable outcome | Actor |
| ---------- | ------ | ------------------ | ----- |
| Setup      | Editor session, a demonstration image with alt text and one without | Ready | browser |
| Happy path | Write a page with JavaScript: heading, bold, link, list, callout, image with caption, table, two columns; wait for the autosave | « Enregistré automatiquement » shows; reloading gives the same content | browser |
| Happy path | The same page without JavaScript, in Markdown | Saved, and its preview shows the same blocks | browser |
| Happy path | Preview, then publish, then move the page among its sisters | The preview renders every block; the list shows « Publiée » and the new order | browser |
| Happy path | Fill an action: summary, four key figures, contact addresses, image | Saved and published | browser |
| Edge case  | Publish with the image that has no alt text | Refused, with a link to the file in the library | browser |
| Edge case  | Paste HTML from a word processor | Only blocks of the closed list remain | browser |
| Edge case  | The editor under the production security policy | No CSP refusal, no console message | browser |
| Edge case  | Every screen at 320 px, keyboard only through the toolbar | No sideways scroll, no accessibility fault, every button reachable and named | browser |
| Teardown   | Delete the pages and actions the tests created | Demonstration content as before | browser |

## Wireframe

```txt
┌───────────────┬───────────────────────────────────────────┬──────────────────┐
│ (1) Menu      │ (2) ← Pages                                │ (5) Réglages de  │
│               │  Modifier la page [Brouillon]              │  publication     │
│               │  Enregistré automatiquement il y a 2 min   │ ┌──────────────┐ │
│               │        [Enregistrer][Aperçu][Publier]      │ │ Publication  │ │
│               ├───────────────────────────────────────────┤ │ date, adresse│ │
│               │ (3) Titre [___________________]            │ └──────────────┘ │
│               │     Chapeau [___________________]          │ ┌──────────────┐ │
│               ├───────────────────────────────────────────┤ │ Page parente │ │
│               │ (4) Mise en forme: T B I 🔗 • | 🖼 ▭ ▦ ▥   │ │ (or Catégor.)│ │
│               │  ┌──────────────────────────────────────┐ │ └──────────────┘ │
│               │  │ content…                              │ │ ┌──────────────┐ │
│               │  │ [image] Texte alternatif [______]     │ │ │ Image à la   │ │
│               │  └──────────────────────────────────────┘ │ │ une / partage│ │
│               │                                           │ └──────────────┘ │
└───────────────┴───────────────────────────────────────────┴──────────────────┘
```

1. Menu: « Pages » and « Actions » under « Contenu ».
2. Header: back link, title with its state badge, autosave status (with JavaScript), save, preview and publish.
3. Fields of the kind: title and lead for a page; name and summary for an action.
4. Editor: toolbar « Mise en forme » with heading, bold, italic, link, list, then image, callout, table, columns; the alt text strip under a selected image. Without JavaScript, a Markdown text area with a short guide.
5. Side panel, below the content on a phone: publication date and address; parent page, or key figures and contact addresses for an action; card or share image chosen in the library; search description for a page.

## Tasks to do

### `1)` Render the blocks

> One renderer for the preview now and the public pages in lot 4.

1. Add `@tiptap/static-renderer` and map each block of the closed list to our own server components, styled with tokens.
2. `RichContent` renders a document and refuses nothing silently: an unknown block is logged on the server and skipped.

### `2)` Write the content

> Mock-up 14, usable with the keyboard and without JavaScript.

1. Add `@tiptap/react` and the extensions of the closed list; write the callout, figure, columns, button and document nodes; `injectCSS: false`, `immediatelyRender: false`.
2. Toolbar with named, keyboard-reachable buttons and the state of each one; link dialog; media picker over the library of phase 5; paste limited to the closed list.
3. Autosave of drafts with JavaScript, through the same Server Action as « Enregistrer »; a published content is saved only by « Enregistrer ».
4. Without JavaScript, the same form sends Markdown, converted by the API.

### `3)` Pages and actions screens

> Lists, forms, preview and publication.

1. Pages: tree list with state and order, create, edit, preview, publish, unpublish, move, delete through the confirmation step.
2. Actions: list in order, create, edit with key figures and contact addresses, preview, publish, move, delete.
3. `PublicationPanel` shared with phase 7; refusals of the API (alt text, address, children) shown next to their field or in the notice.

### `4)` Wire them in

> Listed, journaled and tested like every screen.

1. `screens.ts` entries for editors; journal links `PAGE` and `ACTION`; notice codes.
2. `content.spec.ts` in `playwright.config.ts`, with and without JavaScript; every new page in `accessibility.spec.ts`.

## Test acceptance criteria

| Task | Acceptance criteria |
| ---- | ------------------- |
| 1 | Every block of the closed list renders with tokens only, under the production policy |
| 2 | A page written with the toolbar and one written in Markdown render the same; pasted HTML keeps the allowed blocks only |
| 3 | Pages and actions are created, previewed, published, ordered and deleted from their screens; an image without alt text blocks publishing |
| 4 | Only editors and administrators reach them; no accessibility fault, no CSP refusal, no sideways scroll at 320 px |
