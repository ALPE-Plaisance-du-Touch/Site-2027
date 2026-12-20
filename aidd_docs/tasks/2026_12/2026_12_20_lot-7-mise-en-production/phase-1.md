---
status: in-progress
---

# Instruction: Legal pages and security contact

## Architecture projection

> Tree of the final files from the project root, each folder ending in `/`. ✅ create · ✏️ modify · ❌ delete

```txt
.
├── docs/
│   ├── objectifs-techniques.md ✏️
│   ├── registre-traitements.md ✅
│   └── pages-legales/ ✅
│       ├── mentions-legales.md ✅
│       ├── politique-de-confidentialite.md ✅
│       └── accessibilite.md ✅
└── src/
    ├── backend/src/seed/demo.ts ✏️
    └── frontend/
        ├── e2e/seo.spec.ts ✏️
        ├── src/proxy.ts ✏️
        └── src/app/.well-known/security.txt/route.ts ✅
```

## Test Scope

| Scenario | Action | Observable outcome | Actor |
| -------- | ------ | ------------------ | ----- |
| Setup | The demonstration data hold the three legal pages with the drafted texts | Ready | system |
| Happy path | Open `/mentions-legales`, `/politique-de-confidentialite` and `/accessibilite` without JavaScript | Each shows its text, with the publisher, the host, the processing, the retention periods, the rights and the conformity status | browser |
| Happy path | `GET /.well-known/security.txt` | 200, `text/plain`, a `Contact` to the site's contact address, an `Expires` within a year, `Preferred-Languages: fr`, `Canonical` on the site's address | api |
| Edge case | No contact address in the settings | 404, never an empty `Contact` | api |
| Edge case | A field the hosting decides (host, its address) | Written as « à compléter » and listed in phase 4, never invented | cli |

## Tasks to do

### `1)` Draft the texts

> The association can publish texts that match what the site does.

1. `docs/pages-legales/mentions-legales.md`: publisher (the association, its seat, its representative), director of publication, host (left « à compléter » until phase 4), contact, intellectual property, photos.
2. `docs/pages-legales/politique-de-confidentialite.md`: each processing of `modele-donnees.md` with its purpose, legal basis, data, retention and processors (HelloAsso, e-mail service, Google sign-in, Umami on the site's own server), the rights and how to use them, the CNIL; audience measurement without cookie, 13 months, and how to refuse it.
3. `docs/pages-legales/accessibilite.md`: RGAA 4.1 statement in the official layout, status « en cours d'évaluation » until phase 3 measures it, the way to report a barrier and the Défenseur des droits.
4. `docs/registre-traitements.md`: the record of processing, one entry per processing, the same as the privacy policy, for the association only.
5. The demonstration pages take these texts instead of « Texte de démonstration ».

### `2)` A security contact

> Whoever finds a flaw knows where to write.

1. `/.well-known/security.txt`, from the settings' contact address, `Expires` one year ahead, `Policy` pointing at the reporting procedure, served per request; `proxy.ts` lets the path through without redirect lookup, as it does `robots.txt`.
2. The reporting procedure, a section of the legal notice: where to write, what to send, the answer within a week, no legal action against a report in good faith.
3. A test in `seo.spec.ts`: the file, its type and its fields.

### `3)` Julien validates

> The texts say what the association agrees to say.

1. Julien reads the four drafts and gives the publisher's details; the corrections land in the drafts.
2. `objectifs-techniques.md`: `security.txt` in place; the legal pages drafted, published with each environment.

## Test acceptance criteria

| Task | Acceptance criteria |
| ---- | ------------------- |
| 1 | Every processing of `modele-donnees.md` appears in the policy and the record with a retention period; the three pages render on dev-j without JavaScript |
| 2 | `/.well-known/security.txt` answers as RFC 9116 asks, and 404 without a contact address; its `Policy` leads to the reporting procedure |
| 3 | Julien has approved the drafts; nothing but the host is left « à compléter » |
