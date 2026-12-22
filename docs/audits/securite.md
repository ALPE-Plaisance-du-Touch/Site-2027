# Audit de sécurité — lot 7

Audit fait le 21 décembre 2026 sur `dev-j` (commit 804daff), avant la mise en production. Il porte sur le code des deux applications, leurs dépendances, les fichiers Compose et les en-têtes envoyés par dev-j. Le code de `reprises/`, jamais déployé, n'a pas été relu.

## Méthode

- Relecture du code par un agent dédié, puis vérification à la main de chaque constat retenu ci-dessous : règles d'accès, entrées, sessions, secrets et journaux, conteneurs.
- `pnpm audit` des trois paquets.
- En-têtes de réponse de dev-j : pages, API et tableau de bord d'Umami.
- Parcours sur dev-j avec le compte administrateur de démonstration.

## Résultat

Aucun constat de gravité haute. Cinq de gravité moyenne : quatre corrigés, et le mot de passe d'Umami changé sur dev-j. Parmi les constats de gravité basse, cinq sont corrigés et un est accepté.

| # | Gravité | Constat | État |
| --- | --- | --- | --- |
| M1 | Moyenne | « Ma famille » accepte pour le parent 2 l'adresse d'un parent d'une autre famille. Si cette adresse n'a pas encore de compte, sa première connexion et ses paiements HelloAsso peuvent être rattachés à la famille de l'auteur (`management/my-family.ts`, `helloasso/matching.ts`) | **Corrigé** (PR #84) : l'adresse reste « non vérifiée » jusqu'à la première connexion de son titulaire, et cède la place à la même adresse tenue par une autre famille |
| M2 | Moyenne | L'invitation du parent 2 envoyait un lien de connexion sans la limite par adresse (5 par quart d'heure) des autres demandes | **Corrigé** (PR #78) |
| M3 | Moyenne | Le secret de l'adresse de notification HelloAsso figurait dans les journaux, au milieu du chemin de la requête : qui lit les journaux pouvait forger des notifications | **Corrigé** (PR #78) |
| M4 | Moyenne | Le tableau de bord d'Umami démarre avec `admin` / `umami` | **Fait sur dev-j** ; à refaire au premier démarrage de chaque environnement (`deploiement.md`, « Mesure d'audience ») |
| R1 | Moyenne | Un administrateur qui enchaîne vite les pages atteint la limite de 100 requêtes par minute et par adresse : chaque page de l'administration fait plusieurs appels à l'API. Constaté sur dev-j : 23 chargements de « Mandats » en une minute, puis « Page indisponible » au lieu d'un message qui dise d'attendre | **Corrigé** (PR #83) : une session connectée a son propre compteur, dix fois plus large ; au-delà, la page « Trop de demandes » dit d'attendre |
| B1 | Basse | Une tête de liste peut nommer une autre personne tête de liste (`management/elections.ts`), qui reçoit alors les messages de l'établissement | **Corrigé** (PR #81) : seul le bureau nomme une tête de liste |
| B2 | Basse | L'application se connecte à PostgreSQL avec le rôle `alpe`, super-utilisateur de l'image officielle. Aucune injection n'existe (requêtes SQL brutes toutes paramétrées), mais une faille future atteindrait toute la base | **Corrigé** (PR #89) : le backend se connecte avec `alpe_app`, propriétaire de sa base sans les droits d'un super-utilisateur |
| B3 | Basse | Le lien de connexion se consomme par un simple GET : un tiers peut faire ouvrir à quelqu'un un lien qui le connecte au compte du tiers | **Corrigé** (PR #88) : le lien ne se consomme que par un POST envoyé depuis `/connexion/confirmer`, la page du site |
| B4 | Basse | Toutes les Server Actions acceptent 50 Mo, celles des pages publiques comprises (formulaire de contact) | **Corrigé** (PR #87) : 1 Mo au plus par envoi, sauf dans la médiathèque de l'administration (50 Mo) |
| B5 | Basse | Une erreur imprévue est journalisée en entier ; un message d'erreur de Prisma peut citer les valeurs de la requête, adresses comprises | **Corrigé** (PR #86) : seuls le type, le code et la pile sont journalisés, jamais le message |
| B6 | Basse | Le tableau de bord d'Umami n'envoie ni HSTS ni `nosniff`, et sa politique de contenu autorise les scripts en ligne : c'est l'application d'Umami, que le site ne contrôle pas | Accepté : adresse à part, mot de passe fort, aucune donnée personnelle ; un accès par mot de passe du proxy est possible si besoin |
| D1 | Info | `pnpm audit` : backend et `reprises/` sans alerte ; frontend, une alerte modérée sur `glob`, tiré par `@lhci/cli`, un outil de test jamais déployé | Accepté |

## Ce qui tient

- Les droits : chaque route déclare son accès, décidé au seul `auth/access.ts` ; un jeton n'ouvre que les routes qui déclarent son étendue, dans la limite du rôle de son titulaire ; les droits sont relus à chaque requête et dans chaque écriture.
- Le serveur MCP rejoue les appels par les routes, avec le jeton de l'appelant ; les routes des jetons et des connexions n'ont pas d'étendue.
- « Ma famille » : chaque requête est limitée à la famille de la session.
- Les écritures exigent l'origine du site ; un cookie envoyé avec un jeton est refusé.
- Les fichiers : type lu dans le contenu, images réencodées, PDF servis en téléchargement, noms aléatoires.
- Le contenu riche : liens limités à https, mailto et aux chemins du site ; données structurées échappées.
- Les liens de connexion : enregistrés hachés, valables 15 minutes, limités par client et par adresse ; cookies `HttpOnly`, `SameSite=Lax`, `Secure`.
- Le secret des notifications HelloAsso : enregistré haché, comparé en temps constant.
- Les conteneurs : aucune capacité, `no-new-privileges`, utilisateurs non privilégiés, images épinglées ; la base et l'API restent hors du réseau partagé du serveur.
- Les en-têtes de dev-j : politique de contenu à nonce, HSTS avec préchargement, `nosniff`, `frame-ancestors 'none'`, `Referrer-Policy`, `Permissions-Policy`, isolation entre origines.

## Couverture

Complète pour les sessions, les entrées, les fichiers et les conteneurs. Pour les règles d'accès, le cœur, MCP, « Ma famille », les élections, le contact, les jetons et les médias ont été suivis jusqu'au bout ; pour les familles, adhésions, responsables, mandats, doublons, canaux et réglages, seules les déclarations d'accès ont été relues. Pas de recherche de secrets dans l'historique git ni dans les images construites.
