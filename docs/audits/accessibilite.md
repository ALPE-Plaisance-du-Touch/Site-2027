# Audit d'accessibilité — lot 7

Revue faite le 21 décembre 2026 sur `dev-j` (commit 804daff), au regard du RGAA 4.1.2. Elle reste **provisoire** tant que l'écoute au lecteur d'écran, qui revient à Julien, n'est pas faite : dix critères l'attendent.

## Échantillon

- Pages publiques : accueil, l'association, l'équipe, une action, un établissement, les actualités et un article, l'agenda et un événement, l'adhésion, le contact, la connexion, la mesure d'audience, les mentions légales, la page introuvable.
- Administration : tableau de bord ; les listes des actualités, des familles, des mandats, des comptes, des messages et des présences ; les formulaires d'une actualité (éditeur compris), d'une famille, d'un mandat, d'un événement et des réglages.

## Méthode

- Chaque page de l'échantillon, à 320 et à 1280 pixels de large, parcourue au clavier par un script : premier arrêt, lien d'évitement, nombre d'arrêts, focus visible à chaque arrêt, focus sur un élément caché, piège, ordre ; puis titres, zones, langue, images, liens, boutons, champs et leurs étiquettes, tableaux, nouvelles fenêtres, médias, défilement horizontal.
- Le même défilement mesuré avec l'espacement du texte élargi que demande le critère 10.12.
- axe-core, qui contrôle déjà chaque page du site à chaque modification (`e2e/accessibility.spec.ts`), et Lighthouse (accessibilité : 100 sur toutes les pages publiques de dev-j).
- Le code, pour ce que la page ne montre pas : textes alternatifs obligatoires à la publication, tableaux de l'administration, messages de statut.

## Résultat

Sur les 73 critères applicables, 63 sont conformes, aucun n'est non conforme et 10 attendent l'écoute ou la relecture des contenus : **taux provisoire de 100 %** sur les critères évalués (63 sur 63). 33 critères ne s'appliquent pas : pas de cadre, de vidéo, de son, de CAPTCHA ni de moteur de recherche.

Corrigé pendant l'audit :

- **10.12** : avec l'espacement du texte élargi, les étiquettes des cartes d'actualité (« Représentation des parents ») débordaient de 3 pixels à 320 pixels de large. Elles passent désormais à la ligne ; le test de chaque page vérifie aussi cet espacement (PR à part).

- **12.1** : le site n'avait qu'un système de navigation, le menu, quand le RGAA en demande deux. Une page « Plan du site », liée depuis le pied de page, reprend désormais le menu, les autres pages et les pages d'information (PR #82) ; 12.3 et 12.4 s'appliquent depuis.

Non vérifié à ce jour :

- **8.2** : validité du code HTML, à passer au validateur du W3C.
- **1.3, 1.6, 1.7, 1.8, 8.7, 13.3, 13.4** : ils dépendent des contenus repris du WordPress (pertinence des textes alternatifs, affiches qui sont des images de texte, passages en langue étrangère, documents PDF sans version accessible). Ils sont à relire avec les contenus définitifs, avant la mise en ligne.
- **7.1, 7.5** : restitution du menu du téléphone, de l'éditeur, du choix de mesure d'audience et des messages de statut par un lecteur d'écran.

## Grille

C : conforme. NC : non conforme. NA : non applicable. Attente : écoute au lecteur d'écran ou relecture des contenus.

| Critère | Verdict | Constat |
| --- | --- | --- |
| 1.1 | C | Aucune image sans attribut `alt` ; un contenu ne se publie pas sans texte alternatif pour ses images |
| 1.2 | C | Icônes et images décoratives masquées (`aria-hidden`, `alt=""`) |
| 1.3 | Attente | Pertinence des textes alternatifs repris |
| 1.4, 1.5 | NA | Pas de CAPTCHA |
| 1.6, 1.7 | Attente | Affiches des contenus repris |
| 1.8 | Attente | Affiches qui seraient des images de texte |
| 1.9 | C | Légendes en `figure` / `figcaption` |
| 2.1, 2.2 | NA | Aucun cadre |
| 3.1 | C | Les états sont écrits, la couleur aide seulement à lire |
| 3.2 | C | Jetons sémantiques conformes (v1.2), axe sans erreur de contraste |
| 3.3 | C | Bordure des champs 4,5:1 sur blanc, anneau de focus visible |
| 4.1 à 4.13 | NA | Ni vidéo ni son au jour de la revue. Depuis le 27 décembre 2026, un contenu peut proposer un enregistrement sonore : jamais lancé tout seul, avec le lecteur du navigateur et une transcription sans laquelle il ne se publie pas. À revoir à l'écoute au lecteur d'écran |
| 5.1, 5.2, 5.3 | NA | Pas de tableau complexe ni de tableau de mise en forme |
| 5.4, 5.5 | C | Tableaux de l'administration titrés (`caption`) |
| 5.6, 5.7 | C | En-têtes `th scope="col"` et `scope="row"` |
| 5.8 | NA | Pas de tableau de mise en forme |
| 6.1 | C | « Lire l'article » complété par le titre, masqué à l'écran ; aucun lien vague |
| 6.2 | C | Aucun lien sans intitulé |
| 7.1 | Attente | Menu du téléphone, éditeur, choix de mesure d'audience |
| 7.2 | C | Pages et formulaires utilisables sans JavaScript |
| 7.3 | C | Tout se fait au clavier, barre d'outils de l'éditeur comprise |
| 7.4 | C | Aucun changement de contexte à la saisie : les filtres s'appliquent par un bouton |
| 7.5 | Attente | Messages de statut (`role="status"`) présents, restitution à écouter |
| 8.1 | C | Type de document déclaré |
| 8.2 | Attente | Validateur du W3C |
| 8.3, 8.4 | C | `lang="fr"` |
| 8.5, 8.6 | C | Titre propre à chaque page, suivi du nom du site |
| 8.7 | Attente | Passages en langue étrangère des contenus ; l'éditeur ne permet pas de les marquer |
| 8.8, 8.10 | NA | Pas de changement de langue ni de sens de lecture |
| 8.9 | C | Balises non détournées |
| 9.1 | C | Un seul `h1`, aucun niveau sauté |
| 9.2 | C | En-tête, navigation, contenu principal, pied de page |
| 9.3 | C | Listes balisées |
| 9.4 | C | Citations en `blockquote` |
| 10.1 à 10.3 | C | Mise en forme par les feuilles de style, ordre du code logique |
| 10.4 | C | Lisible à 320 pixels, soit un agrandissement de 400 % |
| 10.5 | C | Couleurs de fond et de texte toujours données ensemble |
| 10.6 | C | Liens du contenu soulignés |
| 10.7 | C | Focus visible à chacun des arrêts relevés, sur les 56 vues |
| 10.8 | C | Textes réservés aux lecteurs d'écran et éléments masqués corrects |
| 10.9 | C | Aucune information par la seule forme ou position |
| 10.10 | NA | — |
| 10.11 | C | Aucun défilement horizontal à 320 pixels |
| 10.12 | C | Corrigé pendant l'audit (étiquettes des cartes) |
| 10.13 | NA | Aucun contenu au survol |
| 10.14 | C | Menu du téléphone ouvert par un bouton |
| 11.1 à 11.4 | C | Chaque champ a une étiquette visible, accolée, cohérente |
| 11.5 à 11.7 | C | Champs regroupés en `fieldset` avec légende |
| 11.8 | NA | Pas de groupe d'options |
| 11.9 | C | Boutons nommés |
| 11.10, 11.11 | C | Champs obligatoires annoncés, erreurs expliquées avec la correction attendue |
| 11.12 | NA | Ni engagement juridique ni transaction financière sur le site |
| 11.13 | C | `autocomplete` sur les champs qui concernent le visiteur |
| 12.1 | C | Menu et plan du site (PR #82) |
| 12.2 | C | Menu au même endroit sur chaque page |
| 12.3 | C | Le plan du site reprend le menu, les établissements, les actions et les autres pages, lus à chaque affichage |
| 12.4 | C | Plan du site lié au même endroit, le pied de page, sur chaque page publique |
| 12.5 | NA | Pas de moteur de recherche |
| 12.6 | C | Zones nommées |
| 12.7 | C | « Aller au contenu », premier arrêt de chaque page, mène au contenu |
| 12.8 | C | Ordre de tabulation logique : menu, puis contenu |
| 12.9 | C | Aucun piège au clavier |
| 12.10 | NA | Aucun raccourci d'une touche |
| 12.11 | C | Menu du téléphone atteignable au clavier |
| 13.1 | C | Aucune limite de temps qui modifie le contenu ; le lien de connexion expire pour la sécurité |
| 13.2 | C | Aucune nouvelle fenêtre |
| 13.3, 13.4 | Attente | Documents PDF repris du WordPress |
| 13.5, 13.6 | NA | Aucun contenu cryptique |
| 13.7, 13.8 | C | Ni flash ni animation imposée ; animations coupées par `prefers-reduced-motion` |
| 13.9 | C | Portrait et paysage |
| 13.10, 13.12 | NA | Ni geste complexe ni fonction liée au mouvement |
| 13.11 | C | Les actions se déclenchent au relâchement |

## Écoute au lecteur d'écran (Julien)

À faire avec NVDA (Windows) ou VoiceOver (iPhone), sur dev-j :

1. L'accueil : le titre, la navigation par titres, le lien d'évitement.
2. Le menu du téléphone : ouverture, fermeture, annonce de son état.
3. Le formulaire de contact : un envoi refusé (message d'erreur annoncé), puis un envoi réussi.
4. La page « Mesure d'audience » : le bouton et le changement d'état annoncé.
5. L'administration : une liste (le tableau et ses en-têtes), puis l'écriture d'une actualité dans l'éditeur.

Chaque remarque rejoint cette page ; les critères 7.1 et 7.5 en reçoivent leur verdict.
