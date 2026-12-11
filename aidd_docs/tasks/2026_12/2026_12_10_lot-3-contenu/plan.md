---
objective: "Editors write, illustrate and publish pages, actions, news and events from the administration, with a media library whose files are checked and cleaned on arrival, so that the public site of lot 4 only has to display them."
status: implemented
---

# Plan: Lot 3, editorial content

Source: `docs/architecture.md`, section « Lots », item 3, with « Contenu éditorial » of `docs/modele-donnees.md`, the editorial screens of `docs/arborescence-ecrans.md` and mock-ups 12 « Tableau de bord », 13 « Liste des actualités », 14 « Éditeur de contenu » and 15 « Médiathèque ». Settled by Julien on 10 December 2026: actions get their content in this lot and their commission in lot 5, files are kept in PostgreSQL, PDF documents are accepted besides images, and the photos of the team wait for lot 4.

## Phases

| #   | Phase | File | Depends on |
| --- | ----- | ---- | ---------- |
| 1   | Media library API | [`phase-1.md`](./phase-1.md) | none |
| 2   | Rich content on the server | [`phase-2.md`](./phase-2.md) | 1 |
| 3   | Actions and pages API | [`phase-3.md`](./phase-3.md) | 2 |
| 4   | News, places and events API | [`phase-4.md`](./phase-4.md) | 3 |
| 5   | Media library screen | [`phase-5.md`](./phase-5.md) | 1 |
| 6   | Content editor, pages and actions screens | [`phase-6.md`](./phase-6.md) | 3, 5 |
| 7   | News, agenda, dashboard and school pages | [`phase-7.md`](./phase-7.md) | 4, 6 |
| 8   | Handover on dev-j | [`phase-8.md`](./phase-8.md) | 7 |

## External sources

| URL | What it settled |
| --- | --------------- |
| https://github.com/lovell/sharp/blob/main/docs/src/content/docs/api-output.md | Output drops every metadata by default, ICC profile included, and converts to sRGB; `autoOrient()` applies the EXIF orientation before it is dropped |
| https://github.com/vercel/next.js/blob/v16.4.5/docs/01-app/03-api-reference/05-config/01-next-config-js/serverActions.mdx | A Server Action refuses a body over 1 MB unless `experimental.serverActions.bodySizeLimit` raises it, multipart overhead included |
| https://github.com/ueberdosis/tiptap-docs/blob/main/src/content/editor/api/editor.mdx | Tiptap injects a `<style>` element unless `injectCSS` is false; `injectNonce` exists otherwise |
| https://github.com/ueberdosis/tiptap-docs/blob/main/src/content/editor/getting-started/install/nextjs.mdx | `immediatelyRender: false` builds the editor in the browser only, after hydration |
| https://tiptap.dev/docs/editor/api/utilities/static-renderer (read for `docs/etude-editeurs.md`) | Tiptap 3 is MIT; `@tiptap/static-renderer` renders JSON with our own React components without a DOM; `@tiptap/markdown` parses Markdown on the server; callout, figure and columns are custom nodes to write |

## Impact

| Category | Verdict and evidence | Handled in |
| -------- | -------------------- | ---------- |
| runtime: image library | Unverified: `sharp` ships prebuilt binaries for Alpine (`linuxmusl`), and pnpm may block its install script, which `pnpm approve-builds` then records. Checked by building the backend image in CI (job « Containers ») | 1 |
| runtime: upload size | Observed in the code: the backend refuses bodies over 1 MB (`MAX_BODY_BYTES` in `app.ts`), a Server Action over 1 MB by default, and Next's proxy (`proxy.ts` runs on `/admin`) cuts bodies over 10 MB (`proxyClientMaxBodySize`, `next/dist/server/config-shared.js`). All three need a limit of their own for the upload, kept to the file limit plus the form overhead | 1, 5 |
| runtime: database | Five additive migrations, applied by dev-j at each merge. Unverified on dev-j until the merges | 1, 2, 3, 4, 8 |
| runtime: backup size | Estimated, unverified: a few hundred images of about 0.5 MB with their versions, under 1 GB, copied by each nightly dump (14 kept). Measured on dev-j and written into `deploiement.md` for the choice of the beta and production host | 8 |
| runtime: security policy | Observed in `csp.ts`: styles need the nonce, images come from `'self' data: blob:`. Tiptap's injected style would be refused: it is turned off and the editor is styled with tokens. Files are served from `/api/media/...`, the same origin | 2, 6 |
| runtime: image display | Library images are shown with a plain `img` and a `srcset` of the stored WebP versions, not through `next/image`, whose optimiser would fetch them again through the `/api` rewrite. Checked by the browser tests on the production build | 5, 6 |
| regression: administration | Medium. The menu, the home page and the school screen change; the browser tests (100 passed in the lot 2 run) cover rights, journeys and accessibility | 6, 7 |
| regression: access rules | Covered: `access.test.ts` fails on any new route missing from its table | 1, 3, 4 |
| architecture | The frontend gets its first rich client component (the editor) and the API its first multipart route and first binary answers. Content stays JSON from a closed list of blocks, checked by the backend, never HTML | 1, 2, 6 |
| documentation | `docs/objectifs-techniques.md` marks uploads and rich text sanitising « à faire, lot 3 »; « État actuel » of `docs/architecture.md`; the data model gains the decisions below; the memory gains the content areas | 1, 2, 8 |

## Rules

| Rule | Why it applies |
| ---- | -------------- |
| Every route declares its schemas, `config.access`, and a scope only when a program may call it | About thirty new routes, and the reprise of lot 6 goes through them |
| Writes go through `writeWithAudit`; audit lines hold identifiers, never a name or an address | Every content write and every file |
| Rich content is Tiptap JSON from a closed list of blocks, rendered by our own components, never raw HTML | The heart of this lot |
| Uploads: type checked on the content, size bounded, images re-encoded, metadata removed | `docs/objectifs-techniques.md`, due in this lot |
| No third-party request from the browser; nonce-based CSP; no static generation | The editor and the preview run in the administration under the same policy |
| Every page under `/admin` checks its right itself, is listed in `screens.ts`, works without JavaScript, from 320 px, RGAA 4.1 AA | Every new screen, the editor included |
| Style with tokens only, icons from Font Awesome 6, sentence case, the word « back-office » never on screen | Every new screen |
| Every security and business rule gets a test on the observable result | Alt text before publishing, file in use, closed blocks, scheduled publication |
| Commit, push and open pull requests per phase; merge, tag and change external services only when Julien agrees | Each delivery |

## Decisions

| Decision | Why |
| -------- | --- |
| Files are stored in PostgreSQL: the cleaned original and a few resized WebP versions, made once at upload | One encrypted backup and one tested restore; a file, its audit line and the contents that use it change together |
| Accepted files: JPEG, PNG and WebP images, re-encoded without metadata, and PDF documents, recognised by their first bytes; 10 MB at most. A PDF keeps its own metadata, and the screen says so | Matches mock-up 15 and the « document à télécharger » block; nothing else is needed today |
| A content records which files it uses at each save; a file in use cannot be deleted, and the library shows where it is used | Mock-up 15, and a page must never lose its image |
| An image without alt text can be stored, but a content that shows it cannot be published, unless the image block is marked decorative there, which renders an empty alt | Mock-ups 14 and 15: « Obligatoire pour publier »; the model asks it for informative images only |
| Library images are displayed from their stored WebP versions with `srcset`, without `next/image` | They are already resized and cleaned at upload; no second optimiser behind the rewrite |
| Each kind of content has its own table, with the same publication fields: state (draft or published), publication date, author, last change and its author | Different fields per kind, one publication rule; « Programmée » is derived from a published state with a future date |
| The backend checks every rich content against the closed list of blocks and marks, and refuses the rest. Markdown is accepted on the same routes and converted on the server | No HTML stored or injected; lot 6 imports WordPress through Markdown |
| Blocks: paragraph, h2 and h3, bold, italic, link, bullet and numbered lists, quote with author, image with caption, callout, table, columns, button, document to download | The toolbar of mock-up 14 and the list of the article mock-up, which together need both |
| Without JavaScript, the editor is a Markdown text area on the same form; with it, Tiptap with autosave of drafts every few seconds and an « Enregistrer » button kept for every case | Forms work without JavaScript; mock-up 14 shows autosave |
| The preview renders a draft in the administration with the components that lot 4 will reuse for the public pages | « Aperçu » of mock-up 14, before any public page exists |
| Places are a small list of their own, chosen or created from the event form | Reused from one event to the next (« Espace Monestié ») |
| Content routes open to tokens under `content:read` and `content:write`; uploading a file is not opened to tokens in this lot | Lot 6 imports text through the API; how an agent sends a file is settled with that lot |
| Editors and technical administrators manage all content; the bureau does not get content screens; the right of an action's manager comes in lot 5 | `docs/arborescence-ecrans.md`, « Qui voit quoi » |
| `/admin` becomes the dashboard of mock-up 12, with only the parts the account may see: drafts and next events now, messages to handle with lot 4, management figures and alerts with lot 5 | The menu of the mock-up starts with « Tableau de bord » |
| Contact messages, redirections and settings wait for lots 4 and 6; the attendance of internal events waits for lot 5 | They need the contact form, the WordPress addresses and the families |
