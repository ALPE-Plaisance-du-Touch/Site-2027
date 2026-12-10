---
status: pending
---

# Instruction: Media library screen

## Architecture projection

> Tree of the final files from the project root, each folder ending in `/`. ✅ create · ✏️ modify · ❌ delete

```txt
.
└── src/
    └── frontend/
        ├── next.config.ts ✏️
        ├── playwright.config.ts ✏️
        ├── e2e/
        │   ├── accessibility.spec.ts ✏️
        │   ├── media.spec.ts ✅
        │   └── fixtures/ ✅
        └── src/
            ├── app/
            │   └── admin/
            │       ├── journal/
            │       │   └── page.tsx ✏️
            │       └── mediatheque/ ✅
            │           ├── page.tsx ✅
            │           ├── actions.ts ✅
            │           ├── read.ts ✅
            │           ├── UploadForm.tsx ✅
            │           ├── MediaCard.tsx ✅
            │           ├── MediaDetail.tsx ✅
            │           └── [id]/ ✅
            │               ├── page.tsx ✅
            │               └── supprimer/ ✅
            │                   └── page.tsx ✅
            ├── components/
            │   └── admin/
            │       ├── Notice.tsx ✏️
            │       └── screens.ts ✏️
            └── lib/
                ├── api.ts ✏️
                ├── api-types.ts ✏️
                └── labels.ts ✏️
```

## Test Scope

| Scenario   | Action | Observable outcome | Actor |
| ---------- | ------ | ------------------ | ----- |
| Setup      | Editor session, fixture JPEG and PDF | Ready | browser |
| Happy path | Upload the JPEG, then fill alt text, caption, credit and consent | The card shows the image; the badge « Texte alternatif manquant » goes away once saved; with and without JavaScript | browser |
| Happy path | Upload the PDF | Listed under « Documents », with a note that its own properties are kept | browser |
| Happy path | Search by caption, then open the tab « Sans texte alternatif » | Only the matching files | browser |
| Edge case  | Upload a text file renamed `.jpg` | Explained next to the field, nothing added | browser |
| Edge case  | Open a file used by a content | « Utilisée dans » lists it, and « Supprimer » is disabled with its reason | browser |
| Edge case  | A reader and a bureau member open the screen | « Accès refusé » | browser |
| Edge case  | Every state at 320 px | No sideways scroll, no accessibility fault | browser |
| Teardown   | Delete the files the test added | The demonstration library is as before | browser |

## Wireframe

```txt
┌───────────────┬──────────────────────────────────────────────────────────┐
│ (1) Menu      │ (2) Médiathèque · 86 fichiers, dont 3 sans texte alt.    │
│  Contenu      │                                [Ajouter des fichiers]   │
│   …           ├──────────────────────────────────────────────────────────┤
│   Médiathèque │ (3) Tous | Images | Documents | Sans texte alternatif     │
│  Gestion      │     Rechercher [________________]                         │
│  Technique    ├──────────────────────────────────────┬───────────────────┤
│               │ (4) ┌──────┐ ┌──────┐ ┌──────┐        │ (5) Détail        │
│               │     │ 4:3  │ │ 4:3  │ │ PDF  │        │  aperçu 16:10     │
│               │     │ nom  │ │ nom  │ │ nom  │        │  type · taille    │
│               │     │badge │ │      │ │      │        │  Texte alternatif │
│               │     └──────┘ └──────┘ └──────┘        │  Légende · Crédit │
│               │ (6) Fichiers 1 à 9 sur 86  [Préc.][Suiv.]│  ☐ accord        │
│               │                                      │  Utilisée dans    │
│               │                                      │ [Enregistrer][Sup.]│
└───────────────┴──────────────────────────────────────┴───────────────────┘
```

1. Menu: the groups of the administration, « Médiathèque » under « Contenu ».
2. Header: title, counts, the upload button (a form of its own, several files).
3. Tabs and search, kept in the address.
4. Grid: one card per file, its thumbnail, name link, type and weight, the missing alt text badge.
5. Detail: the selected file (from the address), its texts, the consent box, where it is used, save and delete. Below the grid on a phone.
6. Pagination.

## Tasks to do

### `1)` Send files through the site

> An upload is a form, with or without JavaScript.

1. Raise `serverActions.bodySizeLimit` and `proxyClientMaxBodySize` to the backend limit plus the form overhead; `callApi` accepts a `FormData` body.
2. Upload form with a file input that takes several files, its outcome per file in `useActionState`.

### `2)` Browse and describe

> Mock-up 15, from the grid to the detail.

1. List page with tabs, search, grid and pagination from the address; detail panel for `?fichier=<id>` and a page of its own at `/admin/mediatheque/[id]` for phones.
2. Update form for alt text, caption, credit and consent; deletion through the confirmation step, disabled when in use, with « Un fichier utilisé dans une page ne peut pas être supprimé ».
3. Images as `img` with a `srcset` of the stored versions under `/api/media/...` and their declared size; PDF shown by an icon.

### `3)` Wire it in

> Listed, journaled and tested like every screen.

1. `screens.ts` entry under « Contenu », for editors; journal links `MEDIA` records; notice codes.
2. `media.spec.ts` with its fixtures in `playwright.config.ts`; the screen in `accessibility.spec.ts`.

## Test acceptance criteria

| Task | Acceptance criteria |
| ---- | ------------------- |
| 1 | A 5 MB photo and a PDF just under 10 MB upload with and without JavaScript; a disguised file is refused next to the field |
| 2 | Tabs, search, detail and texts work as in mock-up 15; a used file cannot be deleted |
| 3 | Only editors and administrators reach the screen; no accessibility fault, no sideways scroll at 320 px |
