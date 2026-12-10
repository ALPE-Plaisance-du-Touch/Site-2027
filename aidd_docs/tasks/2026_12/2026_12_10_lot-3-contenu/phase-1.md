---
status: done
---

# Instruction: Media library API

## Architecture projection

> Tree of the final files from the project root, each folder ending in `/`. ✅ create · ✏️ modify · ❌ delete

```txt
.
├── docs/
│   ├── modele-donnees.md ✏️
│   └── objectifs-techniques.md ✏️
└── src/
    └── backend/
        ├── package.json ✏️
        ├── pnpm-lock.yaml ✏️
        ├── pnpm-workspace.yaml ✏️
        ├── prisma/
        │   ├── schema.prisma ✏️
        │   └── migrations/
        │       └── <timestamp>_media/ ✅
        └── src/
            ├── app.ts ✏️
            ├── audit/
            │   └── audit.ts ✏️
            ├── auth/
            │   └── access.test.ts ✏️
            ├── content/ ✅
            │   ├── media.ts ✅
            │   ├── media.test.ts ✅
            │   └── fixtures/ ✅
            ├── routes/
            │   ├── media.ts ✅
            │   └── media.test.ts ✅
            └── seed/
                └── demo.ts ✏️
```

## Test Scope

| Scenario   | Action | Observable outcome | Actor |
| ---------- | ------ | ------------------ | ----- |
| Setup      | Fixture files: a JPEG with GPS and camera EXIF and a rotated orientation, a PNG, a PDF, a text file renamed `.jpg`, a file over 10 MB | Each case can be sent | api |
| Happy path | An editor uploads the JPEG | 201; the stored image has no EXIF, the right orientation, its dimensions and weight, and WebP versions | api |
| Happy path | Anyone reads a file and one of its versions | 200 with the stored type, a long cache, `nosniff` | api |
| Happy path | An editor sets alt text, caption, credit and the consent of the people shown | Saved, with an audit line | api |
| Edge case  | Upload the renamed text file, then the 11 MB file | 400 « unsupported_file », then 413, nothing stored | api |
| Edge case  | A reader, a bureau member, a token and an anonymous visitor upload | 403, 403, 403, 401 | api |
| Edge case  | Delete a file that a content uses (row inserted directly in the usage table) | 409 « media_in_use » | api |
| Teardown   | `resetDatabase` between tests | Empty library | system |

## Tasks to do

### `1)` Store the files

> A file lives in the database, with what the library shows of it.

1. Add `sharp` and `@fastify/multipart` to the backend; approve a build script only if pnpm asks.
2. Add the `Media` model: kind (image or document), file name, stored type, size, width and height, alt text, caption, credit, consent of the people shown, uploaded by and when, the bytes; and `MediaVersion` (width, WebP bytes).
3. Add `MediaUse` (media, kind of content, content id), filled by the content phases, so that a file in use is known without reading every content.

### `2)` Check and clean on arrival

> Only what we accept is kept, and nothing of its origin.

1. Recognise the type from the first bytes (JPEG, PNG, WebP, PDF), never from the name or the declared type.
2. Re-encode images with `sharp`: orientation applied, metadata and ICC profile dropped, pixel limit set, original width capped at 2400 px, WebP versions at 480, 960 and 1600 px when the image is wider.
3. Keep a PDF as sent, after checking its header and its size.

### `3)` Expose them

> Editors manage the library; everyone can fetch a file by its identifier.

1. Routes under `/api/media`: list with search (name, caption, alt text) and filters (images, documents, without alt text), read, upload (multipart, its own body limit of 10 MB plus the form), update the texts, delete when unused. Access `EDITOR`; no scope in this lot.
2. Public `GET /api/media/:id/file` and `/api/media/:id/:width`, with `Cache-Control` immutable, `X-Content-Type-Options: nosniff`, and `Content-Disposition: attachment` for documents.
3. Audit object type `MEDIA`; every write through `writeWithAudit`, summaries without the file name of a person.
4. Add each route to `access.test.ts`.

### `4)` Document and seed

> The rule is written where people look for it.

1. `objectifs-techniques.md`: uploads « en place ». `modele-donnees.md`: storage, accepted types, size, versions, files in use.
2. Demonstration data: three small generated images and a one-page PDF, two of them with alt text.

## Test acceptance criteria

| Task | Acceptance criteria |
| ---- | ------------------- |
| 1 | The migration applies on an empty and on a demonstration database; the backend image builds in CI |
| 2 | A stored image has no EXIF, GPS or ICC, the right orientation, at most 2400 px; a disguised file is refused |
| 3 | Every route answers each kind of caller as its access says; files are served with their type, cache and `nosniff` |
| 4 | Both documents describe the rule; `pnpm db:demo` adds the files once, however many times it runs |
