# Architecture

## Vision

Le site 2027 remplace le WordPress actuel par une application développée en interne, sans CMS. Il démarre comme un site vitrine avec son back-office, et doit pouvoir devenir l'outil de gestion de l'association : adhésions, comptabilité, listes de diffusion.

Deux conséquences structurent tout le reste :

- un **backend robuste**, seul propriétaire des données, qui expose une API documentée et un serveur MCP ;
- un **frontend capable**, rapide pour les visiteurs et confortable pour les bénévoles.

## Vue d'ensemble

```mermaid
flowchart LR
    visitor([Visiteur]) --> fe["Frontend Next.js · rendu serveur"]
    volunteer([Bénévole]) --> fe
    fe -- "HTTP · BACKEND_URL" --> be["Backend Fastify · API REST"]
    agent([Client MCP]) --> be
    be --> db[("PostgreSQL")]
    be -- "invalidation du cache de données par étiquette" --> fe
    be --> ext["Services externes · HelloAsso, e-mail, Google"]
```

Deux applications indépendantes sous `src/`, chacune avec son `package.json` et son fichier de verrouillage, déployées en conteneurs par Coolify sur le VPS de l'association.

## Décisions

| Sujet | Décision | Raison |
| --- | --- | --- |
| Langage | TypeScript strict de bout en bout, pnpm | Un seul langage, typage partagé entre API et interface |
| Frontend | Next.js (App Router, Server Components), CSS Modules sur les tokens du design system | Le site doit devenir une application de gestion ; même stack que le site DevFest, dont le back-office et les procédures sont réutilisables |
| CSP | Par nonce, posée à chaque requête par `src/proxy.ts` | Seule voie sans `unsafe-inline` pour les scripts avec Next.js ; impose le rendu à chaque requête |
| Backend | Fastify | Validation par schéma, OpenAPI générée depuis les routes, écosystème de plugins de sécurité |
| Données | PostgreSQL via Prisma, possédés par le backend seul | Le frontend passe toujours par l'API : une seule porte d'entrée à sécuriser et à auditer |
| Authentification | better-auth : lien magique par e-mail et connexion Google | Aucun mot de passe à stocker ; adapté à un bureau qui change chaque année |
| Comptes | Créés par un administrateur, jamais par inscription libre | Le back-office n'est pas ouvert au public |
| E-mail | Serveur SMTP configuré par variables d'environnement | Aucun service imposé : Mailpit en local et en dev, serveur réel en beta et en production |
| API | REST, décrite en OpenAPI 3.1 (`/api/openapi.json`) | Interopérabilité, base du serveur MCP |
| MCP | Serveur MCP adossé aux mêmes routes et aux mêmes droits que l'API | Aucun chemin d'accès parallèle aux données |
| Cache | Pages rendues à chaque requête ; ce sont les appels à l'API qui sont mis en cache côté frontend, invalidés par étiquette à chaque écriture | Conséquence de la CSP par nonce : une page en cache ne peut pas porter un nonce neuf |
| Contenu | Saisi dans le back-office maison, texte riche assaini côté serveur | Les bénévoles publient sans passer par un développeur |
| Paiement | HelloAsso reste le prestataire | Aucune donnée bancaire ne transite par le site |
| Hébergement | VPS de l'association, Coolify, données en Union européenne | Maîtrise des données et des coûts |
| Mesure d'audience | Umami auto-hébergé, sans cookie, servi depuis le domaine du site | Un conteneur sur le PostgreSQL existant, là où Plausible exige ClickHouse ; aucune requête tierce |
| Environnements | Même fonctionnement que le site DevFest : production, beta, dev personnel, local | Voir « Environnements et branches » |

Points repris du site DevFest Toulouse : séparation frontend / backend, backend seul propriétaire de la base, invalidation à la demande, rôle explicite à la création d'un compte, objectifs mesurés en intégration continue.

Écarts assumés : CSP par nonce là où le DevFest autorise `unsafe-inline`, donc pas de cache de pages entières ; CSS Modules au lieu de Tailwind ; site en français uniquement ; pas d'historique d'éditions.

Astro a été essayé puis écarté : meilleur pour une vitrine seule (aucun JavaScript côté visiteur), moins adapté à un back-office riche et sans réutilisation possible du DevFest.

## Rôles

Cinq niveaux, volontairement simples pour démarrer. Chaque niveau inclut les droits du précédent.

| Rôle | Qui | Droits |
| --- | --- | --- |
| Anonyme | Visiteur non connecté | Lit le contenu publié |
| Lecteur | Compte connecté sans droit particulier | Lit le contenu réservé aux comptes connectés |
| Adhérent | Famille à jour de cotisation | Accède aux contenus et services réservés aux adhérents (palier 2) |
| Éditeur | Bénévole qui publie | Crée, modifie et publie le contenu depuis le back-office |
| Admin technique | Responsable du site | Gère les comptes, les rôles, les réglages et consulte le journal d'audit |

Règles de mise en œuvre :

- Le rôle par défaut d'un compte est **Lecteur**, le plus faible des rôles connectés. Un rôle supérieur s'attribue toujours explicitement, par un admin technique.
- Les droits se vérifient côté backend à chaque requête, à partir du rôle **enregistré en base**. Le frontend ne fait que masquer ce qui n'est pas accessible.
- « Anonyme » n'est pas une valeur stockée : c'est l'absence de session.
- Des droits plus fins (par établissement, par action) viendront s'ajouter à ces rôles quand un besoin réel apparaîtra, sans les remplacer.

## Environnements et branches

Repris du site DevFest Toulouse.

| Branche | Environnement | Déploiement Coolify | E-mail | Données |
| --- | --- | --- | --- | --- |
| `main` | Production | Manuel | SMTP réel | Réelles |
| `dev` | Beta (recette) | Automatique à chaque push | SMTP réel | Jeu minimal |
| `dev-j` | Dev personnel | Automatique à chaque push | Mailpit : les e-mails restent piégés | Jeu de démonstration avec comptes de test |
| — | Local | `docker-compose.local.yml` | Mailpit | Jeu de démonstration |

- Chaîne de branches : `feature/*` → `dev-j` (merge classique) → `dev` (squash) → `main` (squash). `main` et `dev` sont protégées : modification par pull request uniquement.
- La branche `dev` déploie la **beta**, pas un environnement de développement.
- Une même image pour tous les environnements : seuls changent les données initiales, le SMTP et `NODE_ENV`.
- Les environnements partagent le VPS : chaque backend porte un alias réseau unique (`ENV_NAME`) pour qu'un frontend ne puisse pas joindre le backend d'un autre environnement.
- `robots.txt` interdit l'indexation partout sauf en production.
- Sauvegarde chiffrée de la base de production chaque nuit, copiée hors du VPS, et avant toute mise en production qui migre le schéma.
- Version exposée par `/api/health`, pour vérifier ce qui tourne après un déploiement.

## Paliers

| Palier | Contenu | Données sensibles |
| --- | --- | --- |
| 1. Vitrine | Pages, actualités, agenda, établissements, équipe, contact, back-office, import du WordPress, redirections des anciennes adresses | Comptes des bénévoles, messages de contact |
| 2. Adhésions | Familles adhérentes, rapprochement avec HelloAsso, reçus, relances | Parents et enfants : données de mineurs |
| 3. Gestion | Comptabilité, listes de diffusion, outils des temps forts (bourse, forum) | Données financières, consentements d'envoi |

Le palier 1 pose les fondations des suivants : authentification, rôles, journal d'audit, API et MCP sont construits dès le départ pour ne pas être rajoutés après coup.

## Lots du palier 1

1. **Fondations** — base de données, authentification, rôles, journal d'audit, intégration continue, déploiement sur un environnement de recette.
2. **Contenu** — modèle de données éditorial, API et back-office des pages, actualités, événements, établissements, équipe ; médiathèque.
3. **Site public** — composants du design system, gabarits de pages, navigation, agenda avec export iCalendar, recherche, formulaire de contact.
4. **Migration** — script d'import depuis l'API REST de WordPress, reprise des images, redirections 301.
5. **Mise en production** — pages légales, audits (sécurité, accessibilité, performance), bascule du domaine.

## État actuel

- `src/frontend` : socle Next.js 16, tokens du design system, polices auto-hébergées, CSP par nonce et en-têtes de sécurité, relais de `/api` vers le backend, `robots.txt` fermé hors production, page d'accueil provisoire.
- `src/backend` : socle Fastify avec configuration validée, en-têtes de sécurité, limite de débit, gestion d'erreurs sans fuite, description OpenAPI, sonde `/api/health`, tests.
- Pas encore de base de données, d'authentification ni de déploiement.

## Questions ouvertes

- Noms de domaine de la beta et du dev personnel (par analogie avec le DevFest : `beta.site.alpe-plaisance.org` et `dev-j.site.alpe-plaisance.org`).
- Portée exacte du rôle Lecteur : quels contenus sont réservés aux comptes connectés sans être réservés aux adhérents ?
