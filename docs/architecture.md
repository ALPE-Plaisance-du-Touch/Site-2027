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
    auto["Workflows n8n"] -- "API REST · jetons" --> be
```

Deux applications indépendantes sous `src/`, chacune avec son `package.json` et son fichier de verrouillage, déployées en conteneurs par Coolify sur le VPS de l'association.

## Décisions

| Sujet | Décision | Raison |
| --- | --- | --- |
| Langage | TypeScript strict de bout en bout, pnpm | Un seul langage, typage partagé entre API et interface |
| Frontend | Next.js (App Router, Server Components) | Le site doit devenir une application de gestion ; même stack que le site DevFest, dont le back-office et les procédures sont réutilisables |
| Styles | Tailwind, configuré à partir des tokens du design system, qui reste la source des valeurs. Le thème par défaut de Tailwind est retiré : une classe hors du design system ne produit rien | Cohérence avec le site DevFest : réutiliser ses composants de back-office, raison même du choix de Next.js |
| CSP | Par nonce, posée à chaque requête par `src/proxy.ts` | Seule voie sans `unsafe-inline` pour les scripts avec Next.js ; impose le rendu à chaque requête |
| Backend | Fastify | Validation par schéma, OpenAPI générée depuis les routes, écosystème de plugins de sécurité |
| Données | PostgreSQL via Prisma, possédés par le backend seul | Le frontend passe toujours par l'API : une seule porte d'entrée à sécuriser et à auditer |
| Authentification | better-auth : lien magique par e-mail et connexion Google | Aucun mot de passe à stocker ; adapté à un bureau qui change chaque année |
| Comptes des bénévoles | Créés par un administrateur, jamais par inscription libre | L'administration n'est pas ouverte au public |
| Comptes des adhérents | Dès la mise en ligne, sans formulaire d'inscription : un parent saisit son e-mail sur la page de connexion ; si l'adresse est celle d'un responsable connu de la gestion, il reçoit un lien magique et son compte est créé à cette première connexion, rattaché à sa famille. La page répond toujours la même chose, que l'adresse soit connue ou non | Aucun compte à créer à la main pour 170 familles, et rien qui révèle qui est adhérent |
| Espace adhérent | Une page « Ma famille » dès la mise en ligne : état de l'adhésion (sans le montant payé), parents et enfants. Les parents modifient eux-mêmes leurs coordonnées et leurs enfants, sans validation par un bénévole ; chaque modification est tracée dans le journal d'audit | Autonomie des familles ; base du futur parcours de réadhésion |
| Deux parents, deux comptes | Les deux parents accèdent à la même page, chacun avec son compte. Le parent connecté peut inviter l'autre, qui reçoit un lien de connexion ; la page affiche le compte associé à chaque parent. Tant que le parent 2 n'a pas de compte, le parent 1 peut modifier les deux fiches ; ensuite, chacun ne modifie que la sienne, et les enfants restent modifiables par les deux. Si le parent 2 n'a pas d'e-mail enregistré, l'invitation le demande d'abord ; si son adresse est déjà connue, il peut aussi se connecter seul, l'invitation sert à le prévenir | Les données de la famille appartiennent aux deux parents, mais personne ne change les coordonnées de l'autre |
| Changement d'e-mail | Un parent qui modifie son e-mail reçoit un lien de confirmation à la nouvelle adresse ; l'ancienne reste valable pour se connecter tant qu'il n'a pas confirmé | L'e-mail est l'identifiant de connexion : une faute de frappe ne doit pas faire perdre l'accès |
| E-mail | Serveur SMTP configuré par variables d'environnement | Aucun service imposé : Mailpit en local et en dev, serveur réel en beta et en production |
| API | REST, décrite en OpenAPI 3.1 (`/api/openapi.json`) | Interopérabilité, base du serveur MCP |
| MCP | Serveur MCP adossé aux mêmes routes et aux mêmes droits que l'API (`/api/mcp`). Deux outils : lister les routes ouvertes au jeton, en appeler une. Chaque appel repasse par l'API avec le même jeton | Aucun chemin d'accès parallèle aux données |
| Connexion d'un agent | Par jeton d'API, dans l'en-tête `Authorization: Bearer`. Pas de serveur OAuth : un client MCP qui n'accepte pas d'en-tête ne peut pas se connecter | Les seuls agents prévus sont ceux des reprises et des workflows, configurés par un admin technique |
| Jetons d'API | Créés par un admin technique connecté, pour un an au plus, et montrés une seule fois. Un jeton peut ce que permettent à la fois sa portée et le rôle de son propriétaire. Il ne peut jamais gérer les jetons. Désactiver le propriétaire ou changer son adresse e-mail révoque ses jetons pour de bon | Un jeton perdu ou oublié ouvre le moins de choses possible, le moins longtemps possible |
| Portées | Liste fermée, dans `src/backend/src/auth/scopes.ts`. Une route s'ouvre aux jetons en déclarant `config.scope` à côté de son rôle minimum ; elle apparaît alors dans le serveur MCP. Sans portée, elle refuse tous les jetons. `media:write` envoie et décrit des fichiers de la médiathèque. `import:write` est la portée des reprises : elle n'agit que pour un jeton d'admin technique, et seule elle écrit les mandats, l'historique d'une adhésion (origine, référence HelloAsso, statut, date du règlement), les événements internes et les fiches jugées différentes ; le back-office n'écrit pas ces champs historiques (403 `import_only`) | Une nouvelle route est fermée aux programmes tant qu'on n'a pas décidé le contraire ; un mandat donne des droits, qu'aucun autre jeton ne distribue |
| Lectures publiques | Le site public lit des routes à part, sous `/api/public/`, ouvertes à tous et en lecture seule. Un seul module (`src/backend/src/content/public.ts`) décide de ce qu'elles montrent : contenus publiés dont la date est venue, événements publics, établissements actifs, nom d'un membre de l'équipe seulement avec l'accord d'affichage de son mandat. Le reste répond comme s'il n'existait pas. Chaque réponse décrit les fichiers qu'elle montre, pour qu'une page n'ait besoin que d'un appel | Les routes des éditeurs gardent brouillons et événements internes ; ce que voit le public se décide à un seul endroit |
| Cache | Pages rendues à chaque requête ; ce sont les appels à l'API qui sont mis en cache côté frontend, invalidés par étiquette à chaque écriture | Conséquence de la CSP par nonce : une page en cache ne peut pas porter un nonce neuf |
| Contenu | Saisi dans le back-office maison par les bénévoles, stocké en **JSON structuré** (arbre de blocs) et non en HTML. Le site public le rend avec ses propres composants, en ne reconnaissant que les blocs prévus | Aucun HTML brut injecté dans une page : rien à assainir, pas de tension avec la CSP, mise en page toujours conforme au design system |
| Éditeur | Tiptap 3 (MIT). Barre d'outils et trois blocs à écrire : encart, image avec légende, colonnes. L'API accepte aussi du Markdown, converti en JSON côté serveur, pour les reprises de contenu | Déjà connu, porté par une société, versions régulières ; voir `etude-editeurs.md` |
| Paiement | HelloAsso reste le prestataire | Aucune donnée bancaire ne transite par le site |
| Données de gestion | Le site devient la seule source : la base NocoDB actuelle (adhésions, familles, mandats, élections, canaux WhatsApp) est reprise puis supprimée | Un seul propriétaire des données, une seule politique de droits et de conservation ; voir `modele-donnees-existant.md` |
| Bascule NocoDB | En une seule fois, **juste avant la mise en ligne du site** : NocoDB reste la source jusque-là, puis est éteint. Reprise par script via l'API ou par un agent IA via le MCP, comme pour le WordPress. Aucune synchronisation, aucune période de double saisie | Ne jamais avoir à maintenir deux sources en parallèle |
| Écrans de gestion | Les vues NocoDB ne sont pas reproduites telles quelles : le back-office propose des écrans conçus pour chaque usage (suivi des adhésions, relances, composition des listes). Aucun écran pour les canaux WhatsApp à ce stade | Une vue de tableur montre des données ; un écran dédié guide une tâche |
| Accès aux routes | Chaque route de l'API déclare qui peut l'appeler : tout le monde, ou un rôle minimum. Sans cette déclaration, le backend refuse de démarrer | Un oubli se voit au démarrage au lieu d'ouvrir une porte |
| Journal d'audit | Une écriture et sa ligne de journal partagent la même transaction : les deux existent, ou aucune. Une écriture qui n'enregistre rien est annulée. Seule exception, la connexion : la ligne est écrite juste avant la session, et un échec refuse la connexion. La base interdit toute modification du journal, et toute suppression avant 3 ans | Aucune écriture sans trace, aucune trace d'une écriture qui n'a pas eu lieu, même en cas d'erreur du code |
| Contenu du journal | Des identifiants, jamais un nom ni une adresse e-mail : les noms sont retrouvés à la lecture | Supprimer un compte efface la personne sans réécrire le journal |
| Trésorerie | Le droit de marquer un règlement comme reçu se déduit du mandat de trésorier de l'année en cours, sans rôle supplémentaire | Les droits suivent les fonctions réellement exercées, qui changent chaque année |
| Mise à jour des fiches | Quand l'e-mail du payeur est celui d'un parent de la fiche, une nouvelle adhésion met la fiche à jour directement, avec trace au journal d'audit. Dans les autres cas (famille rapprochée par un nom ou un téléphone), elle ne modifie aucun champ déjà rempli : chaque différence devient une modification proposée, à accepter ou refuser dans le back-office | On fait confiance aux adhérents, qui peuvent déjà modifier leur fiche depuis « Ma famille », et on allège le travail des bénévoles. La file ne protège plus que le cas où l'on n'est pas sûr que le payeur soit un parent de la fiche. Décidé le 1er décembre 2026 |
| Enfants | Aucune identité : « enfant 1 », « enfant 2 »… avec l'établissement et le niveau. Ni nom, ni prénom, ni âge, ni année de naissance pour l'instant. Établissement et niveau sont proposés à la mise à jour lors de la réadhésion | Minimisation : on ne garde que ce qui sert à rattacher une famille à ses établissements |
| Automatisation | Le site traite lui-même tout ce qu'il peut : réception des notifications HelloAsso, détection des doublons, passage d'une année scolaire à la suivante, purges de conservation. Les workflows n8n actuels servent de spécification de ces règles. n8n ne garde que ce qui doit rester hors du site, comme client de l'API authentifié par jeton ; une instance pourra être installée sur le même VPS si nécessaire | Moins de pièces à maintenir, et des règles métier testées dans le code plutôt que dispersées dans des workflows |
| Flux d'adhésion | Inchangé à la mise en ligne : HelloAsso encaisse, les notifications sont traitées comme aujourd'hui, seule la destination change (le site au lieu de NocoDB). La refonte du parcours d'adhésion et de réadhésion pour l'année suivante n'est pas travaillée pour l'instant | Livrer d'abord, repenser le parcours ensuite |
| Notifications HelloAsso | En deux temps. À la mise en ligne, le workflow n8n actuel est redirigé vers l'API du site. Ensuite, HelloAsso appelle le site directement, par simple changement de l'adresse de notification. Le point d'entrée du site se comporte donc comme le webhook n8n actuel : mêmes messages acceptés, mêmes réponses, même tolérance aux renvois. Trois ajouts par rapport à l'existant : un jeton dans l'adresse, l'archivage de toute notification reçue, et un contrôle a posteriori par l'API HelloAsso quand une confirmation manque | Rendre le second changement trivial : une adresse à modifier chez HelloAsso, rien d'autre |
| WhatsApp | Hors conception pour l'instant : les règles, les écrans et les automatismes liés aux canaux restent gérés en dehors du site, dans les workflows existants. Le site a une seule obligation : **remplacer NocoDB pour ces workflows**. Il stocke donc les mêmes données (communautés, canaux, demandes, écarts) et offre par son API les lectures et écritures dont les workflows ont besoin, sans y ajouter de logique. Cette API suit le modèle du site et n'imite pas celle de NocoDB : les workflows seront adaptés | Ne pas concevoir ce qui est géré ailleurs, sans bloquer l'extinction de NocoDB |
| Hébergement | VPS de l'association, Coolify, données en Union européenne | Maîtrise des données et des coûts |
| Mesure d'audience | Umami auto-hébergé, sans cookie, servi depuis le domaine du site | Un conteneur sur le PostgreSQL existant, là où Plausible exige ClickHouse ; aucune requête tierce |
| Environnements | Même fonctionnement que le site DevFest : production, beta, dev personnel, local | Voir « Environnements et branches » |

Points repris du site DevFest Toulouse : séparation frontend / backend, backend seul propriétaire de la base, invalidation à la demande, rôle explicite à la création d'un compte, objectifs mesurés en intégration continue.

Écarts assumés : CSP par nonce là où le DevFest autorise `unsafe-inline`, donc pas de cache de pages entières ; contenu stocké en JSON là où le DevFest stocke du HTML ; site en français uniquement ; pas d'historique d'éditions.

Astro a été essayé puis écarté : meilleur pour une vitrine seule (aucun JavaScript côté visiteur), moins adapté à un back-office riche et sans réutilisation possible du DevFest.

## Rôles

Cinq niveaux, volontairement simples pour démarrer. Chaque niveau inclut les droits du précédent.

| Rôle | Qui | Droits |
| --- | --- | --- |
| Anonyme | Visiteur non connecté | Lit le contenu publié |
| Lecteur | Compte connecté sans droit particulier | Lit le contenu réservé aux comptes connectés. Aucun contenu de ce type à la mise en ligne : le rôle est conservé pour un usage futur, par exemple autour de la bourse |
| Adhérent | Famille à jour de cotisation | Accède aux contenus et services réservés aux adhérents |
| Éditeur | Bénévole qui publie | Crée, modifie et publie le contenu depuis le back-office |
| Admin technique | Responsable du site | Gère les comptes, les rôles, les réglages et consulte le journal d'audit |

Règles de mise en œuvre :

- Le rôle par défaut d'un compte est **Lecteur**, le plus faible des rôles connectés. Un rôle supérieur s'attribue toujours explicitement, par un admin technique.
- Les droits se vérifient côté backend à chaque requête, à partir du rôle et des mandats **enregistrés en base**. Le frontend ne fait que masquer ce qui n'est pas accessible.
- **Droit du bureau** : un compte lié à une personne qui a un mandat du bureau en vigueur gère les années scolaires, les personnes et les mandats, quel que soit son rôle. Seul un admin technique relie un compte à une personne, et peut modifier ou supprimer une personne déjà reliée.
- Ce droit s'arrête tout seul : dès la fin du mandat, et le 31 août pour tout le bureau, sauf si des mandats existent déjà pour l'année suivante. Il faut donc reconduire l'équipe avant l'été, quitte à l'ajuster après l'assemblée générale. Un admin technique peut toujours le faire à sa place.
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

- Chaîne de branches : `feature/*` → `dev-j` (merge classique) → `dev` (squash) → `main` (squash). `main` est protégée : modification par pull request uniquement, avec une CI verte. `dev` le sera de la même façon à sa création, avec la beta.
- La branche `dev` déploie la **beta**, pas un environnement de développement.
- Les mêmes Dockerfile pour tous les environnements : seuls changent les données initiales, le SMTP et les variables. Chaque environnement construit toutefois sa propre image du frontend, car Next.js y inscrit l'adresse du backend et celle du site.
- Le dev personnel (`dev-j.site.alpe-plaisance.org`) tourne sur le VPS Coolify personnel de Julien ; la beta (`beta.site.alpe-plaisance.org`) et la production n'ont pas encore d'hébergement arrêté. Quand des environnements partagent un VPS : chaque backend porte un alias réseau unique (`ENV_NAME`) pour qu'un frontend ne puisse pas joindre le backend d'un autre environnement.
- `robots.txt` interdit l'indexation partout sauf en production.
- Sauvegarde chiffrée de la base de production chaque nuit, copiée hors du VPS, et avant toute mise en production qui migre le schéma.
- Version et commit exposés par `/api/health`, pour vérifier ce qui tourne après un déploiement.
- Variables, contrôles, sauvegardes, restauration et retour en arrière : `deploiement.md`.

### Promotions, versions et tags

Décidé le 7 décembre 2026.

**Branches**

- **Redescente** : après chaque squash, `main` redescend dans `dev`, puis `dev` dans `dev-j`, par un vrai merge. Sans elle, git ne reconnaît plus les commits d'origine et signale de faux conflits. La redescente vers `dev` passe par une pull request mergée sans squash.
- **Correctif urgent** : une branche `hotfix/*` part de `main`, y revient par pull request, puis suit la même redescente.

**Versions**

- Un seul numéro `X.Y.Z` pour les deux applications : `Z` pour un correctif, `Y` pour une nouveauté, `X` pour un changement majeur ou une rupture de l'API utilisée par n8n et les agents.
- Avant la mise en ligne : `0.Y.0`, un numéro par lot terminé (`0.1.0` pour le lot 1). La mise en ligne est la `1.0.0`.
- Pas de suffixe `-beta` : c'est le commit déployé qui distingue les environnements.
- Le numéro change sur `dev-j`, avant la promotion, et monte avec le code. Un correctif urgent change le sien sur sa branche `hotfix/*`.

**Tags**

- Un tag `vX.Y.Z` par mise en production, posé sur `main`, jamais déplacé ni réutilisé, avec une release GitHub qui reprend la section correspondante de `CHANGELOG.md`, rédigé en français.
- Ordre d'une mise en production : merge dans `main`, sauvegarde de la base, déploiement, contrôle de `/api/health`, puis tag. Un tag désigne ainsi toujours une version qui a réellement tourné en production.
- Avant la mise en ligne, faute de production, le tag est posé sur `dev-j` à la fin de chaque lot.

## Périmètre et échéance

Une seule mise en ligne, **en 2027**. Elle remplace le WordPress et reprend d'un coup tout ce qui vit aujourd'hui dans NocoDB, qui est éteint ce jour-là.

| Étape | Contenu | Données sensibles |
| --- | --- | --- |
| Version de mise en ligne | **Vitrine** : pages, actualités, agenda, établissements, équipe, contact, back-office éditorial, reprise du contenu du WordPress, redirections des anciennes adresses. **Gestion** : familles, responsables, enfants, adhésions, années scolaires, mandats, élections, communautés et canaux ; traitement des notifications HelloAsso ; API pour les workflows externes ; écrans de gestion indispensables ; reprise des données de NocoDB | Comptes des bénévoles, messages de contact, coordonnées des parents, numéros de téléphone, enfants sans identité |
| Première évolution mineure, juste après la mise en ligne | Écran « Forum des métiers » de l'administration : parents par métier et suivi des prises de contact. Les données sont déjà reprises à la mise en ligne et restent modifiables sur la fiche de chaque famille en attendant | Métier des parents |
| Plus tard, non travaillé pour l'instant | Refonte du parcours d'adhésion et de réadhésion pour l'année suivante, comptabilité, listes de diffusion, outils des temps forts (bourse, forum) | Données financières, consentements d'envoi |

Authentification, rôles, journal d'audit, API et MCP sont construits dès le départ : la reprise du WordPress comme celle de NocoDB passent par eux.

## Validation de la conception

La conception n'est considérée comme terminée qu'après une étape de **maquettes validées** : les écrans du site public et du back-office sont présentés sous forme d'artefacts Claude, à partir du design system, et validés un par un avant tout développement d'interface.

**Conception validée le 2 décembre 2026.** Les 24 maquettes de `arborescence-ecrans.md` et ses points à valider sont validés ; l'artefact « ALPE Site 2027 — Maquettes » (https://claude.ai/artifact/8f7ih11S64tBi3mn11aMjD) fait référence pour les écrans. Le développement peut commencer par le lot 1. Les questions encore ouvertes, listées en fin de document, ne le bloquent pas.

## Lots

1. **Fondations** — base de données, authentification, rôles, journal d'audit, jetons d'API, serveur MCP, page de connexion, écrans « Technique » (comptes, jetons d'API, journal d'audit), intégration continue, déploiement de l'environnement dev-j. Le déploiement de la beta attend le choix de son hébergement.
2. **Référentiel** — années scolaires, établissements, mandats : communs au site public et à la gestion.
3. **Contenu** — modèle de données éditorial, API et back-office des pages, actualités, événements ; médiathèque.
4. **Site public** — composants du design system, gabarits de pages, navigation, agenda avec export iCalendar, formulaire de contact. La recherche est reportée après la mise en ligne (validé le 2 décembre 2026).
5. **Gestion** — familles, responsables, enfants, adhésions, élections, canaux ; traitement des notifications HelloAsso ; API des workflows externes ; écrans de gestion ; purges de conservation.
6. **Reprises** — contenu du WordPress et données de NocoDB, par un agent IA au moyen de scripts ponctuels ou du serveur MCP, et non par une fonctionnalité d'import du produit. Les redirections 301 des anciennes adresses restent, elles, une fonctionnalité du site.
7. **Mise en production** — pages légales, audits (sécurité, accessibilité, performance), bascule du domaine et extinction de NocoDB.

## État actuel

Lot 6 « Reprises » terminé le 20 décembre 2026 (version 0.6.0), après le lot 5 du 13 décembre, le lot 4 du 12 décembre, le lot 3 du 11 décembre, le lot 2 du 9 décembre et le lot 1 du 8 décembre :

- Redirections : chaque ancienne adresse du WordPress répond par une 301 vers sa nouvelle page. Le frontend garde la liste en mémoire ; l'écran « Redirections » (admins techniques) en ajoute ou en retire.
- Portées des reprises : `media:write` ouvre l'envoi de fichiers à un programme ; `import:write`, sur le jeton d'un administrateur seulement, ouvre ce qu'une reprise seule peut écrire (historique des adhésions, mandats des années passées, événements internes et présences, paires « Ne pas fusionner », téléphone et métier d'une personne sans famille).
- Scripts de reprise dans `reprises/`, jamais déployés ni importés par les applications : le WordPress, lu par ses pages publiques seulement, a été repris sur dev-j ; NocoDB, lu en `GET` seulement, a été répété sur une base locale à partir d'une base jumelle aux données inventées, jamais sur dev-j. Les deux reprises définitives font partie de la mise en ligne (lot 7), selon `deploiement.md`, « Reprises à la mise en ligne ».
- Le code des reprises se retire après la mise en ligne, une fois NocoDB éteint, en suivant `reprises/RETRAIT.md`.

Lot 5 « Gestion » :

- Gestion : familles, parents et enfants ; adhésions de l'année avec la qualité d'adhérent et le parcours calculés à l'heure de Paris, règlements à recevoir et doubles adhésions ; relances ; notifications HelloAsso reçues à une adresse secrète, traitées par les règles des workflows 1 et 2, avec les modifications proposées ; rapprochement hebdomadaire avec l'API HelloAsso, sauté tant que ses identifiants manquent ; doublons détectés chaque jour et fusionnés en une transaction ; élections et têtes de liste, dont le droit se déduit de la liste de l'année ; présences aux réunions internes ; archive annuelle anonyme ; durées de conservation appliquées chaque jour. Le droit de la trésorerie vient du mandat de trésorier de l'année.
- Tâches planifiées dans le backend, une exécution par période quels que soient les redémarrages (`job_run`) : conservation, doublons, rapprochement HelloAsso, archive annuelle.
- API des canaux de messagerie pour les workflows n8n 5 à 8 (`/api/channels`, portées `channels:read` et `channels:write`) : le site stocke et répond, sans reprendre leurs règles.
- « Ma famille » : un parent se connecte par un lien envoyé à l'adresse de sa fiche, sans compte créé à l'avance, et corrige lui-même sa famille.
- Restent à faire hors du code, avec Julien : donner l'adresse de notification à HelloAsso, créer les identifiants de l'API HelloAsso, basculer les workflows n8n de NocoDB vers l'API du site.

Avant le lot 5 :

- Site public : accueil, pages de fond à leur place dans l'arborescence, actions, établissements, l'équipe de l'année (nom et photo seulement avec l'accord du mandat), actualités, agenda avec abonnement iCalendar, adhésion vers le formulaire HelloAsso de l'année, formulaire de contact routé vers les adresses de l'action ou l'adresse générale. Pages sans JavaScript, « Page introuvable » avec un 404, métadonnées, données structurées et plan du site. Les lectures de l'API sont mises en cache, rafraîchies à chaque écriture du back-office et au plus tard après 5 minutes.
- `src/frontend` : page de connexion, site public, et une administration ouverte selon le droit de chacun, qui s'ouvre sur un tableau de bord (brouillons en cours et prochains événements pour les éditeurs). « Contenu » (éditeurs) : actualités, agenda et lieux, pages, actions, établissements avec leur photo et leurs informations, médiathèque. « Gestion » : années scolaires, équipe et mandats, fiches des personnes (membres du bureau en cours, quel que soit leur rôle). « Contenu » compte aussi les messages de contact (éditeurs et bureau). « Technique » : comptes, avec le lien vers une personne, jetons d'API, journal d'audit, réglages (adresse de contact, adresses de fonction, chiffres clés, réseaux, organisation HelloAsso) (admins techniques).
- Éditeur de contenu : Tiptap limité à la liste fermée des blocs, enregistrement automatique des brouillons, Markdown sans JavaScript, aperçu rendu par nos propres composants, les mêmes que sur les pages publiques.
- `src/backend` : base PostgreSQL, connexion par lien reçu par e-mail ou par Google, rôles, droit du bureau tiré des mandats en cours, journal d'audit, jetons d'API, serveur MCP, années scolaires, établissements, fiches minimales des responsables (prénom, nom, e-mail) et mandats. Depuis le lot 3 : médiathèque (fichiers contrôlés, images nettoyées et déclinées en WebP, gardés dans la base), contenu riche contrôlé contre la liste fermée des blocs, pages, actions, actualités, lieux et événements, avec la règle de publication et du texte alternatif. Les jetons `content:read` et `content:write` ouvrent les contenus aux programmes, jamais les événements internes ; depuis le lot 6, `media:write` ouvre l'envoi de fichiers et `import:write` les événements internes à une reprise. Depuis le lot 4 : routes publiques en lecture sous `/api/public` (contenus publiés, événements publics, noms avec accord, flux iCalendar, plan du site), réglages, messages de contact et photo d'un mandat.
- Données de démonstration sur dev-j : trois années autour de la date du jour, dix établissements, une équipe inventée et le compte `bureau@example.org`, qui n'a de droits que par son mandat ; quatre fichiers, les cinq actions du site actuel, quatre pages, six actualités sur deux ans, trois lieux et des événements passés et à venir, publics et internes ; des réglages, trois messages de contact, deux portraits et les pages légales à compléter au lot 7.
- dev-j est en ligne et se déploie à chaque push (`deploiement.md`). La connexion Google n'y est pas configurée.
- Ni beta ni production : les sauvegardes sont prêtes et essayées en local, mais aucune ne tourne encore.

## Questions ouvertes

- Hébergement de la beta et de la production : VPS de l'association ou autre, à arrêter.
- Liste exacte des décomptes de l'archive annuelle (voir `modele-donnees.md`).
- Lot 5 : `modele-donnees.md` prévoit d'inscrire au journal l'ancienne et la nouvelle valeur quand une adhésion modifie une fiche, alors que le journal ne contient aucune coordonnée. À trancher avant ce lot : ne noter que le champ modifié, ou garder ces valeurs ailleurs, avec la durée de conservation de la famille.

Tranché le 2 décembre 2026 :

- Mise en ligne début 2027, sans date fixée ni événement qui l'impose.
- Noms de domaine : `beta.site.alpe-plaisance.org` pour la recette, `dev-j.site.alpe-plaisance.org` pour le dev personnel.
- Rôle Lecteur conservé, sans contenu réservé à la mise en ligne.
- Écrans de gestion de la bascule : ceux de `arborescence-ecrans.md` ; l'écran « Forum des métiers » suit en première évolution mineure.
- Menu principal fixé dans le code.
- Identifiants de l'API HelloAsso fournis par variable d'environnement, comme tous les secrets, et non saisis dans l'administration.
