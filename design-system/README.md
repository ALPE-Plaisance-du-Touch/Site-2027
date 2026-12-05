# ALPE — Design System

**ALPE — Association Locale de Parents d'Élèves, Plaisance du Touch.** Association loi 1901 fondée en 1987. Ce dépôt reconstruit *a posteriori* le design system de l'association, à partir du logo officiel et du site en production, pour un usage transversal : site internet, réseaux sociaux, print (affiches, flyers, panneaux d'événement).

---

## 1. Contexte

Douze établissements couverts, de la petite section à la terminale :

| Niveau | Établissements |
| --- | --- |
| Maternelles (5) | Le Blé en Herbe, La Rivière, Marcel Pagnol, Pauline Kergomard, Trois Pommes |
| Élémentaires (4) | Alphonse Daudet, Jacques Prévert, La Rivière, Marcel Pagnol |
| Collèges (2) | Jules Verne, Galilée (La Salvetat) |
| Lycée (1) | Dissard-Françoise (Tournefeuille) |

**Identité revendiquée :** LOCALE · INDÉPENDANTE et AUTONOME · APOLITIQUE. Fil directeur : « le bien-être de l'élève ».

**Chiffres structurants** — ~170 familles adhérentes · cotisation 10 € / famille · CA de 21 personnes, présidé par Charlotte Watier · ~60 bénévoles · pas de subvention municipale (hors prêt de salles et photocopies).

**Deux temps forts qui portent le modèle économique :**
- **Bourse aux vêtements et aux jouets** — 2× / an, espace Monestié, ~10 000 articles, 20 % prélevés sur les ventes, une part reversée aux coopératives scolaires.
- **Forum des métiers et des formations** — 35ᵉ édition les 18–19 février 2026, +90 exposants, ~1 100 collégiens de 8 établissements, précédé d'une « nocturne des métiers » (~60 professionnels, tout public).

**Autres actions :** représentation des parents dans les instances, commission cantine, actions éco-citoyennes.

## 2. Sources utilisées

- `uploads/Logo-ALPE-Complet-CouleursRVB-300dpi.jpg` — logo officiel couleurs RVB 300 dpi (806×554). **Seule source graphique fournie.** Toutes les couleurs de marque sont échantillonnées de ce fichier.
- **Site en production** : https://alpe-plaisance.org/ — WordPress + thème Avada. Pages lues : accueil, `/lassociation/`, `/nos-actions/bourse-aux-vetements/`. Le thème est un template générique du marché : sa mise en page a servi de référence pour l'**architecture d'information et les gabarits de page**, pas pour l'identité visuelle (le site actuel n'exprime que faiblement la marque).
- **Réseaux** : facebook.com/ALPEPlaisanceDuTouch · instagram.com/alpeplaisancedutouch · LinkedIn « forum-des-metiers-alpe ».
- Aucun code source, aucun fichier Figma, aucune charte graphique, aucun binaire de police n'a été fourni.

> ⚠️ **Aucun logo n'a été redessiné.** Les fichiers d'`assets/` sont tous des **dérivés programmatiques** du JPG fourni (détourage du blanc, recadrage, mise à l'échelle). Voir § Iconographie.

---

## 3. Content fundamentals

**Langue.** Français exclusivement. Orthographe soignée, apostrophes typographiques (`'`), accents sur les capitales (« ÉLÈVES », « Événements »).

**Personne.** **« Nous » pour l'association, « vous » pour les familles.** C'est la règle la plus constante de la marque, reprise telle quelle du site : « Nous sommes une association LOCALE », « Nous aurons le plaisir de vous accueillir ». Jamais de « je ». Jamais de nous-collectif abstrait type « l'association informe que » — ALPE parle à la première personne du pluriel, c'est un groupe de parents qui s'adresse à d'autres parents.

**Ton.** Chaleureux, bénévole, factuel. Deux registres cohabitent :
- *Registre convivial* pour les événements — « Une de nos manifestations préférée !!! », « À très vite ! », signatures d'équipe (« L'Équipe Bourse ALPE »). Points d'exclamation autorisés, y compris multiples, dans les annonces d'événement.
- *Registre institutionnel sobre* pour les statuts, l'adhésion, la représentation — phrases longues, pas d'exclamation, vocabulaire précis (« association loi 1901 », « membres du bureau », « instances »).

**Casing.** Phrase case partout (titres compris) : « Bourse aux vêtements », « Les établissements », « Nos actions ». Les **capitales sont un outil d'emphase sémantique**, réservé aux trois valeurs (LOCALE, INDÉPENDANTE, APOLITIQUE) et au bloc signature du logo (« PLAISANCE DU TOUCH »). Jamais de titre en Title Case anglo-saxonne.

**Emphase.** Le **gras** porte l'information actionnable : dates, horaires, montants, chiffres clés — « **Samedi 18 Avril de 9h à 18h** », « **10000 articles sont proposés à la vente** », « cotisation est de **10€ par famille** ». Ne jamais mettre en gras un adjectif.

**Chiffres et dates.** Format français : `18 & 19 février 2026`, `9h à 18h`, `10 €`, `35ᵉ édition`. Les gros volumes s'écrivent en toutes lettres au chiffre près quand ils impressionnent (10 000 articles, 90 exposants, 1 100 collégiens) — c'est la preuve d'échelle de l'association.

**Emoji.** Usage **très parcimonieux et fonctionnel uniquement** : ⚠️ en tête d'une information de dernière minute ou d'une contrainte (« ⚠️ Tous nos créneaux déposants sont maintenant complets »). Pas d'emoji décoratif, pas d'emoji dans les titres, pas de 🎉 / 😊 / 👨‍👩‍👧.

**Longueurs types.** Titre de page : 1–4 mots. Chapeau : 1 phrase. Carte actualité : titre + 2 lignes d'extrait suivies de `[...]`. Bouton : 1–2 mots à l'impératif ou à l'infinitif (« Adhérez », « Contactez-nous », « Déposer », « En savoir plus »).

**À éviter.** Jargon marketing (« solution », « expérience », « écosystème »), superlatifs vides, storytelling. Toute formulation politique ou partisane — l'apolitisme est statutaire et s'entend aussi dans l'écriture.

---

## 4. Visual foundations

### Couleurs
Trois couleurs de marque, échantillonnées dans le logo. Elles suffisent — la palette ne doit pas s'élargir.

| Rôle | Token | Hex | Usage |
| --- | --- | --- | --- |
| Primaire | `--blue-500` | `#00A0D0` | Couleur de marque : aplats, filets, bandeaux, tout le print. À l'écran, boutons et liens prennent `--blue-700` (voir Contraste) |
| Secondaire | `--orange-500` | `#F08040` | Couleur de marque : temps forts, accents chauds, date et lieu en print. À l'écran, le bouton d'action principale prend `--orange-700` |
| Accent | `--yellow-500` | `#FFE000` | **Jamais du texte, jamais un fond de bloc.** Uniquement le « swoosh » : soulignement, filet, pastille, trait de séparation |
| Encre | `--blue-800` `#005070` | | Titres longs et texte sur fond clair quand le bleu 500 manque de contraste |

Ratio d'emploi visé : **bleu 70 % / orange 25 % / jaune 5 %**. Deux couleurs de fond maximum par support. Les neutres sont légèrement froids pour cohabiter avec le bleu (`--grey-50` `#F4F7F9` est le gris de fond de référence).

**Contraste à l'écran (depuis la v1.2).** Les trois couleurs du logo restent la marque, mais elles sont trop claires pour porter du texte : le blanc sur `--blue-500` fait 3,0:1 et sur `--orange-500` 2,7:1, quand le RGAA demande 4,5:1. À l'écran, les alias sémantiques pointent donc vers des teintes plus foncées de la même famille :

| Usage | Token | Teinte | Contraste |
| --- | --- | --- | --- |
| Bouton plein, contrôle coché, onglet actif | `--brand-primary` | `--blue-700` | blanc à 6,0:1 |
| Bouton de l'action principale | `--brand-secondary` | `--orange-700` | blanc à 4,8:1 |
| Lien | `--text-link` | `--blue-700` | 6,0:1 sur blanc |
| Texte orange (sur-titre, pastille), lien survolé | `--text-accent`, `--text-link-hover` | `--orange-800` | 7,3:1 sur blanc |
| Texte secondaire | `--text-muted` | `--grey-600` | 7,1:1 sur blanc |
| Succès, alerte, erreur | `--success-fg`, `--warning-fg`, `--danger-fg` | `--green-700`, `--amber-700`, `--red-700` | 5,9:1 au moins sur leur fond |

`--blue-500` et `--orange-500` ne servent plus qu'aux aplats sans texte courant, aux filets et au print, qui n'est pas concerné : une affiche garde le bleu et l'orange du logo. Sur un aplat `--surface-brand` (bleu 500), on ne pose qu'un titre blanc de 24 px ou plus ; pour du texte courant sur fond bleu, prendre `--surface-inverse` (bleu 800).

### Typographie
Le logo combine deux caractères : un **rond géométrique à contour** pour « ALPE » et un **humaniste amical** pour la ligne descriptive. Aucun binaire fourni → substitutions Google Fonts, à valider :

- `--font-display` **Baloo 2** — titres d'affiche, hero, chiffres clés. Poids 700/800.
- `--font-heading` **Quicksand** — titres de page et de carte, navigation. Poids 600/700. C'est la police la plus proche de la ligne « PLAISANCE DU TOUCH » (rond géométrique, terminaisons douces) — l'employer en capitales + `--tracking-caps` pour retrouver ce traitement.
- `--font-body` **Nunito** — courant du texte, formulaires, UI. Poids 400/600/700.

Échelle : voir `tokens.json` (styles de texte) et `components/bundle.css` (variables `--text-*`). Corps de texte long à `--text-md` (17px) / `--leading-relaxed` (1.65) — public parent, lisibilité avant densité. `text-wrap: pretty` sur les titres.

### Formes, rayons, cartes
Le logo n'a aucun angle vif : **les rayons sont généreux**. Cartes `--radius-lg` (18px), aplats de section `--radius-2xl` (32px), contrôles en pilule (`--radius-pill`). Aucun carré à angle droit sauf image plein cadre.

**Carte** = fond blanc + `--shadow-sm` + bordure `1px --border-subtle`. Au survol : `--shadow-lg` et translation `-2px` sur Y. Pas de bordure colorée sur un seul côté (motif à proscrire). Une carte « temps fort » se distingue par un **filet supérieur de 4px** en bleu ou orange, jamais par un fond saturé.

### Ombres, transparence, flou
Ombres douces et **teintées de bleu profond** (`rgba(3,59,83,·)`), jamais de noir pur. Pas d'ombre au-delà de `--shadow-lg` en interface ; `--shadow-xl` réservé aux modales. Transparence : uniquement pour les **dégradés de protection** sous un texte posé sur photo (`linear-gradient(transparent → rgba(3,59,83,.72))`), et pour les états survolés d'aplats (`rgba` de la couleur à 8–12 %). **Aucun flou d'arrière-plan (`backdrop-filter`)** — hors vocabulaire de la marque. Préférer une **capsule opaque** (fond blanc, rayon pill) à un dégradé de protection quand le texte est court.

### Fonds et motifs
1. Blanc, par défaut.
2. `--grey-50`, pour alterner les sections.
3. Aplat bleu profond `--blue-800` pour une section d'appel à l'action à l'écran ; aplat bleu `--blue-500` pour un bandeau print ou un bandeau d'écran qui ne porte qu'un grand titre.
4. **Le swoosh jaune** : une courbe unique, ample, passant derrière un titre ou un bloc — c'est le seul ornement graphique de la marque, directement issu du logo. À utiliser une fois par support, pas plus.

Pas de dégradé multicolore, pas de dégradé violet-bleu, pas de texture, pas de grain, pas de motif répété. L'imagerie est **photographique et documentaire** : photos réelles d'événements (bourse, forum, stands), lumière naturelle, tonalité chaude, cadrage large sur les groupes. Pas d'illustration vectorielle, pas de banque d'images corporate. Aucune illustration de marque n'existe hors du logo.

### Mouvement
Discret et utile. Entrées en fondu + translation 8px vers le haut, `--duration-base` (220 ms), `--ease-out`. Survols en `--duration-fast` (150 ms). `--ease-soft-back` réservé à une confirmation (badge d'inscription validée). Pas de parallaxe, pas d'apparition au défilement en cascade sur toute une page, pas de rebond décoratif. Respecter `prefers-reduced-motion`.

### États
- **Survol** — boutons pleins : couleur d'un cran plus foncée (`-800`) ; boutons fantômes : fond `--surface-brand-soft` ; cartes : ombre + `translateY(-2px)` ; liens : passage au **orange** avec soulignement 1px.
- **Pression** — `scale(var(--press-scale))` = 0.98 + couleur `-900`. Pas de déplacement vers le bas.
- **Focus** — jamais supprimé : `--shadow-focus`, un liseré blanc de 2px puis un anneau plein `--blue-700` de 3px. Sur les surfaces bleues, `--shadow-focus-orange` : même liseré blanc, anneau orange.
- **Désactivé** — opacité 0.45, `cursor: not-allowed`, aucune ombre.
- **Sélectionné / actif** — pastille pleine dans la couleur de marque, texte blanc.

### Layout
Conteneur `1200px`, colonne de lecture `760px`, gouttière 24px, rythme vertical de section `80px` (`48px` en tight). Grille 12 colonnes sur desktop, 1 colonne sous 768px. Header **collant** (sticky) opaque blanc avec `--shadow-sm` une fois défilé — pas de header transparent. Tout est aligné sur une grille de 4px : si une valeur ne tombe pas sur la grille, c'est une erreur, pas une intention.

### Réseaux sociaux
Format carré 1080×1080 et story 1080×1920, logo toujours en haut à gauche ou centré haut, marge de sécurité = hauteur du logo. Minimum 24 px de corps.

---

## 4 bis. Print — affiches, flyers, panneaux

Le print n'est pas une déclinaison secondaire chez ALPE : l'affichage devant les écoles et le flyer glissé dans le cahier de liaison sont les deux premiers canaux de l'association, devant le site. Cette section est normative. Cartes détaillées dans l'onglet **Print** du design system.

### Formats

| Support | Format fini | Fond perdu | Résolution |
| --- | --- | --- | --- |
| Affiche A3 (affichage écoles, commerces) | 297×420 mm | 3 mm | 300 dpi |
| Affiche A4 (photocopie interne) | 210×297 mm | 3 mm | 300 dpi |
| Flyer A5 (cahier de liaison) | 148×210 mm | 3 mm | 300 dpi |
| Flyer DL (comptoir, stand) | 99×210 mm | 3 mm | 300 dpi |
| Panneau d'événement | 800×1200 mm | 5 mm | 150 dpi |
| Roll-up (forum) | 850×2000 mm | 5 mm | 150 dpi |

Pas de format hors normes ISO. Une affiche est **toujours en portrait**.

### Marges
**Zone de sécurité = 1/12 du petit côté**, jamais moins de 10 mm (A3 : 25 mm · A4 : 17,5 mm · A5 : 12 mm). Tout le texte et le logo vivent dedans. Seul un aplat de couleur est autorisé à franchir le trait de coupe, jusqu'au fond perdu.

### Couleurs en CMJN
Conversions de référence, **à valider avec l'imprimeur** :

| Couleur | RVB | CMJN | Pantone ≈ |
| --- | --- | --- | --- |
| Bleu ALPE | `#00A0D0` | 100 / 23 / 0 / 18 | 2925 C |
| Orange ALPE | `#F08040` | 0 / 47 / 73 / 6 | 157 C |
| Jaune swoosh | `#FFE000` | 0 / 12 / 100 / 0 | Yellow C |
| Encre profonde | `#005070` | 100 / 45 / 20 / 45 | 3025 C |

Encrage total ≤ 300 %. Petit texte en noir 100 % seul, jamais en noir riche. **Contrôle systématique en niveaux de gris** : beaucoup de tirages passent par la photocopieuse — le jaune y disparaît, il ne doit donc jamais porter d'information.

### Typographie print (base A4 ; × 1,41 pour A3, × 0,71 pour A5)
Titre Baloo 2 800 à 54–72 pt (interlignage 0,92) · date & lieu Baloo 2 700 à 28–36 pt en orange · sous-titre Quicksand 700 à 18–22 pt · surtitre Quicksand 600 capitales 11–13 pt · bloc pratique Nunito 11–14 pt · mentions 8 pt plancher. **12 pt minimum pour toute information que le lecteur doit retenir.** Tout est ferré à gauche, jamais justifié.

### Anatomie d'une affiche — cinq bandes, dans cet ordre
1. **Bandeau bleu** pleine largeur (≈ 12 % de la hauteur), logo en réserve blanche à gauche, hauteur ≥ 15 mm en A4. Rien d'autre.
2. **Titre** Baloo 2 bleu, 3 mots max par ligne, + le **swoosh jaune** une seule fois, sous le titre.
3. **Date & lieu** — le seul bloc orange de l'affiche, immédiatement sous le titre.
4. **Respiration** — vide assumé, ou une photo documentaire pleine largeur. Jamais d'illustration vectorielle.
5. **Bloc pratique** sur fond bleu clair, rayon 18 px : tarif, modalités, contact, terminé par l'URL.

### Flyer
Le recto ne porte **qu'une idée** (quoi, quand, où) ; tout le détail va au verso, en 11–12 pt sur fond blanc, sans réserve sur aplat. Le logo n'apparaît qu'une fois, au recto ; le verso se signe par l'URL et « association loi 1901 ». Le flyer voyage plié dans un cartable : aplats francs, aucun dégradé.

### Fichier de livraison
PDF/X-1a, polices incorporées ou vectorisées, une page par support, traits de coupe + fond perdu, CMJN Fogra39. Relecture à deux paires d'yeux (dates, horaires, lieu, tarif, URL), dont un membre du bureau.

> ⚠️ **Dette bloquante pour le print.** Aucun logo vectoriel n'existe. Le fichier source est un JPG 806×554 : il ne dépasse pas **68 mm de large** à 300 dpi. Au-delà de l'A4, demander l'EPS/AI à l'association avant tout tirage.

---

## 5. Iconographie

- **Le logo est le seul actif graphique de la marque.** Il combine un pictogramme (deux visages souriants, fille orange / garçon bleu, dessinés au trait rond) + le mot « ALPE » en lettrage à contour + la ligne descriptive. Ne jamais séparer le lettrage de la ligne descriptive dans un usage officiel ; le pictogramme seul (`logo-alpe-mark.png`) est admis en avatar de réseau social ou favicon, et `logo-alpe-square-512.png` comme tuile carrée.
- **Aucune icône propre n'existe.** Le site en production s'appuie sur **Font Awesome** (livré par le thème Avada) pour ses icônes sociales et utilitaires. Le design system conserve ce choix : **Font Awesome 6 Free**, chargé depuis CDN, style `solid` pour les actions et `brands` pour les réseaux. Aucun fichier d'icône n'a pu être copié du site (les binaires ne sont pas accessibles depuis ce projet) — **substitution CDN à valider**.
- Épaisseur et taille : icône 20px dans un contrôle 42px, 24px dans un bandeau. Couleur = couleur du texte adjacent, jamais une troisième couleur.
- **Ne jamais dessiner une icône ni un pictogramme à la main** pour ALPE. Si un symbole manque, prendre Font Awesome ; s'il n'existe pas, écrire le mot.
- **Emoji** : voir Content fundamentals — seul ⚠️ est admis, en contexte d'alerte.
- **Caractères unicode** comme icônes : `→` autorisé dans les liens « En savoir plus → ». Rien d'autre.

### `assets/`
| Fichier | Description |
| --- | --- |
**Logo officiel — en vigueur** (logo historique de 1987)

| Fichier | Description |
| --- | --- |
| `logo-alpe-full-transparent.png` | Logo complet, fond transparent — **variante à privilégier** |
| `logo-alpe-full.png` | Logo complet, fond blanc (683×432) |
| `logo-alpe-mark.png` | Pictogramme seul (les deux visages), transparent |
| `logo-alpe-square-512.png` | Tuile carrée 512×512, fond blanc — favicon, avatar |
| `uploads/Logo-…-300dpi.jpg` | Fichier source d'origine (à conserver pour le print) |

**Dette** : pas de vectoriel, ni de variante monochrome ou fond foncé — à demander à l'association.

**Piste « Logo 2026 » — brouillon, NON RETENUE**

Une refonte a été explorée en juillet 2026 puis écartée. Ses fichiers restent dans `assets/` (`logo-v2-*.svg`, `logo-alpe-v2-*.png`) et sa carte dans l'onglet **Brouillons**, uniquement pour le suivi. **Ne pas les utiliser** : aucun composant, gabarit ni support ne doit y faire référence. Détail dans `versions.md`.

### Logo 2026 — en vigueur
Le logo de 1987 est remplacé par la refonte validée le 25 juillet 2026. Tous les principes d'origine sont conservés — deux visages d'enfants souriants (fille orange, garçon bleu), la courbe jaune, la ligne descriptive + « PLAISANCE DU TOUCH » — l'exécution est modernisée :

| Principe conservé | Modernisation |
| --- | --- |
| Deux visages souriants | Tracé d'**épaisseur constante** (8 unités, terminaisons rondes), cercles parfaits, **inclinés de 14° vers l'extérieur** |
| Fille orange / garçon bleu | Différenciation réduite à l'essentiel : mèche latérale à gauche, houppe à droite |
| Lettrage « ALPE » | Composé en **Grandstander SemiBold 600**, le **L** en orange pour *Locale* |
| Ombre portée, contour double | **Supprimés** — à plat, une seule couleur pleine par lettre |
| Courbe jaune | Devient la **ligne de sol du pictogramme** : le picto est autonome sans perdre le swoosh |
| Une seule version | 5 verrouillages (vertical, horizontal, picto, monochrome, réserve) + formats court / complet en carré et rectangulaire |

**Manquant** — à fournir par l'association : logo vectoriel (SVG/EPS/AI), variante monochrome et fond foncé, photothèque des événements (bourse, forum), binaires de police officiels.

---

## 6. Index du dépôt

- `versions.md` — version en vigueur, dettes connues, procédure de validation et d'évolution.
- `styles.css` — point d'entrée unique (liste d'`@import`) : `tokens.css` puis `components/bundle.css`.
- `tokens.json` : couleurs, familles et styles de texte, espacements, rayons, ombres ; `tokens.css` en est la compilation.
- `components/bundle.css` : ce que `tokens.css` ne déclare pas : échelle `--text-*`, interlignages, graisses, mouvement, valeurs par défaut des composants, styles de base.
- `assets/` — logos (voir tableau ci-dessus).
- `guidelines/` — cartes spécimen des fondations restées en place (`spacing-layout.card.html`, `type-body.card.html`, `type-caps.card.html`, `type-display.card.html`, `type-heading.card.html`, `type-scale.card.html`).
- `components/Logo*/`, `components/LeSwoosh/`, `components/Mouvement/` : pages de marque ; `components/Print*/preview.html` : pages **du print** (formats, marges, CMJN, typographie, anatomie d'affiche, flyer, checklist) ; `components/SiteWeb/` : le site, monté depuis `ui_kits/website/`.
- `components/` — primitives React : `bundle.js` (compilé), `index.d.ts`, et par composant `<Composant>/README.md`, `<Composant>.d.ts` et `preview.html`. Sources :
  - `actions/` — `Button`, `IconButton`
  - `forms/` — `Input`, `Select`, `Checkbox`, `Radio`, `Switch`
  - `display/` — `Avatar`, `Card`, `Badge`, `Tag`, `StatTile`, `SectionTitle`, `EventCard`, `SchoolChip`, `Swoosh`
  - `navigation/` — `Tabs`, `Breadcrumb`
  - `feedback/` — `Dialog`, `Toast`, `Tooltip`, `Callout`
- `ui_kits/website/` — recréation du site alpe-plaisance.org (accueil, association, bourse, adhésion).
- `templates/affiche-evenement/` — affiche A4 print (bourse, forum, réunion), champs éditables.
- `templates/post-reseaux/` — post carré 1080×1080 et story 1080×1920.
- `assets/notes/SKILL.from-standalone.md` — enveloppe Agent Skill (téléchargeable pour Claude Code).

### Additions volontaires
Aucune source ne définissait d'inventaire de composants (site sous thème générique, pas de Figma, pas de code). Le jeu de primitives est donc un **jeu standard** dimensionné aux besoins réels de l'association, plus quatre pièces spécifiques à ALPE : `EventCard` (bourse / forum), `StatTile` (chiffres clés), `SchoolChip` (les 12 établissements), `Swoosh` (le trait jaune du logo). `Avatar` (portrait ou initiale du prénom) a été ajouté en v1.2 pour la page de l'équipe du site.
