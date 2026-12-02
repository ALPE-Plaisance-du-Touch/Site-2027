# Comparatif d'éditeurs WYSIWYG open source pour le back-office (état au 29/11/2026)

Étude du 29 novembre 2026.
Critères : licence compatible Apache-2.0, Next.js 16 / React 19, CSP par nonce, pas de Tailwind, stockage JSON, conversion Markdown côté serveur.

Méthode : versions, dates et licences lues ce jour dans le registre npm, l'API GitHub et les fichiers LICENSE ; avis de sécurité lus dans les Security Advisories GitHub. Le site platejs.org renvoyait des erreurs 500 : la doc Plate a été lue via Context7.

## 1. Écartés d'emblée

- **TinyMCE 8.11.0** (25/11/2026) : `GPL-2.0-or-later` ou commercial. **Non compatible.** 5 XSS « high » publiées en 2026 (CVE-2026-47759 à 47762 en mai, une autre en octobre). Source : https://raw.githubusercontent.com/tinymce/tinymce/main/LICENSE.md
- **CKEditor 5 v49.1.0** (04/11/2026) : `GPL-2.0-or-later` ou commercial. **Non compatible.** XSS dans le paquet engine (« high », 09/2026). Source : https://raw.githubusercontent.com/ckeditor/ckeditor5/master/packages/ckeditor5/LICENSE.md
- **Quill 2.0.3** (BSD-3-Clause) : licence correcte mais **à l'arrêt**. Dernière version le 30/11/2024, dernier push en 07/2025. La CVE-2025-15056 (XSS dans l'export HTML, 01/2026) vise la 2.0.3 et aucune version ultérieure n'existe. Format Delta, pas de blocs structurés.
- **Novel 1.0.2** (Apache-2.0) : **à l'arrêt**, dernier push et dernière version en 01-02/2025, 110 issues ouvertes. C'est une surcouche Tiptap v2 avec Tailwind.
- **Remirror 3.0.3** (MIT) : dernière version en 08/2025, quelques commits en 11/2026. Ralenti, sans avantage sur Tiptap.
- **Yoopta-Editor 6.0.5** (MIT) : dernier push le 11/05/2026, soit 6 mois de silence, environ 3 000 étoiles, mainteneur principal unique. Callout, table, image, vidéo et embed sont fournis, mais pas les colonnes. `@yoopta/exports` sérialise en HTML et Markdown ; l'import sans DOM n'est pas vérifié. Risque de pérennité.

## 2. Candidats crédibles

### Tiptap v3 (3.35.1, 27/11/2026)

- **Licence** : MIT pour le cœur et toutes les extensions `@tiptap/extension-*` vérifiées (table, image, youtube, details, drag-handle-react, unique-id, table-of-contents, file-handler, emoji, mathematics). Sont payants (plans de 49 à 999 $/mois, sans offre gratuite) : la collaboration cloud, les commentaires, l'IA, la conversion DOCX/PDF/ODT, Pages et le suivi des modifications. Rien de tout cela n'est requis ici. **Compatible.** Sources : https://github.com/ueberdosis/tiptap/blob/main/LICENSE.md, https://tiptap.dev/pricing
- **Maintenance** : société ueberdosis/Tiptap GmbH, environ 39 000 étoiles, versions hebdomadaires.
- **Format** : JSON ProseMirror (`{type, attrs, content, marks}`). Stable, mais le schéma est défini par les extensions choisies.
- **Serveur** :
  - Rendu : `@tiptap/static-renderer` (`/pm/react`, `/pm/html-string`, `/json/react`) fonctionne sans éditeur ni DOM, et un `nodeMapping` permet de brancher nos composants React.
  - Markdown vers JSON : `@tiptap/markdown` exporte `MarkdownManager({extensions}).parse()`, basé sur `marked`, sans DOM (lu dans le code source ; la doc ne montre que `editor.markdown`). Le HTML embarqué dans le Markdown est traité comme texte littéral côté serveur.
  - HTML vers JSON : `@tiptap/html` (export `node`/`server`) exige `happy-dom` en dépendance pair, instancié avec JS et chargements désactivés.
- **Blocs** : titres, listes, liens, tableaux, image (alt et title) et YouTube sont fournis. Sont à écrire comme nœuds personnalisés : la légende d'image (figure), l'encadré et les colonnes (`@tiptap/extension-columns` n'existe pas sur npm).
- **Intégration** : headless, React 17 à 19. Les « UI Components » MIT sont copiés par CLI ; leur technologie de style n'est pas vérifiée. Aucun CDN requis.
- **Accessibilité et i18n** : aucune déclaration trouvée. L'interface est la nôtre, donc en français par construction.
- **Sécurité** : GHSA-cp6q-959q-f8rh (« high », `mergeAttributes`/`__proto__`, corrigé en 3.30.4), ReDoS Markdown (3.30.5), et XSS de collage dans `prosemirror-view` < 1.42.3 (CVE-2026-104847, 10/2026).

### Plate (platejs 53.5.x, 11/2026)

- **Licence** : MIT pour le dépôt et les paquets `@platejs/*` vérifiés (markdown, layout, callout, table, media, caption, ai). Le statut payant ou non des modèles « Plate Plus » n'est pas vérifié. **Compatible.** Source : https://raw.githubusercontent.com/udecode/plate/main/LICENSE
- **Maintenance** : très actif, environ 16 700 étoiles, petite équipe (Ziad Beyens et al.). Les versions majeures sont fréquentes (49 en 06/2025, 53 en 04/2026, 54 en bêta) : coût de migration à prévoir.
- **Format** : JSON Slate (`[{type, children:[{text}]}]`).
- **Serveur** : c'est le mieux documenté.
  - Rendu : `<PlateStatic>` depuis `platejs/static` en Server Component, plus `serializeHtml`.
  - Markdown vers JSON : `@platejs/markdown` (`editor.api.markdown.deserialize`, remark/unified) avec `createSlateEditor` en script Node, sans DOM. La doc « Runtime boundaries » le prévoit explicitement.
  - HTML vers JSON sans DOM : non vérifié.
- **Blocs** : callout, table, media et caption, colonnes (`@platejs/layout`) existent en paquets. C'est la couverture la plus complète. La sérialisation Markdown des colonnes n'est pas vérifiée.
- **Intégration** : cœur headless, mais l'interface de référence (Plate UI) est du **shadcn avec Tailwind 4** (constaté dans `apps/www/package.json`). Le projet interdit Tailwind : tous les composants seraient à réécrire en CSS Modules.
- **Sécurité** : 12 avis en 2026, dont XSS dans la (dé)sérialisation HTML de `@platejs/core` (< 53.3.14), XSS dans les liens Markdown (< 53.3.12) et contournement de l'assainissement des URL d'embed (« high », < 53.1.4). Plusieurs concernent des exemples à copier (routes d'upload ou d'IA sans autorisation).

### BlockNote (0.57.0, 30/10/2026)

- **Licence** : `MPL-2.0` pour core, react, mantine, shadcn et server-util. Les paquets `@blocknote/xl-*` sont en `GPL-3.0 OR PROPRIETARY` : **multi-colonnes**, IA, exports PDF, DOCX, ODT et e-mail. La licence commerciale coûte 195 $/mois, avec un « tarif spécial » pour les associations mais pas d'exemption. **Compatible avec réserves : les colonnes sont exclues.** Sources : https://raw.githubusercontent.com/TypeCellOS/BlockNote/main/LICENSE.txt, https://www.blocknotejs.org/pricing
- **Maintenance** : actif, environ 10 400 étoiles, encore en 0.x avec ruptures possibles, petite équipe.
- **Format** : JSON de blocs (`id, type, props, content, children`), documenté.
- **Serveur** : `@blocknote/server-util` (`ServerBlockNoteEditor`) propose `tryParseMarkdownToBlocks`, `tryParseHTMLToBlocks` et `blocksToFullHTML`. Il **nécessite un DOM** (jsdom via `@blocknote/server-util/dom`) avec des globales persistantes ; la doc recommande un worker dédié et `serverExternalPackages` sous Next. Aucun rendu React officiel du JSON sans éditeur n'a été trouvé ; il faudrait écrire notre propre rendu.
- **Blocs** : titres, listes, table, image, vidéo et audio avec légende sont fournis. Le texte alternatif de l'image n'est pas vérifié. L'encadré est un bloc personnalisé à écrire. Les colonnes sont sous GPL.
- **Intégration** : c'est l'interface la plus complète (menu « / », glisser-déposer) via Mantine avec son propre CSS, ou shadcn. Les styles en ligne injectés par Mantine sont admis par notre CSP ; le reste de la compatibilité CSP n'a pas été testé.
- **Accessibilité et i18n** : dictionnaire **français fourni** (`fr.ts`). Accessibilité non vérifiée. Aucun avis de sécurité publié.

### Lexical (0.53.0, 28/10/2026)

- **Licence** : MIT. **Compatible.** Maintenu par Meta, environ 24 000 étoiles, version mensuelle, toujours en 0.x.
- **Format** : JSON d'état de l'éditeur (`root > children`), versionné par nœud.
- **Serveur** : `@lexical/headless` et `@lexical/markdown` fonctionnent sans DOM. `@lexical/html` exige jsdom. Il n'y a pas de rendu React officiel du JSON, donc il faut l'écrire.
- **Blocs** : `@lexical/table` est fourni. Image, encadré, colonnes et vidéo sont à écrire (présence d'exemples dans le playground non vérifiée).
- **Accessibilité** : c'est le seul à l'afficher officiellement (« follows best practices established in WCAG », compatible lecteurs d'écran). Headless. Aucun avis récent.

### Autres

- **Editor.js 2.31.7** (17/09/2026, Apache-2.0, environ 32 000 étoiles) : JSON de blocs très simple et rendu serveur trivial, mais rythme lent. Les colonnes ne passent que par des plugins communautaires datant de 2023. Pas d'import Markdown ou HTML officiel côté serveur. Interface en JS pur, sans React. Compatible, mais écosystème vieillissant.
- **Milkdown 7.23.1** (MIT, actif) : stocke du **Markdown**, pas du JSON. Hors préférence.
- **MDXEditor 4.5.0** (MIT, actif) : stocke du Markdown/MDX. Même remarque.
- **Slate 0.147** et **ProseMirror** (MIT, actifs) : briques nues où tout est à construire. Aucun intérêt face à Plate ou Tiptap pour un bénévole seul.
- **Puck 0.24.2** (MIT, actif, environ 13 800 étoiles) : constructeur de pages par composants React, JSON, `<Render>` côté serveur. Il traite bien les mises en page en colonnes. Son champ richtext est basé sur Tiptap (format stocké non vérifié). C'est un complément possible, pas un éditeur de texte.

## 3. Tableau comparatif

| Éditeur | Licence | Format stocké | MD/HTML vers JSON sans DOM | Colonnes | Interface | Maintenance |
|---|---|---|---|---|---|---|
| Tiptap 3 | OK (MIT) | JSON ProseMirror | MD oui ; HTML via happy-dom | À écrire | Headless | Très active, société |
| Plate 53 | OK (MIT) | JSON Slate | MD oui ; HTML non vérifié | Oui (MIT) | Headless, UI réf. Tailwind/shadcn | Très active, majeures fréquentes |
| BlockNote 0.57 | Réserves (MPL ; xl en GPL) | JSON blocs | Non (jsdom) | GPL ou payant | Complète (Mantine) | Active, 0.x |
| Lexical 0.53 | OK (MIT) | JSON | MD oui ; HTML via jsdom | À écrire | Headless | Active, Meta |
| Editor.js 2.31 | OK (Apache-2.0) | JSON blocs | Non officiel | Plugin ancien | UI propre, JS pur | Lente |
| Yoopta 6 | OK (MIT) | JSON | Non vérifié | Non | UI propre | Silencieuse depuis 05/2026 |
| Milkdown 7 | OK (MIT) | Markdown | Sans objet | Non | Crepe ou headless | Active |
| MDXEditor 4 | OK (MIT) | Markdown/MDX | Sans objet | Non | UI propre | Active |
| Slate / ProseMirror | OK (MIT) | JSON | À écrire | À écrire | Aucune | Actives |
| Puck 0.24 | OK (MIT) | JSON composants | Sans objet | Oui (mises en page) | Complète | Active |
| Quill 2 | OK (BSD-3) | Delta | Non | Non | UI propre | **À l'arrêt** |
| Novel 1 | OK (Apache-2.0) | JSON Tiptap | — | Non | Tailwind | **À l'arrêt** |
| Remirror 3 | OK (MIT) | JSON ProseMirror | Non vérifié | Non vérifié | Headless | Ralentie |
| TinyMCE 8 | **Non** (GPL) | HTML | — | — | Complète | Active |
| CKEditor 5 | **Non** (GPL) | HTML | — | — | Complète | Active |

## 4. Trois meilleurs choix (classement argumenté, sans décision)

1. **Tiptap v3.** Tout ce dont on a besoin est MIT, le rendu serveur passe par nos propres composants (`static-renderer` et `nodeMapping`), le Markdown se convertit en JSON sans DOM, le HTML via happy-dom isolé, et l'approche headless s'accorde avec les CSS Modules. **Risque principal** : toute l'interface d'édition (barre d'outils, accessibilité clavier et lecteur d'écran) et trois nœuds (figure avec légende, encadré, colonnes) sont à construire, et l'accessibilité RGAA repose entièrement sur nous. Tenir `prosemirror-view` à 1.42.3 ou plus.
2. **Plate.** C'est la meilleure couverture fonctionnelle sous MIT (callout, caption, colonnes, tables) et la meilleure histoire serveur documentée (`PlateStatic` en RSC, Markdown en script Node). **Risque principal** : l'interface de référence est en Tailwind/shadcn et doit être réécrite ; s'y ajoutent des majeures fréquentes et 12 avis de sécurité en 2026, dont plusieurs sur du code d'exemple copié.
3. **BlockNote.** C'est le chemin le plus rapide vers une interface « à la Notion » utilisable par des bénévoles, déjà traduite en français. **Risque principal** : colonnes sous GPL (à exclure), conversion serveur dépendante de jsdom avec globales, rendu public à écrire, version 0.x, et la MPL impose de publier les modifications des fichiers BlockNote eux-mêmes.

Lexical vient juste derrière : solide et affichant son accessibilité, mais c'est celui qui demande le plus de travail (nœuds et rendu).

## 5. Non vérifié

- Qualité réelle de l'accessibilité (clavier, lecteur d'écran) de chaque interface : aucun test, seules les déclarations ont été lues (Lexical).
- Compatibilité effective avec la CSP à nonce : aucun essai `build` + `start` ; aucun usage d'`eval` ou de CDN n'a été recherché dans le code.
- Poids des bundles.
- Plate : pages platejs.org en erreur 500 (colonnes, Plate UI) ; HTML vers JSON sans DOM ; Markdown et colonnes ; périmètre payant de Plate Plus.
- Tiptap : usage autonome de `MarkdownManager` lu dans le source, non documenté ni exécuté ; technologie de style des UI Components.
- BlockNote : texte alternatif du bloc image ; rendu React serveur officiel.
- Lexical : exemples de colonnes et d'image dans le playground.
- Yoopta : import Markdown/HTML sans DOM, SSR.
- Puck : format stocké du champ richtext.
- Les identifiants CVE cités sont ceux renvoyés par l'API GitHub, non recoupés avec NVD.
