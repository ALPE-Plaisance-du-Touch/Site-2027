# Versions du design system ALPE

## v1.0 — Base VALIDÉE par ALPE le 25 juillet 2026

> Base de référence intangible. Toute évolution passe désormais par une nouvelle entrée de version ci-dessous.

Périmètre figé : tokens (couleurs échantillonnées du logo, type, espacement, rayons, ombres, mouvement), 20 cartes de fondations, 21 composants, UI kit site web (4 écrans), 2 gabarits print / réseaux sociaux, `SKILL.md`.

**Dettes connues, reportées à v1.1** (aucune n'invalide la base) :
- Polices substituées (Baloo 2 / Quicksand / Nunito) — en attente des binaires d'origine.
- Logo dérivé du JPG 300 dpi — en attente du vectoriel, du monochrome et de la variante fond foncé.
- Aucune photothèque — zones image volontairement vides.
- Icônes Font Awesome 6 en CDN, hérité du thème Avada du site.

### Ce que « valider » veut dire, concrètement
1. **Relire l'onglet Design System** carte par carte (Colors, Type, Spacing, Brand, Components) et me signaler tout écart avec ce que vous reconnaissez de la marque.
2. **Ouvrir `ui_kits/website/index.html`** et cliquer les 4 écrans : c'est le test le plus parlant, les fondations y sont assemblées.
3. **Ouvrir les 2 gabarits** (`templates/`) et vérifier qu'une affiche et un post réels tiennent dedans sans rien casser.
4. Dire « v1.0 validée » — je note la date ici et la base devient intangible : les évolutions passent alors par une nouvelle entrée de version.

## Proposition « Logo 2026 » — à l'étude, pas en vigueur

> Le logo officiel de l'association reste celui de **1987** (`logo-alpe-full-transparent.png` et ses dérivés). La refonte ci-dessous est une **proposition en attente de décision**, sans valeur normative. Aucun support ne doit l'utiliser tant qu'elle n'est pas adoptée.

Élaborée en juillet 2026 en quatre tours (formes de visages → typographies → graisses → verrouillages), elle aboutit à :
- **Pictogramme** : deux têtes d'enfants au trait rond d'épaisseur constante, inclinées de 14° vers l'extérieur (variante F2), fille orange `#f08040` / garçon bleu `#00a0d0`, courbe jaune `#ffe000` en ligne de sol.
- **Lettrage** : Grandstander SemiBold 600, le **L** en orange pour *Locale*.
- **Baseline** : Quicksand — « Association *Locale* de Parents d'Élèves » + « PLAISANCE DU TOUCH ».
- **Verrouillages** : vertical, horizontal, picto, monochrome, réserve + formats court / complet en carré et rectangulaire.

Fichiers de la proposition : `assets/logo-v2-*.svg` et `assets/logo-alpe-v2-*.png`, et la carte **Brouillons → « Logo 2026 (brouillon) »**. Le token `--font-logo` (Grandstander) reste déclaré dans `tokens.json` (famille `logo`) mais n'est utilisé par aucun composant ni gabarit.

**Si la proposition est adoptée** : il faudra vectoriser le lettrage (Grandstander n'est chargée que depuis le CDN Google, donc absente en impression) avant tout déploiement.

## Comment travailler les évolutions

**Trois natures de demande, trois traitements :**

| Nature | Exemple | Traitement |
| --- | --- | --- |
| **Correction** | un hex faux, un rayon trop grand, une faute de copie | patch direct dans la base, noté en `v1.0.x` |
| **Ajout** | un composant qui manque (Accordion, Timeline), un gabarit (flyer A5, bannière Facebook), un écran | ajouté à la base sans toucher à l'existant, noté en `v1.1` |
| **Changement de direction** | « le bleu doit être plus profond », « les cartes doivent être plus denses » | exploré **à côté** de la base (variantes comparables), puis fusionné une fois tranché |

**Règle de sécurité :** je ne modifie jamais un token de la base pour un besoin ponctuel. Si un support demande une couleur ou une taille absente, c'est soit un alias sémantique en plus, soit le signe que la base doit évoluer — et on en parle.

**La bonne façon de me lancer une évolution :** nommez le support ou l'écran concerné, ce qui ne va pas, et le résultat attendu. Exemple utile : « sur l'affiche, la date se perd — il faut qu'elle se lise à 3 mètres ». Exemple à éviter : « rends l'affiche plus dynamique ».

## v1.1 — PUBLIÉE le 24 août 2026

**Ajout : section Print normative.** Le print était traité en un paragraphe ; c'est désormais une section complète, parce que l'affichage devant les écoles et le flyer du cahier de liaison passent avant le site dans la diffusion réelle de l'association.

Nouveau groupe **Print** dans l'onglet Design System, 7 cartes (`components/Print*/preview.html`) :

| Carte | Ce qu'elle fixe |
| --- | --- |
| Formats & fonds perdus | A3, A4, A5, DL, panneau 800×1200, roll-up 850×2000 — fond perdu 3 mm (5 mm en grand format), 300 dpi / 150 dpi |
| Marges & zone de sécurité | Zone de sécurité = **1/12 du petit côté**, plancher 10 mm. Seul un aplat franchit la coupe |
| Couleurs en CMJN | Conversions des 4 couleurs + Pantone approchés, encrage ≤ 300 %, contrôle niveaux de gris obligatoire |
| Typographie print | Échelle en points sur base A4 (× 1,41 en A3, × 0,71 en A5), plancher 8 pt, 12 pt pour l'information utile |
| Anatomie d'une affiche | Les 5 bandes fixes : bandeau, titre + swoosh, date & lieu, respiration, bloc pratique |
| Flyer recto / verso | Une idée au recto, tout le détail au verso ; logo une seule fois |
| Checklist avant impression | 9 contrôles de fichier (PDF/X-1a, CMJN Fogra39, coupe, dpi, relecture) |

La section **« 4 bis. Print »** du `readme.md` reprend l'ensemble sous forme normative, et l'ancien paragraphe « Print & réseaux sociaux » a été scindé (le volet réseaux sociaux reste dans les Visual foundations).

**Rien de la base v1.0 n'a été modifié** : aucun token, aucun composant, aucun gabarit touché. Addition pure, conforme à la règle « Ajout » du tableau ci-dessus.

**Deux points à trancher avec l'association :**
- Les valeurs **CMJN sont des conversions du RVB**, pas des références mesurées. À faire valider par l'imprimeur, ou à remplacer par les vrais Pantone si l'association les possède.
- **Dette bloquante pour le print** : sans logo vectoriel, le fichier source (JPG 806×554) ne dépasse pas **68 mm de large à 300 dpi**. Toute impression au-delà de l'A4 exige l'EPS/AI.

## v1.2 — PUBLIÉE le 3 décembre 2026

Version préparée pour la réécriture du site (projet « Site 2027 »), dont les maquettes ont été validées le 2 décembre 2026. Trois changements, un par nature de demande.

**Correction.** Le lycée s'appelle « Marie-Louise Dissard-Françoise », avec un d : la graphie « Dissart » est corrigée dans le readme, le kit du site et l'aperçu de `SchoolChip`.

**Ajout : composant `Avatar`.** Portrait rond d'une personne, en quatre tailles (32, 44, 72, 96 px). Sans photo, ou si elle ne se charge pas, il affiche l'initiale du prénom en blanc sur `--surface-inverse`. Il sert à la page de l'équipe et à la gestion des mandats.

**Évolution de la base : contrastes à l'écran.** Le site vise le RGAA 4.1 (4,5:1 pour le texte, 3:1 pour les composants). Plusieurs alias sémantiques pointaient vers des teintes trop claires ; ils pointent désormais vers une teinte plus foncée de la même famille. Aucune couleur du logo n'est modifiée, et le print garde `--blue-500` et `--orange-500`.

| Token | Avant | Après | Contraste obtenu |
| --- | --- | --- | --- |
| `brand-primary` / `-hover` / `-active` | bleu 500 / 600 / 700 | bleu 700 / 800 / 900 | libellé blanc 3,0 → 6,0:1 |
| `brand-secondary` / `-hover` / `-active` | orange 500 / 600 / 700 | orange 700 / 800 / 900 | libellé blanc 2,7 → 4,8:1 |
| `text-link` | bleu 600 | bleu 700 | 4,2 → 6,0:1 sur blanc |
| `text-link-hover` | orange 600 | orange 800 | 3,4 → 7,3:1 sur blanc |
| `text-accent` (nouveau) | — | orange 800 | texte orange : sur-titres, pastilles |
| `text-muted` | gris 500 | gris 600 | 4,2 → 6,6:1 sur `surface-muted` |
| `text-subtle` | gris 400 | gris 500 | 2,9 → 4,5:1 sur blanc |
| `success-fg` | vert 500 | `green-700` `#1f6b30` (nouveau) | 2,8 → 5,9:1 sur son fond |
| `warning-fg` | ambre 500 | `amber-700` `#7a5600` (nouveau) | 2,1 → 6,1:1 sur son fond |
| `danger-fg` | rouge 500 | `red-700` `#a82828` (nouveau) | 3,8 → 6,1:1 sur son fond |
| `info-fg` | bleu 600 | bleu 700 | 3,8 → 5,4:1 sur son fond |
| `shadow-focus` | anneau bleu 500 à 35 % | liseré blanc 2px + anneau bleu 700 plein 3px | anneau visible à 6,0:1 |
| `shadow-focus-orange` | anneau orange à 35 % | liseré blanc 2px + anneau orange plein 3px | le liseré blanc porte le contraste |

Dans les composants : libellé des boutons `outline` et `ghost` et des `IconButton` en bleu 700 (au lieu de 600) ; texte orange des `Badge`, `SchoolChip` et sur-titres de `SectionTitle` en `text-accent` ; mention « Photo de l'événement » d'`EventCard` en bleu 700. Dans le kit du site, la section d'appel à l'adhésion passe sur `surface-inverse`. Les cartes Print et Logo citent maintenant `--blue-500` et `--orange-500` directement, pour ne pas suivre les alias d'écran.

**Reste hors norme, en connaissance de cause :**
- `surface-brand` reste le bleu 500 du logo : n'y poser qu'un titre blanc de 24 px ou plus (3,0:1), jamais de texte courant.
- Les pictogrammes décoratifs `--blue-400` d'`EventCard` (horloge, lieu) restent clairs : ils doublent un texte et ne portent pas d'information.
- Les gabarits `templates/` (affiche, post) ne sont pas concernés : ce sont des supports print et image.

## Journal

- **3 décembre 2026 — v1.2 publiée** — correction « Dissard », composant `Avatar`, alias de couleur et anneau de focus mis au niveau de contraste du RGAA.
- **24 août 2026 — v1.1 publiée** — section Print (7 cartes + readme normatif). Base v1.0 intacte.
- **25 juillet 2026 — proposition de logo 2026** — 5 déclinaisons SVG soumises à décision ; la décision n'est pas prise, le logo de 1987 reste en vigueur.
- **25 juillet 2026 — v1.0 validée** — Construction initiale à partir du logo officiel et du site alpe-plaisance.org. Deux correctifs avant validation : alignement des chiffres du bandeau `StatTile` (`align-items: start`) et non-césure des grands nombres (`white-space: nowrap`).
