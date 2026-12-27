# Objectifs techniques

Sécurité, accessibilité, performance, mobile et protection des données sont des contraintes de conception : chaque lot les respecte dès sa première version, elles ne font pas l'objet d'un chantier de rattrapage. Ce document fixe les cibles et la façon de les vérifier.

Légende : **En place** = déjà vrai dans le dépôt. **À faire** = à livrer avec le lot indiqué.

## Sécurité

Référentiels : OWASP Top 10, OWASP ASVS niveau 2, recommandations de l'ANSSI.

| Exigence | État |
| --- | --- |
| Politique CSP par nonce : aucun script en ligne sans nonce, `strict-dynamic`, aucune origine tierce | En place (frontend) |
| Attributs `style` en ligne autorisés (`style-src-attr 'unsafe-inline'`) | Concession assumée : React et `next/image` en dépendent, et un attribut ne peut pas porter de nonce |
| En-têtes : HSTS, `X-Content-Type-Options`, `Referrer-Policy`, `Permissions-Policy`, `frame-ancestors 'none'`, COOP, CORP | En place (frontend et backend) |
| Aucune ressource tierce chargée par le navigateur du visiteur | En place |
| Configuration validée au démarrage, secrets fournis par l'environnement, jamais dans le dépôt ni dans les journaux | En place (backend) |
| Erreurs internes journalisées, jamais renvoyées au client | En place (backend) |
| Limite de débit globale, taille des requêtes bornée | En place (backend) |
| Validation par schéma de toute entrée, requêtes paramétrées, texte riche assaini côté serveur | En place (backend), à tenir à chaque route ; texte riche en place : JSON contrôlé contre une liste fermée de blocs, de marques et de liens (https, mailto, chemins du site), Markdown converti sur le serveur, HTML gardé en texte brut |
| Authentification sans mot de passe, sessions en cookie `HttpOnly`, `Secure`, `SameSite` | En place |
| Protection contre les requêtes intersites (CSRF) : vérification de l'origine sur toute écriture | En place |
| Droits vérifiés côté serveur à chaque requête, rôle explicite à la création d'un compte, moindre privilège | En place. Un programme ne voit jamais les événements internes, sauf une reprise : jeton d'admin technique portant `import:write`, qui les crée avec leurs présences |
| Journal d'audit des écritures et des connexions | En place |
| Limites de débit renforcées sur la connexion et le formulaire de contact, protection contre le spam sans service tiers | En place : connexion ; formulaire de contact (5 messages par adresse et 20 par visiteur toutes les 15 minutes, champ caché, 3 secondes de saisie au moins) |
| Téléversements : type vérifié sur le contenu, taille bornée, images réencodées, métadonnées retirées | En place (médiathèque) : images, documents et enregistrements sonores reconnus à leur contenu, 10 Mo au plus (liste dans `docs/modele-donnees.md`, « Média ») ; images réencodées sans métadonnées, documents à macros et SVG refusés. Un document ou un enregistrement garde ses propriétés |
| `pnpm audit` et analyse des dépendances en intégration continue, mises à jour automatisées | En place : audit à chaque pull request, mises à jour proposées par Dependabot sur `dev-j` |
| Conteneurs sans privilèges, base de données non exposée, sauvegardes chiffrées et restauration testée | En place, conteneurs vérifiés sur dev-j, restauration essayée en local ; copie des sauvegardes hors du serveur à faire avec la production |
| Fichier `security.txt` et procédure de signalement | En place : `/.well-known/security.txt` renvoie au formulaire de contact, et la procédure est dans les mentions légales |

## Accessibilité

Cible : **RGAA 4.1**, soit WCAG 2.1 niveau AA, en visant les critères ajoutés par WCAG 2.2. Le public est large (parents de tous âges, sur téléphone), et l'accessibilité fait partie de la mission d'une association de parents d'élèves.

- HTML sémantique d'abord, ARIA seulement quand le HTML ne suffit pas.
- Lien d'évitement, zones de page nommées, un seul `h1`, hiérarchie de titres sans saut. **En place** pour le lien d'évitement et la zone principale.
- Navigation complète au clavier, focus toujours visible, ordre logique. **En place** sur les écrans livrés.
- Contrastes : 4,5:1 pour le texte, 3:1 pour les grands titres et les composants.
- Cibles tactiles de 24 px au minimum, 44 px pour les actions principales.
- Respect de `prefers-reduced-motion` (**en place**), zoom à 200 % et reflow à 320 px sans perte de contenu (**en place**, vérifié à chaque pull request).
- Formulaires : libellé visible, erreur rattachée au champ et annoncée, aucune information portée par la couleur seule. **En place** sur les écrans livrés.
- Le contenu des pages publiques est rendu côté serveur et reste lisible sans JavaScript : liens et formulaires fonctionnent en HTML simple, le JavaScript enrichit sans conditionner l'accès.
- Le back-office suit les mêmes règles que le site public.

Vérification : axe-core en intégration continue sur toutes les pages (**en place**), revue clavier et lecteur d'écran à chaque gabarit, déclaration d'accessibilité publiée au lot 7. Pour la connexion, une liste et un formulaire du back-office, la revue au clavier est faite ; l'écoute avec un vrai lecteur d'écran (NVDA ou VoiceOver) **reste à faire**.

### Points de vigilance du design system

Ratios calculés sur fond blanc, à partir des valeurs de `tokens.css` :

| Couleur | Ratio | Texte courant (4,5:1) | Grand texte et composants (3:1) |
| --- | --- | --- | --- |
| `--orange-500` | 2,67 | non | non |
| `--orange-600` | 3,36 | non | oui |
| `--orange-700` | 4,79 | oui | oui |
| `--orange-800` | 7,25 | oui | oui |
| `--blue-500` | 3,03 | non | oui, de justesse |
| `--blue-600` | 4,16 | non | oui |
| `--blue-700` | 5,98 | oui | oui |
| `--blue-800` | 8,82 | oui | oui |
| `--grey-500` | 4,53 | oui, de justesse | oui |
| `--grey-600` | 7,05 | oui | oui |

Ces écarts ont été corrigés dans le design system lui-même, en version 1.2 (3 décembre 2026) : les alias sémantiques pointent vers des teintes conformes, et le site n'a plus de substitution locale à faire.

- **Boutons** : `--brand-primary` vaut `--blue-700` (libellé blanc à 5,98) et `--brand-secondary` vaut `--orange-700` (4,79).
- **Liens** : `--text-link` vaut `--blue-700` ; au survol, `--text-link-hover` vaut `--orange-800`.
- **Texte orange** (sur-titres, pastilles) : `--text-accent`, soit `--orange-800`. `--orange-700` passe sur blanc mais descend à 4,45 sur `--grey-50`.
- **Texte secondaire** : `--text-muted` vaut `--grey-600` ; `--text-subtle` vaut `--grey-500` et ne s'emploie que sur fond blanc.
- **États** : `--success-fg`, `--warning-fg` et `--danger-fg` pointent vers des teintes `-700` ajoutées pour cela (5,9:1 au moins sur leur fond).
- **Focus** : `--shadow-focus` est un liseré blanc de 2 px suivi d'un anneau `--blue-700` plein de 3 px, au lieu d'un anneau à 35 % d'opacité.
- `--blue-500` et `--orange-500` restent les couleurs de marque, pour les aplats sans texte courant, les filets et le print. Sur un aplat `--surface-brand`, seul un titre blanc de 24 px ou plus est admis.
- Le jaune ne porte jamais d'information, ce que le design system impose déjà.

Règle pour le code : ne jamais utiliser directement les teintes `-500` et `-600` pour du texte, un lien ou un fond de bouton ; passer par les alias ci-dessus.

## Performance

| Indicateur | Cible |
| --- | --- |
| Lighthouse (performance, accessibilité, bonnes pratiques, SEO) | ≥ 90 sur mobile |
| LCP | < 2,5 s sur un téléphone d'entrée de gamme en 4G |
| INP | < 200 ms |
| CLS | < 0,1 |
| JavaScript envoyé sur une page publique | ≤ 200 Ko compressés ; mesuré à 154 Ko sur les gabarits publics |
| Poids total d'une page publique | < 500 Ko au premier chargement |

- Rendu serveur à chaque requête (imposé par la CSP par nonce). Les appels à l'API sont mis en cache côté frontend et invalidés par étiquette à chaque écriture dans le back-office : une page se recompose sans réinterroger la base.
- Composants serveur par défaut ; `"use client"` seulement là où il y a un état ou une interaction.
- Images redimensionnées et converties en WebP ou AVIF, dimensions déclarées, chargement différé hors écran. **En place** pour le logo et la médiathèque.
- Polices auto-hébergées par `next/font`, variables, sous-ensemble latin, avec police de repli à métriques ajustées. **En place.**
- Ressources statiques à empreinte, cache long, compression Brotli.
- Budget vérifié par Lighthouse en intégration continue (**en place**) sur chaque gabarit public et la connexion, avec un téléphone et un réseau lents réellement simulés par Chrome. Une limite dépassée bloque la pull request, sauf la note de performance, simple avertissement car les machines partagées varient. L'INP demande de vraies visites : il n'est pas mesuré ici.
- La première image d'une page, ou la première carte d'une liste, se charge en priorité : en différé, elle dépassait le LCP de 2,5 s.

Mesures du 12 décembre 2026, sur les données de démonstration (exécution représentative de trois) :

| Page | Note | LCP | Blocage | CLS | Poids | JavaScript |
| --- | --- | --- | --- | --- | --- | --- |
| Accueil | 92 | 2,0 s | 286 ms | 0 | 306 Ko | 154 Ko |
| Page de fond (`/association`) | 95 | 1,8 s | 222 ms | 0 | 303 Ko | 154 Ko |
| Action | 92 | 1,9 s | 280 ms | 0 | 305 Ko | 154 Ko |
| Établissement | 93 | 1,9 s | 264 ms | 0 | 305 Ko | 154 Ko |
| L'équipe | 94 | 1,9 s | 245 ms | 0 | 302 Ko | 154 Ko |
| Actualités | 93 | 2,0 s | 232 ms | 0 | 302 Ko | 154 Ko |
| Article | 94 | 1,9 s | 221 ms | 0 | 303 Ko | 154 Ko |
| Agenda | 94 | 1,9 s | 228 ms | 0 | 302 Ko | 154 Ko |
| Événement | 93 | 1,9 s | 248 ms | 0 | 305 Ko | 154 Ko |
| Adhésion | 93 | 1,8 s | 259 ms | 0 | 300 Ko | 154 Ko |
| Contact | 92 | 1,8 s | 285 ms | 0 | 300 Ko | 157 Ko |
| Connexion | 95 | 1,6 s | 234 ms | 0 | 269 Ko | 163 Ko |

Accessibilité, bonnes pratiques et SEO : 100 partout.

Mesures du 21 décembre 2026 sur dev-j, à travers le réseau et avec Umami : notes de 93 à 96 sur téléphone, 99 à 100 sur ordinateur ; LCP de 1,9 à 2,2 s sur téléphone, sauf la page d'un établissement à 2,55 s à cause de sa photo. Détail et constats dans `docs/audits/performance.md` ; sécurité et accessibilité dans `docs/audits/`.

## Mobile

- Conception en mobile d'abord : la mise en page de base est celle du téléphone, les écrans larges l'enrichissent.
- Aucun défilement horizontal à 320 px de large.
- Le back-office est utilisable sur téléphone : publier une actualité depuis un événement est un cas d'usage réel.
- Unités relatives, tailles de texte respectant les réglages de l'utilisateur.

## Protection des données (RGPD)

- **Minimisation** : on ne collecte que ce qui sert une finalité déclarée. Dès sa mise en ligne, le site traite les comptes des bénévoles, les messages de contact et les données de gestion reprises de NocoDB (familles, responsables, adhésions, mandats, canaux).
- **Aucun traceur** : ni cookie publicitaire ni mesure d'audience tierce. Le seul cookie est celui de session du back-office.
- **Mesure d'audience** par Umami auto-hébergé : sans cookie, sans identifiant persistant, script et collecte servis depuis le domaine du site, conservation limitée à 13 mois, mention dans la politique de confidentialité avec possibilité de refus. Vérifié le 20 décembre 2026 contre les conditions d'exemption de consentement de la CNIL ([fiche « Cookies : solutions pour les outils de mesure d'audience »](https://www.cnil.fr/fr/cookies-solutions-pour-les-outils-de-mesure-daudience)) : finalité limitée à la mesure d'audience pour le seul compte de l'association, statistiques anonymes (l'adresse IP sert au calcul d'un identifiant de session renouvelé chaque mois, sans être enregistrée), aucun recoupement ni suivi d'un site à l'autre, données effacées après 13 mois (la CNIL admet 25), information dans la politique de confidentialité, et refus possible dans tout navigateur depuis la page « Mesure d'audience ». Exemptée : pas de bandeau.
- **Aucun transfert implicite** : pas de police, de script, de carte ni de vidéo chargés depuis un tiers. Un contenu externe s'affiche derrière un clic explicite.
- **Hébergement** du site et de sa base en Union européenne. La copie des sauvegardes hors du serveur va sur le Google Drive de l'association, dont l'édition ne permet pas de choisir le lieu : elle est chiffrée avant l'envoi, et Google n'a pas la clé.
- **Durées de conservation** définies par type de donnée et appliquées par une tâche de purge.
- **Droits des personnes** : accès, rectification, effacement et export prévus dans le modèle de données dès leur création, pas ajoutés ensuite.
- **Sous-traitants** recensés : HelloAsso (adhésion), l'hébergeur, Google pour l'envoi des e-mails, la copie des sauvegardes et la connexion des bénévoles qui la choisissent.
- **Enfants** : aucune identité n'est stockée. Un enfant est un rang dans la famille (« enfant 1 », « enfant 2 »), un établissement et un niveau ; ni âge ni année de naissance ne sont collectés. Ces lignes restent des données personnelles, puisqu'elles sont rattachées à une famille identifiée : accès restreint et journalisé, même durée de conservation que la famille, et vérification de la nécessité d'une analyse d'impact avant tout développement.
- Mentions légales, politique de confidentialité et déclaration d'accessibilité rédigées au lot 7 dans `docs/pages-legales/`, puis saisies comme pages dans l'administration de chaque environnement ; le registre des traitements est `docs/registre-traitements.md`. Ces pages n'existent pas sur le site actuel.

## Référencement

- Titre et description uniques par page, adresse canonique. **En place** sur chaque gabarit public : description SEO, chapeau ou résumé du contenu.
- Adresses lisibles, redirections 301 depuis toutes les adresses du WordPress (lot 6).
- Plan de site XML et `robots.txt` qui bloque l'indexation hors production. **En place** : `/sitemap.xml` liste les contenus publiés avec leur date de modification, lus par `/api/public/sitemap` ; en production, `robots.txt` le désigne et laisse ouvertes les images de la médiathèque, que montrent les cartes de partage.
- Données structurées Schema.org : `Organization` sur l'accueil, `Article`, `Event` et `BreadcrumbList`. **En place**, chaque bloc porte le nonce de la requête.
- Balises Open Graph et image de partage par type de contenu. **En place** : l'image de partage de la page, la couverture de l'article, l'image de l'action ou de l'événement, la photo de l'établissement ; le logo carré à défaut.

## Sobriété

Le Référentiel général d'écoconception de services numériques (RGESN) sert de guide : pages légères, pas de lecture automatique, pas de défilement infini, pas de fonctionnalité sans usage identifié. Les cibles de performance ci-dessus en sont la traduction mesurable.

## Qualité et outillage

- TypeScript strict dans les deux applications. **En place.**
- Tests automatisés du backend sur chaque règle de sécurité et chaque règle métier. **En place** pour le socle.
- Intégration continue : types, tests, build, audit des dépendances, parcours dans un navigateur, Lighthouse, axe-core. **En place.**
- Documentation des bibliothèques consultée avant usage, versions épinglées par les fichiers de verrouillage.
